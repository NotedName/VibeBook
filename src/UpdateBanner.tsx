import { useEffect, useState } from "react";
import { isIos } from "./pwa";

/**
 * Tells people when a newer version of VibeBook has been deployed, and how to refresh. Every build writes /version.json with its id; the
 * running app compares it with its own id every few minutes and when it comes back into view. Not active in development.
 */
declare const __BUILD_ID__: string;
const BUILD = typeof __BUILD_ID__ === "string" ? __BUILD_ID__ : "dev";
const EVERY = 5 * 60_000;
const DISMISSED = "vibebook.updateDismissed";

async function newerBuild(): Promise<string | null> {
  try {
    const r = await fetch(`/version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) return null;
    const id = (await r.json()).id;
    return typeof id === "string" && id !== BUILD ? id : null;
  } catch { return null; }
}

/** The way to hard refresh on this device, in words. */
function howTo(): string {
  const ua = navigator.userAgent;
  if (isIos()) return "On iPhone or iPad, close VibeBook completely and open it again. In Safari, tap the reload button.";
  if (/android/i.test(ua)) return "On Android, pull down to refresh, or close VibeBook and open it again.";
  if (/mac/i.test(navigator.platform)) return "On a Mac, press ⌘ + Shift + R. In Safari, hold Shift and click Reload.";
  return "On Windows or Linux, press Ctrl + F5 or Ctrl + Shift + R.";
}

/** Clears what this browser saved for the app and loads it fresh: the same as a hard refresh. */
async function hardRefresh() {
  try {
    const regs = await navigator.serviceWorker?.getRegistrations();
    await Promise.all((regs ?? []).filter((r) => new URL(r.scope).pathname === "/").map((r) => r.unregister())); // not the push worker
    await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
  } catch { /* the reload below still fetches the newest page */ }
  location.reload();
}

export default function UpdateBanner() {
  const [next, setNext] = useState<string | null>(null);
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    let live = true;
    const check = () => { void newerBuild().then((id) => { if (live && id && sessionStorage.getItem(DISMISSED) !== id) setNext(id); }); };
    const first = window.setTimeout(check, 15_000);
    const timer = window.setInterval(check, EVERY);
    const onVisible = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", check);
    return () => { live = false; clearTimeout(first); clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("online", check); };
  }, []);
  if (!next) return null;
  return (
    <div className="update-banner" role="status" aria-live="polite">
      <div className="update-text">
        <b>A new version of VibeBook is available</b>
        <span>Refresh to get it. {howTo()}</span>
      </div>
      <div className="update-actions">
        <button type="button" className="btn small" onClick={() => { try { sessionStorage.setItem(DISMISSED, next); } catch { /* shown again next time */ } setNext(null); }}>Later</button>
        <button type="button" className="btn small primary" onClick={() => void hardRefresh()}>Refresh now</button>
      </div>
    </div>
  );
}
