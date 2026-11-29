import { auth } from "./firebase";

/**
 * Tells the push server that a message or notification was just made, so it can send a push to the other person.
 * The server checks in the database that it is real, so this only carries who and what kind. It never carries message text.
 * Does nothing when there is no push server set (VITE_PUSH_URL), and never fails the thing that called it.
 */
const RAW = (import.meta.env.VITE_PUSH_URL as string | undefined)?.trim();
// forgiving about how the address was typed: "name.workers.dev" works as well as "https://name.workers.dev/"
const URL = RAW ? `${/^https?:\/\//i.test(RAW) ? RAW : `https://${RAW}`}`.replace(/\/+$/, "") : undefined;

export type PushPing = { kind: "message"; to: string } | { kind: "note"; to: string; id: string };

export function pingPush(ping: PushPing): void {
  if (!URL || !auth.currentUser) return;
  void auth.currentUser.getIdToken().then((token) =>
    fetch(URL, { method: "POST", keepalive: true, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(ping) }),
  ).catch(() => { /* a missed push is not worth failing for */ });
}

export const pushServerSet = () => !!URL;
