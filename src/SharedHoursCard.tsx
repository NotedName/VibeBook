import { useCanSee } from "./audience";
import { useSharedHours, useSharedSchedule } from "./hours";
import { projectFinish } from "./availability";
import { longDay, todayStr } from "./report";
import type { Audience } from "./types";
import { formatHM } from "./weeks";
import { HoursSkeleton } from "./Skeleton";

/** The hours someone has chosen to show on their profile (Settings > Privacy > Who can see my hours). Nothing is drawn when they have not. */
export default function SharedHoursCard({ uid, audience, scheduleAudience }: { uid: string; audience: Audience; /** who may see their schedule: the estimate needs both the hours and the schedule */ scheduleAudience: Audience }) {
  const can = useCanSee(uid, audience);
  const canSchedule = useCanSee(uid, scheduleAudience);
  const hours = useSharedHours(uid, can === true);
  const schedule = useSharedSchedule(uid, canSchedule === true);
  if (can !== true || hours === null) return null;
  if (hours === undefined) return <HoursSkeleton />;
  const { minutes, requiredMinutes } = hours;
  // like your own hours card: when they will finish, from the hours and the schedule they share with you
  const projection = requiredMinutes && schedule ? projectFinish(requiredMinutes - minutes, todayStr(), 0, schedule) : null;
  const pct = requiredMinutes ? Math.min(100, Math.round((minutes / requiredMinutes) * 100)) : 0;
  return (
    <section className="hours" aria-label="Hours">
      <div className="hours-top">
        <div className="hours-total">
          <b>{formatHM(minutes)}</b>
          <span>{requiredMinutes ? `of ${formatHM(requiredMinutes)} required` : "hours logged"}</span>
        </div>
      </div>
      {requiredMinutes && (
        <>
          <div className={`hours-bar${minutes > requiredMinutes ? " over" : ""}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}
            aria-label={minutes > requiredMinutes ? `Required hours reached, ${formatHM(minutes - requiredMinutes)} overtime` : `${pct}% of required hours`}><i style={{ width: `${pct}%` }} /></div>
          <p className="hint hours-line">{minutes > requiredMinutes ? <>Required hours reached<span className="ot-badge">+{formatHM(minutes - requiredMinutes)} overtime</span></> : minutes === requiredMinutes ? "Required hours reached." : `${formatHM(requiredMinutes - minutes)} to go · ${pct}% done`}</p>
          {projection && projection !== "done" && (
            <p className="hint hours-line">About <b>{projection.availableDays}</b> more available {projection.availableDays === 1 ? "day" : "days"} at {formatHM(schedule!.hoursPerDay * 60)} a day · finishing around <b>{longDay(projection.finishDate)}</b></p>
          )}
        </>
      )}
    </section>
  );
}
