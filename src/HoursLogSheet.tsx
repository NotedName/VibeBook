import { useEffect, useMemo, useState } from "react";
import type { Entry } from "./entries";
import { deleteHours } from "./entries";
import { runningMinutes, type RunningClock } from "./hours";
import { defaultTimes, holidayOn, isAvailable, type Availability, type BreakPlan } from "./availability";
import { hhmm } from "./hoursCount";
import { clockTime, todayStr } from "./report";
import { entryMinutes, formatHM, spanMinutes, sumMinutes } from "./weeks";
import { useSession } from "./session";
import { CheckIcon, ClockIcon, CloseIcon, EditIcon, PlusIcon, TrashIcon } from "./icons";
import PastHoursSheet from "./PastHoursSheet";
import ConfirmDialog from "./ConfirmDialog";
import { useScrollLock } from "./scrollLock";

/**
 * Logged hours, like an attendance record: one card per day with time in, time out and the day's total, and a status (full day, half day,
 * partial, no log). Tap a day to see the schedule against what was done, the logs of that day, and to edit or delete them.
 */
const ymd = (d: string) => { const [y, m, day] = d.split("-").map(Number); return new Date(y, m - 1, day); };
const addDay = (d: string, n: number) => { const t = ymd(d); t.setDate(t.getDate() + n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
const PAGE = 31;

type Status = "over" | "full" | "half" | "partial" | "none";
const STATUS_LABEL: Record<Status, string> = { over: "Overtime", full: "Full day", half: "Half day", partial: "Partial", none: "No log" };

export default function HoursLogSheet({ entries, clock, plan, availability: a, onClose }: {
  entries: Entry[]; clock: RunningClock | null; plan?: BreakPlan | null; availability: Availability; onClose: () => void;
}) {
  const s = useSession();
  useScrollLock();
  const [day, setDay] = useState<string | null>(null);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [deleting, setDeleting] = useState<Entry | null>(null);
  const [pastFor, setPastFor] = useState<string | null>(null); // the day the "are you adding this properly" question is about
  const [pastOpen, setPastOpen] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [error, setError] = useState("");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !day && !editing && !deleting && !pastFor && !pastOpen) onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, day, editing, deleting, pastFor, pastOpen]);

  const logged = useMemo(() => entries.filter((e) => e.clockIn && e.clockOut), [entries]);
  const byDay = useMemo(() => {
    const m = new Map<string, Entry[]>();
    logged.forEach((e) => m.set(e.date, [...(m.get(e.date) ?? []), e].sort((x, y) => (x.clockIn! < y.clockIn! ? -1 : 1))));
    return m;
  }, [logged]);

  const sched = { start: a.startTime ?? defaultTimes(a.hoursPerDay).startTime, end: a.endTime ?? defaultTimes(a.hoursPerDay).endTime };
  const planMinutes = a.hoursPerDay * 60;
  const today = todayStr();
  const firstLogged = [...byDay.keys()].sort()[0] ?? today;
  const first = a.startDate && a.startDate < firstLogged ? a.startDate : firstLogged;

  /** Newest first: every day with hours, and every workday since the start that has none. */
  const days = useMemo(() => {
    const out: string[] = [];
    for (let d = today; d >= first; d = addDay(d, -1)) {
      if (byDay.has(d) || (isAvailable(d, a) && !holidayOn(d, a))) out.push(d);
    }
    return out;
  }, [byDay, a, first, today]);

  const minutesOf = (d: string) => sumMinutes(byDay.get(d) ?? []);
  const statusOf = (d: string): Status => {
    const m = minutesOf(d);
    if (m <= 0) return "none";
    if (planMinutes > 0 && m > planMinutes * 1.05) return "over"; // more than the planned day is overtime
    return m >= planMinutes * 0.9 ? "full" : m >= planMinutes * 0.4 ? "half" : "partial";
  };
  const edits = logged.filter((e) => e.startEdited).length;

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && !day && onClose()}>
      <div className="sheet att-sheet" role="dialog" aria-modal="true" aria-label="Logged hours">
        <div className="sheet-head">
          <h2>Logged hours</h2>
          <button type="button" className="icon-btn close" aria-label="Close" onClick={onClose}><CloseIcon /></button>
        </div>
        <div className="sheet-body">
          <button type="button" className="btn small" onClick={() => setPastFor("")}><PlusIcon />Add past hours</button>
          {error && <p className="error" role="alert">{error}</p>}
          <p className="hint">
            {logged.length === 0 ? "Nothing logged yet." : <><b>{formatHM(sumMinutes(logged))}</b> over {byDay.size} {byDay.size === 1 ? "day" : "days"}{edits > 0 ? ` · ${edits} with an edited start` : ""}.</>}
          </p>

          {clock && <div className="att-divider first">Running now</div>}
          {clock && (
            <div className="att-card running" role="status">
              <span className="att-date"><small>{ymd(clock.date).toLocaleDateString("en-US", { month: "short" }).toUpperCase()}</small><b>{Number(clock.date.slice(8))}</b><small>Now</small></span>
              <div className="att-main">
                <div className="att-cols">
                  <div><small>TIME IN</small><b>{clockTime(clock.time)}</b></div>
                  <div><small>TIME OUT</small><b>Running</b></div>
                  <div><small>TOTAL</small><b>{hhmm(runningMinutes(clock, Date.now(), plan))}</b></div>
                </div>
                <div className="att-meta"><span className="att-badge now"><ClockIcon />Clocked in</span>{clock.edited && <span className="att-sub">Start edited · was {clockTime(clock.origTime!)}</span>}</div>
              </div>
            </div>
          )}

          {clock && <div className="att-divider">Logged days</div>}
          <ul className="att-list">
            {days.slice(0, shown).map((d) => {
              const list = byDay.get(d) ?? [];
              const st = statusOf(d);
              const dt = ymd(d);
              return (
                <li key={d}>
                  <button type="button" className={`att-card ${st}`} onClick={() => setDay(d)} aria-label={`${dt.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}: ${STATUS_LABEL[st]}${st !== "none" ? `, ${hhmm(minutesOf(d))}` : ""}. Open the day`}>
                    <span className="att-date"><small>{dt.toLocaleDateString("en-US", { month: "short" }).toUpperCase()}</small><b>{dt.getDate()}</b><small>{dt.toLocaleDateString("en-US", { weekday: "short" })}</small></span>
                    <div className="att-main">
                      <div className="att-cols">
                        <div><small>TIME IN</small><b>{list.length ? clockTime(list[0].clockIn!) : "--"}</b></div>
                        <div><small>TIME OUT</small><b>{list.length ? clockTime(list[list.length - 1].clockOut!) : "--"}</b></div>
                        <div><small>TOTAL</small><b>{list.length ? hhmm(minutesOf(d)) : "--"}</b></div>
                      </div>
                      <div className="att-meta">
                        <span className={`att-badge ${st}`}>{st === "full" || st === "half" || st === "over" ? <CheckIcon /> : null}{STATUS_LABEL[st]}{st === "over" ? ` +${formatHM(minutesOf(d) - planMinutes)}` : ""}</span>
                        <span className="att-sub">{dt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}{list.some((e) => e.startEdited) ? " · start edited" : ""}</span>
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
          {days.length > shown && <button type="button" className="btn" onClick={() => setShown((n) => n + PAGE)}>Show earlier days</button>}
          {days.length === 0 && !clock && <p className="hint">Days appear here once you log hours or your starting date has passed.</p>}
        </div>
      </div>

      {day && (
        <DaySheet
          date={day} entries={byDay.get(day) ?? []} sched={sched} planMinutes={planMinutes}
          onClose={() => setDay(null)} onEdit={setEditing} onDelete={setDeleting} onAdd={() => setPastFor(day)}
        />
      )}
      {editing && <PastHoursSheet entry={editing} onClose={() => setEditing(null)} />}
      {pastOpen !== null && <PastHoursSheet initialDate={pastOpen} onClose={() => setPastOpen(null)} />}
      {pastFor !== null && (
        <ConfirmDialog title="Add hours for a past day?" confirmLabel="Yes, I worked it" onCancel={() => setPastFor(null)} onConfirm={() => { setPastOpen(pastFor); setPastFor(null); }}>
          <p>Only add a shift you really worked. Honest hours keep your logbook and reports trustworthy. Are you adding this the right way?</p>
        </ConfirmDialog>
      )}
      {deleting && (
        <ConfirmDialog title="Delete these hours?" confirmLabel="Delete hours" danger onCancel={() => setDeleting(null)}
          onConfirm={() => { const e = deleting; setDeleting(null); setError(""); deleteHours(s.uid, e).catch(() => setError("Could not delete the hours. Try again.")); }}>
          <p>{ymd(deleting.date).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}, {clockTime(deleting.clockIn!)} – {clockTime(deleting.clockOut!)}. {deleting.hoursOnly ? "The shift is removed." : "The entry stays; only its hours are removed."}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

/** One day: the schedule against what was done, the total, and every log of the day with edit and delete. */
function DaySheet({ date, entries, sched, planMinutes, onClose, onEdit, onDelete, onAdd }: {
  date: string; entries: Entry[]; sched: { start: string; end: string } | null; planMinutes: number;
  onClose: () => void; onEdit: (e: Entry) => void; onDelete: (e: Entry) => void; onAdd: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  const dt = ymd(date);
  const total = sumMinutes(entries);
  const raw = entries.reduce((n, e) => n + Math.max(0, spanMinutes(e.clockIn!, e.clockOut!) - (e.breakMinutes ?? 0)), 0);
  const breaks = entries.reduce((n, e) => n + (e.breakMinutes ?? 0), 0);
  const logs = entries.reduce((n, e) => n + 2 + (e.breakMinutes ? 1 : 0), 0);
  return (
    <div className="overlay day-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet att-day" role="dialog" aria-modal="true" aria-label={dt.toLocaleDateString("en-US", { dateStyle: "full" })}>
        <div className="sheet-head">
          <div className="att-day-title">
            <h2>{dt.toLocaleDateString("en-US", { weekday: "long" })}</h2>
            <small>{dt.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</small>
          </div>
          {entries.length > 0 && <span className="att-pill">{logs} {logs === 1 ? "log" : "logs"}</span>}
          <button type="button" className="icon-btn close" aria-label="Close" onClick={onClose}><CloseIcon /></button>
        </div>
        <div className="sheet-body">
          <dl className="att-summary">
            {sched && <div><dt>Scheduled</dt><dd>{clockTime(sched.start)} – {clockTime(sched.end)}</dd></div>}
            <div><dt>Actual</dt><dd>{entries.length ? `${clockTime(entries[0].clockIn!)} – ${clockTime(entries[entries.length - 1].clockOut!)}` : "No hours logged"}</dd></div>
            {breaks > 0 && <div><dt>Break</dt><dd>{formatHM(breaks)}</dd></div>}
            <div className="total"><dt>TOTAL</dt><dd>{entries.length ? hhmm(total) : "--"}</dd></div>
          </dl>
          {entries.length > 0 && total !== raw && <p className="hint">Counted as {formatHM(total)}, rounded from {formatHM(raw)} to half hours within your schedule.</p>}
          {entries.length > 0 && planMinutes > 0 && <p className="hint">{total > planMinutes * 1.05 ? `Overtime · ${formatHM(total - planMinutes)} over` : total >= planMinutes * 0.9 ? "Full day" : total >= planMinutes * 0.4 ? "Half day" : "Partial day"} · {formatHM(total)} of {formatHM(planMinutes)} planned.</p>}

          <h3 className="att-raw-title">Raw logs</h3>
          {entries.length === 0 ? <p className="hint">Nothing logged for this day.</p> : (
            <ul className="att-raw">
              {entries.map((e) => (
                <li key={e.id} className="att-shift">
                  <div className="att-log in"><i><ClockIcon /></i><span><small>Time in</small><b>{clockTime(e.clockIn!)}</b></span></div>
                  {!!e.breakMinutes && <div className="att-log"><i><ClockIcon /></i><span><small>Break</small><b>{formatHM(e.breakMinutes)}</b></span></div>}
                  <div className="att-log out"><i><ClockIcon /></i><span><small>Time out{e.clockOut! < e.clockIn! ? " (next day)" : ""}</small><b>{clockTime(e.clockOut!)}</b></span></div>
                  <div className="att-shift-actions">
                    <span className="att-sub">{formatHM(entryMinutes(e))} counted{e.startEdited && e.originalStart ? ` · start was ${clockTime(e.originalStart)}` : ""}</span>
                    <button type="button" className="btn small" onClick={() => onEdit(e)}><EditIcon /><span className="lbl">Edit</span></button>
                    <button type="button" className="btn small danger" onClick={() => onDelete(e)}><TrashIcon /><span className="lbl">Delete</span></button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={onAdd}><PlusIcon />{entries.length ? "Add another shift" : "Add hours for this day"}</button>
          <button type="button" className="btn primary" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}
