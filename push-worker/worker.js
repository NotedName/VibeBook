/**
 * VibeBook push sender for Cloudflare Workers (free plan: 100,000 requests a day).
 *
 * The app calls this after it sends a chat message or creates a notification. The worker:
 *   1. checks the caller's Firebase login (the ID token),
 *   2. checks in the database that the message or notification really was just made by that caller for that person,
 *   3. reads the person's push tokens and sends a short push through Firebase Cloud Messaging.
 * Chats are end-to-end encrypted, so a message push only says who wrote, never what.
 *
 * Settings (see wrangler.toml and PUSH.md): PROJECT_ID, APP_URL, ALLOWED_ORIGINS, and the secret SERVICE_ACCOUNT (a Firebase service-account key).
 */
const enc = new TextEncoder();
const dec = new TextDecoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const RS256 = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
const RECENT_MS = 2 * 60 * 1000;

const PHRASES = {
  friend_request: "sent you a friend request", friend_accept: "accepted your friend request", follow: "followed you",
  group_invite: "invited you to a group", group_request: "asked to join your group", group_approved: "approved your request to join",
  group_deleted: "deleted a group you were in", like: "vibed your entry", comment: "commented on your entry", reply: "replied to your comment",
  comment_like: "liked your comment", repost: "reposted your entry",
};

// ---------- Firebase login ----------
let jwks = null, jwksAt = 0;
async function googleKeys() {
  if (jwks && Date.now() - jwksAt < 3_600_000) return jwks;
  const r = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
  if (!r.ok) throw new Error("could not load Google's keys");
  jwks = (await r.json()).keys;
  jwksAt = Date.now();
  return jwks;
}

/** The uid inside a valid Firebase ID token for this project. Throws when the token is not valid. */
export async function verifyIdToken(token, projectId) {
  const [h, p, s] = String(token).split(".");
  if (!s) throw new Error("bad token");
  const header = JSON.parse(dec.decode(unb64u(h)));
  const payload = JSON.parse(dec.decode(unb64u(p)));
  if (header.alg !== "RS256") throw new Error("bad algorithm");
  const jwk = (await googleKeys()).find((k) => k.kid === header.kid);
  if (!jwk) throw new Error("unknown key");
  const key = await crypto.subtle.importKey("jwk", jwk, RS256, false, ["verify"]);
  if (!(await crypto.subtle.verify(RS256.name, key, unb64u(s), enc.encode(`${h}.${p}`)))) throw new Error("bad signature");
  const now = Date.now() / 1000;
  if (payload.aud !== projectId || payload.iss !== `https://securetoken.google.com/${projectId}` || !(payload.exp > now) || !payload.sub) throw new Error("token not valid for this app");
  return payload.sub;
}

// ---------- the service account (to read the database and send pushes) ----------
let cached = { token: "", until: 0 };
export async function accessToken(env) {
  if (cached.token && Date.now() < cached.until) return cached.token;
  const sa = JSON.parse(env.SERVICE_ACCOUNT);
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(enc.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claim = b64u(enc.encode(JSON.stringify({
    iss: sa.client_email, aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
    scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging",
  })));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), RS256, false, ["sign"]);
  const sig = b64u(await crypto.subtle.sign(RS256.name, key, enc.encode(`${head}.${claim}`)));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claim}.${sig}` }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error("could not get an access token");
  cached = { token: j.access_token, until: Date.now() + (j.expires_in - 300) * 1000 };
  return cached.token;
}

// ---------- database (Firestore REST, as the service account) ----------
const base = (env) => `https://firestore.googleapis.com/v1/projects/${env.PROJECT_ID}/databases/(default)/documents`;
async function api(env, url, init = {}) {
  const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${await accessToken(env)}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`database ${r.status}`);
  return r.status === 204 ? {} : r.json();
}
const str = (f) => f?.stringValue ?? "";
const time = (f) => (f?.timestampValue ? Date.parse(f.timestampValue) : 0);
const pairId = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
const safe = (id) => /^[A-Za-z0-9_-]{1,128}$/.test(id);

async function nameOf(env, uid) {
  const d = await api(env, `${base(env)}/profiles/${uid}`);
  return str(d?.fields?.displayName) || "Someone";
}

/** The message or notification the caller says they just made, or null when it is not theirs, not recent, or does not exist. */
async function whatHappened(env, sender, req) {
  const to = String(req.to ?? "");
  if (!safe(to) || to === sender) return null;
  if (req.kind === "message") {
    const q = { structuredQuery: { from: [{ collectionId: "messages" }], orderBy: [{ field: { fieldPath: "createdAt" }, direction: "DESCENDING" }], limit: 1 } };
    const rows = await api(env, `${base(env)}/conversations/${pairId(sender, to)}:runQuery`, { method: "POST", body: JSON.stringify(q) });
    const m = rows?.find((x) => x.document)?.document;
    if (!m || str(m.fields?.from) !== sender || Date.now() - time(m.fields?.createdAt) > RECENT_MS) return null;
    return { id: `m:${m.name}`, title: await nameOf(env, sender), body: "Sent you a message", url: `/#/m/${encodeURIComponent(sender)}`, tag: `chat-${sender}` };
  }
  if (req.kind === "note" && safe(String(req.id ?? ""))) {
    const n = await api(env, `${base(env)}/users/${to}/notifications/${req.id}`);
    if (!n || str(n.fields?.actorUid) !== sender || Date.now() - time(n.fields?.createdAt) > RECENT_MS) return null;
    const phrase = PHRASES[str(n.fields?.type)] ?? "sent you a notification";
    return { id: `n:${to}:${req.id}:${str(n.fields?.createdAt?.timestampValue ?? n.fields?.createdAt)}`, title: "VibeBook", body: `${await nameOf(env, sender)} ${phrase}`, url: "/", tag: str(n.fields?.type) || "vibebook" };
  }
  return null;
}

// ---------- sending ----------
async function sendPushes(env, to, what) {
  const list = await api(env, `${base(env)}/users/${to}/pushTokens?pageSize=20`);
  const tokens = (list?.documents ?? []).map((d) => decodeURIComponent(d.name.split("/").pop()));
  let sent = 0;
  for (const token of tokens) {
    const r = await fetch(`https://fcm.googleapis.com/v1/projects/${env.PROJECT_ID}/messages:send`, {
      method: "POST", headers: { Authorization: `Bearer ${await accessToken(env)}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: { token, data: { title: what.title, body: what.body, url: `${env.APP_URL}${what.url}`, tag: what.tag }, webpush: { headers: { Urgency: "high" } } } }),
    });
    if (r.ok) sent++;
    else if (r.status === 404 || r.status === 400) await api(env, `${base(env)}/users/${to}/pushTokens/${encodeURIComponent(token)}`, { method: "DELETE" }).catch(() => {});
  }
  return sent;
}

// ---------- small guards against misuse (per worker instance, best effort) ----------
const seen = new Map();
const hits = new Map();
function allowed(sender) {
  const now = Date.now();
  const recent = (hits.get(sender) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= 40) return false;
  hits.set(sender, [...recent, now]);
  return true;
}
function firstTime(id) {
  const now = Date.now();
  for (const [k, t] of seen) if (now - t > 5 * 60_000) seen.delete(k);
  if (seen.has(id)) return false;
  seen.set(id, now);
  return true;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") ?? "";
    const okOrigins = String(env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    const cors = { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Max-Age": "86400", Vary: "Origin" };
    const reply = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
    if (!okOrigins.includes(origin)) return new Response("Forbidden", { status: 403 });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "POST") return reply(405, { error: "POST only" });
    try {
      const sender = await verifyIdToken((request.headers.get("Authorization") ?? "").replace(/^Bearer /, ""), env.PROJECT_ID);
      if (!allowed(sender)) return reply(429, { error: "slow down" });
      const body = await request.json();
      const what = await whatHappened(env, sender, body);
      if (!what) return reply(200, { sent: 0 });
      if (!firstTime(what.id)) return reply(200, { sent: 0 });
      return reply(200, { sent: await sendPushes(env, String(body.to), what) });
    } catch (err) {
      return reply(401, { error: String(err.message ?? err) });
    }
  },
};
