import { useEffect, useRef } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "./firebase";
import { usePreferences } from "./preferences";
import { todayStr } from "./report";
import { defaultTimes, isAvailable, toMinutes, type Availability } from "./availability";
import { runningMinutes, type RunningClock } from "./hours";

/**
 * "Remind me to log my work" (Settings > Preferences > Notifications): once a day at the chosen time, a notification with the app's
 * picture. It is skipped when you already wrote an entry today. Browsers can only deliver it while VibeBook is open (or installed and
 * running); a reminder that arrives when the app is closed needs push notifications from a server, which this app does not have.
 */
const nextRun = (hhmm: string, from = new Date()): number => {
  const [h, m] = hhmm.split(":").map(Number);
  const t = new Date(from);
  t.setHours(h, m, 0, 0);
  if (t.getTime() <= from.getTime()) t.setDate(t.getDate() + 1);
  return t.getTime();
};

export const canNotify = () => typeof Notification !== "undefined";

/** Asks the browser for permission (must be called from a tap). Resolves to whether reminders can be shown. */
export async function allowReminders(): Promise<boolean> {
  if (!canNotify()) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  return (await Notification.requestPermission()) === "granted";
}

async function loggedToday(uid: string): Promise<boolean> {
  try {
    const snap = await getDocs(query(collection(db, "users", uid, "entries"), where("date", "==", todayStr())));
    return snap.docs.some((d) => d.data().hoursOnly !== true && d.data().archived !== true);
  } catch { return false; }
}

export function useLogReminder(uid: string, notify: (message: string) => void): void {
  const { reminderOn, reminderTime } = usePreferences();
  useEffect(() => {
    if (!reminderOn) return;
    let timer = 0;
    const arm = () => {
      timer = window.setTimeout(async () => {
        if (!(await loggedToday(uid))) {
          const body = "Take a minute to log what you did today. Add a photo to remember it by.";
          if (canNotify() && Notification.permission === "granted") {
            new Notification("Time to log your work", { body, icon: "/icon-192.png", badge: "/icon-192.png", tag: "vibebook-log-reminder", ...({ image: "/icon-512.png" } as object) });
          } else notify("Time to log your work. Add today's entry and a photo.");
        }
        arm();
      }, Math.min(nextRun(reminderTime) - Date.now(), 2 ** 31 - 1));
    };
    arm();
    return () => window.clearTimeout(timer);
  }, [reminderOn, reminderTime, uid, notify]);
}


/**
 * Clock reminders (Settings > Notifications): a nudge to clock in when the scheduled day starts, and to clock out before it ends, so you
 * do not go over your allocated time. After the scheduled end it keeps nudging every 30 minutes while you are still clocked in (up to four
 * times). It uses the start and end times from Edit hours and only runs on your available days. Like the log reminder it works while
 * VibeBook is open or installed and running; a phone that has closed the app cannot be reached without a server.
 */
const slotKey = (uid: string, date: string, what: string) => `vibebook.clockRem.${uid}.${date}.${what}`;
const was = (k: string) => { try { return localStorage.getItem(k); } catch { return "x"; } };
const mark = (k: string, v = "1") => { try { localStorage.setItem(k, v); } catch { /* may repeat */ } };

export function useClockReminders(uid: string, notify: (m: string) => void, availability: Availability, clock: RunningClock | null | undefined): void {
  const prefs = usePreferences();
  const latest = useRef({ prefs, availability, clock, notify });
  latest.current = { prefs, availability, clock, notify };
  const on = prefs.remindClockIn || prefs.remindClockOut;

  useEffect(() => {
    if (!on) return;
    const show = (title: string, body: string, tag: string) => {
      if (canNotify() && Notification.permission === "granted") new Notification(title, { body, icon: "/icon-192.png", badge: "/icon-192.png", tag });
      else latest.current.notify(body);
      try { navigator.vibrate?.([120, 60, 120]); } catch { /* not supported */ }
    };
    const tick = () => {
      const { prefs: p, availability: a, clock: c } = latest.current;
      if (c === undefined) return; // the clock has not loaded yet
      const date = todayStr();
      if (!isAvailable(date, a)) return;
      const t = defaultTimes(a.hoursPerDay);
      const start = toMinutes(a.startTime ?? t.startTime), end = toMinutes(a.endTime ?? t.endTime);
      if (!(end > start)) return;
      const now = new Date();
      const mins = now.getHours() * 60 + now.getMinutes();

      if (p.remindClockIn && c === null && mins >= start - p.remindLead && mins < Math.min(end, start + 120)) {
        const k = slotKey(uid, date, "in");
        if (!was(k)) { mark(k); show("Time to clock in", mins < start ? `Your day starts in ${start - mins} min. Clock in so your hours are counted.` : "Your day has started. Clock in so your hours are counted.", "vibebook-clock-in"); }
      }
      if (p.remindClockOut && c) {
        const planned = a.hoursPerDay * 60;
        const worked = runningMinutes(c);
        const k = slotKey(uid, date, "out");
        if ((mins >= end - p.remindLead || worked >= planned - p.remindLead) && !was(k)) {
          mark(k);
          show("Time to clock out", mins >= end - p.remindLead && mins < end ? `Your scheduled day ends in ${end - mins} min. Clock out so you do not go over.` : worked >= planned ? `You have reached your ${Math.round(planned / 60 * 10) / 10} hours for today. Clock out so you do not go over.` : "Your scheduled day is about to end. Clock out so you do not go over.", "vibebook-clock-out");
        }
        if (p.remindOvertime && mins >= end + 30) {
          const slot = Math.min(4, Math.floor((mins - end) / 30));
          const nk = slotKey(uid, date, `over${slot}`);
          if (!was(nk)) { mark(nk); show("You are past your scheduled time", `You are ${mins - end} min past your scheduled end and still clocked in. Clock out if you are done.`, "vibebook-clock-over"); }
        }
      }
    };
    tick();
    const timer = window.setInterval(tick, 20_000);
    return () => window.clearInterval(timer);
  }, [on, uid]);
}
