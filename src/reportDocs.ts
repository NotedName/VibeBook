import type { Entry } from "./entries";
import { clockTime } from "./report";
import { formatHM, sumMinutes, weekEnd, weekOfMonthLabel, weekStart } from "./weeks";

/**
 * The content of an exported report, laid out like the school's daily OJT report: a heading, the trainee's details, a table
 * of Dates / Activity/ies / Skill/s Acquired, then "Pictures taken during the Week" with the descriptions beside them.
 * This file only builds that content; reportWord.ts and reportPdf.ts draw it.
 */
export type ReportKind = "daily" | "weekly" | "monthly" | "period" | "plan";

/** Printed at the top of every report. Blank lines are left out (except the trainee's own two). `program` is the course. */
export type ReportDetails = {
  traineeName: string; term: string;
  school: string; department: string; program: string; schoolYear: string;
  /** the line under the school name, e.g. "Meycauayan City, Bulacan" */
  location: string;
  /** where the trainee is deployed, and the first day there (YYYY-MM-DD); the supervisor's name for the DTR */
  company: string; deployed: string; supervisor: string;
};
export const DEFAULT_LOCATION = "Meycauayan City, Bulacan";
export const EMPTY_DETAILS: ReportDetails = { traineeName: "", term: "", school: "", department: "", program: "", schoolYear: "", location: DEFAULT_LOCATION, company: "", deployed: "", supervisor: "" };

/** Capitals on the first letter of every word, so the printed text is uniform. The other letters are left as typed (BSIT stays BSIT). */
export const capitalizeWords = (s: string) => s.replace(/(^|[\s\-/(])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());

/** A JPEG ready to place in a document. */
export type ReportImage = { bytes: Uint8Array; width: number; height: number };

export type ReportTable = {
  headers: string[];
  /** Column widths in inches; they add up to the 6.5 inches between the margins. */
  widths: number[];
  rows: string[][];
  /** A bold last row, e.g. the total hours. */
  footer?: string[];
};

/**
 * A row of the pictures-and-descriptions table. A "day" row is a heading across the table; an "entry" row holds one entry:
 * its pictures on the left and its title and description on the right, side by side.
 */
export type ReportRow =
  | { kind: "day"; label: string }
  | { kind: "entry"; time: string; title: string; images: ReportImage[]; paragraphs: string[] };

export type ReportModel = {
  /** School name first (printed bold), then the department, program and school year. */
  headerLines: string[];
  /** page footer text; the page number is added by the writer. Empty when the header and footer are left out. */
  footer: string;
  title: string;
  info: string[];
  table: ReportTable;
  picturesTitle: string;
  groups: ReportRow[];
  fileName: string;
};

export type ReportInput = {
  /** false leaves out the page header and footer (for paper that already has them) */
  headerFooter?: boolean;
  kind: ReportKind;
  /** First and last day, YYYY-MM-DD. A daily report has from === to. */
  from: string;
  to: string;
  /** Your own entries. Only those inside the dates are used. */
  entries: Entry[];
  details: ReportDetails;
  /** Photos by entry id, in the entry's own order. Leave empty to print no pictures. */
  photos?: Map<string, ReportImage[]>;
  showHours?: boolean;
};

const byTime = (a: Entry, b: Entry) => (a.date + a.time).localeCompare(b.date + b.time);

/** The entries a report with these dates would cover, oldest first. */
export const entriesInRange = (entries: Entry[], from: string, to: string): Entry[] =>
  entries.filter((e) => e.date >= from && e.date <= to).sort(byTime);

/** The first and last day of the month a day is in. */
export function monthBounds(day: string): { from: string; to: string } {
  const [y, m] = day.split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(new Date(y, m, 0).getDate())}` };
}

/** The first and last day a kind of report covers, given the day picked. Custom reports use the dates as given. */
export function reportRange(kind: ReportKind, day: string, from: string, to: string): { from: string; to: string } {
  if (kind === "daily") return { from: day, to: day };
  if (kind === "weekly") return { from: weekStart(day), to: weekEnd(day) };
  if (kind === "monthly") return monthBounds(day);
  return { from, to };
}

const monthDay = (date: string, withYear: boolean) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}) });
};

/** Titles and skills are joined with commas, so a trailing full stop or comma would read oddly. */
const tidy = (s: string) => s.trim().replace(/[.,;:\s]+$/, "");

/** Skills of several entries, each once (ignoring capitals), in the order first met. */
function uniqueSkills(list: Entry[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  list.forEach((e) => e.skills.forEach((raw) => {
    const s = raw.trim();
    if (s && !seen.has(s.toLowerCase())) { seen.add(s.toLowerCase()); out.push(capitalizeWords(s)); }
  }));
  return out;
}

/** A description as paragraphs: one per line of text, blank lines dropped. */
const paragraphsOf = (text: string) => text.split(/\n+/).map((p) => p.trim()).filter(Boolean);

export function reportFileName(kind: ReportKind, from: string, to: string): string {
  if (kind === "daily") return `OJT_Daily_Report_${from}`;
  if (kind === "weekly") return `OJT_Weekly_Report_${from}_to_${to}`;
  if (kind === "monthly") return `OJT_Monthly_Report_${from.slice(0, 7)}`;
  if (kind === "plan") return `OJT_Training_Plan_${from}_to_${to}`;
  return `OJT_Report_${from}_to_${to}`;
}

export function buildReport(input: ReportInput): ReportModel {
  const { kind, from, to, details, showHours = false } = input;
  const list = entriesInRange(input.entries, from, to);
  const manyYears = from.slice(0, 4) !== to.slice(0, 4);

  // One table row per day that has entries.
  const days = new Map<string, Entry[]>();
  list.forEach((e) => days.set(e.date, [...(days.get(e.date) ?? []), e]));
  const rows = [...days].map(([date, es]) => {
    const row = [monthDay(date, manyYears), es.map((e) => capitalizeWords(tidy(e.title))).filter(Boolean).join(", "), uniqueSkills(es).join(", ")];
    return showHours ? [...row, sumMinutes(es) > 0 ? formatHM(sumMinutes(es)) : "–"] : row;
  });
  const table: ReportTable = showHours
    ? { headers: ["Dates", "Activity/ies", "Skill/s Acquired", "Hours"], widths: [1.0, 2.8, 1.9, 0.8], rows, footer: ["Total", "", "", formatHM(sumMinutes(list))] }
    : { headers: ["Dates", "Activity/ies", "Skill/s Acquired"], widths: [1.2, 3.2, 2.1], rows };

  // Pictures and descriptions: a heading for each day, then one row per entry under it, so nothing is mixed together.
  const longDay = (d: string) => { const [y, m, dd] = d.split("-").map(Number); return new Date(y, m - 1, dd).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }); };
  const groups: ReportRow[] = [];
  for (const [date, es] of days) {
    const shown = es.filter((e) => !e.hoursOnly || e.description.trim() || (input.photos?.get(e.id)?.length ?? 0) > 0);
    if (shown.length === 0) continue;
    groups.push({ kind: "day", label: longDay(date) });
    for (const e of shown) {
      groups.push({ kind: "entry", time: e.hoursOnly ? "" : clockTime(e.time), title: capitalizeWords(tidy(e.title)), images: input.photos?.get(e.id) ?? [], paragraphs: paragraphsOf(e.description) });
    }
  }

  const headerLines = [details.school, details.location, details.department, details.program].map((l) => capitalizeWords(l.trim()))
    .concat(details.schoolYear ? `S.Y. ${details.schoolYear.replace(/^S\.?Y\.?\s*/i, "")}` : "").filter(Boolean);
  const info = [`Name of Trainee: ${capitalizeWords(details.traineeName.trim())}`, `Term: ${capitalizeWords(details.term.trim())}`];
  if (kind !== "daily") info.push(`Period: ${monthDay(from, true)} – ${monthDay(to, true)}`);

  const reportTitle = kind === "daily" ? "DAILY OJT REPORT" : kind === "weekly" ? "WEEKLY OJT REPORT" : kind === "monthly" ? "MONTHLY OJT REPORT" : "OJT REPORT";
  const withHF = input.headerFooter !== false;
  return {
    headerLines: withHF ? headerLines : [],
    footer: withHF ? [capitalizeWords(details.traineeName.trim()), reportTitle].filter(Boolean).join("  ·  ") : "",
    title: reportTitle,
    info,
    table,
    picturesTitle: kind === "daily" ? "Pictures taken during the Day:" : kind === "weekly" ? "Pictures taken during the Week:" : kind === "monthly" ? "Pictures taken during the Month:" : "Pictures taken during the Period:",
    groups,
    fileName: reportFileName(kind, from, to),
  };
}

/** Total hours of the entries a report would cover, for the preview line in the export sheet. */
export const rangeMinutes = (entries: Entry[], from: string, to: string) => sumMinutes(entriesInRange(entries, from, to));
