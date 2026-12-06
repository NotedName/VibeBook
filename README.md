<div align="center">

<img src="app-icon.svg" alt="VibeBook" width="96" height="96" />

# VibeBook

**Your OJT logbook, and a small community around it.**
Log what you did, track your hours, and share your progress with the people you choose.

[Open the app](https://vibebook.web.app) · [Setup](#getting-started) · [Docs](#documentation)

</div>

---

## What it is

VibeBook is a web app (installable on Android, iPhone and desktop) for students doing on-the-job training. Every day you write an entry with photos, the skills you used and what you did. VibeBook keeps your hours, turns the logbook into the school's documents, and lets you share entries with friends, groups or the public. You decide who sees what.

It runs on **React + TypeScript** and **Firebase** (Auth and Firestore) on the free plan.

## Features

### Logbook
- **Daily entries** with several photos, video or GIF links, skills (comma separated), an activity list and a description.
- **Date it happened vs. posted:** you can set when something happened; the posted time is recorded by the server and cannot be changed.
- **Days, Weeks and Months views.** Days shows each day with its hours, Weeks adds weekly totals, Months is a calendar that marks workdays with nothing logged and lets you add an entry or mark the day off (holiday or absent).
- **Search, sort and filter**, archive, repost, **Vibe or Pass** reactions, comments, and **View interactions** on your own entries.
- Long lists load a page at a time as you scroll.

### Hours
- **Clock in and out** with breaks, or **add past hours** (with a check that you are adding them honestly).
- **Attendance-style logged hours:** one card per day with time in, time out and total, a status (full day, half day, partial, overtime, no log), and a day sheet with scheduled vs. actual and the raw logs. Edit or delete any shift.
- **Counted in whole and half hours.** Time in and out round to the nearest half hour and stay inside your scheduled day (optional: count early arrival and overtime), so totals are easy to add up.
- **Required hours with a progress bar** and an estimated finish date. Going past the requirement is shown as **overtime**.
- **Schedule:** usual work days, hours per day, start and end time, break, a starting date, single-date changes and holidays (past ones too).
- **Reminders:** a daily "log your work" reminder, and clock in / clock out reminders so you do not go over your time.
- Turn **Track hours** off if you only want the logbook.

### Exports (Word or PDF)
- **Portfolio reports:** Day, Week, Month or Date range, with every entry's pictures and description in its own row under a heading for each day.
- **OJT forms** that follow the school's documents: **Daily Time Record**, **Term Journal Report**, **OJT Training Plan**, **Practicum Training Evaluation Report** and **Evaluation Comments**.
- The evaluation forms are filled in by the supervisor from a **one-time link**. The answers never reach the database and the trainee never sees them. When the supervisor exports, the link closes.
- A toggle for the **school header and footer**, and an address line you can change.

### Social
- **Feed** (following and for you) with post search, **Friends**, follow, and a **24-hour note** on your profile.
- **Groups** (public or private) with roles, join requests, invites, a cover color or photo, and owner delete.
- **Messages** with end-to-end encryption (a passphrase you keep), replies, quick reactions with your own emoji, shared-entry cards, pinned messages, GIFs, photos, nicknames, chat themes and an Active status you can turn off.
- Choose who sees your friends, hours, schedule and clocked-in status, hide your photos, or make the whole profile private.

### Make it yours
- Material Design 3 with Expressive motion: light, dark or AMOLED, accent colors, backgrounds, text size, bold text, high contrast, reduced motion.
- A first-run **tour** with Skip, and **Settings → Updates** with what is new, install, and a notice when a new version has been published.
- **Install it** to your home screen (PWA) on Android, iPhone and desktop. It opens offline.
- **Push notifications** that arrive while the app is closed (free Cloudflare Worker, see [PUSH.md](PUSH.md)).

## Tech stack

| Part | Choice |
| --- | --- |
| App | React 19, TypeScript, Vite |
| Backend | Firebase Auth and Firestore (free Spark plan), security rules in `firestore.rules` |
| Documents | `docx` (Word) and `pdf-lib` (PDF), made in the browser |
| Messages | Web Crypto (end-to-end encryption) |
| Push | Firebase Cloud Messaging + a Cloudflare Worker (`push-worker/`) |
| Android app | Tauri 2, see [ANDROID.md](ANDROID.md) |
| Design | Material Design 3, styles in `src/material.css` |

## Getting started

**You need:** Node.js 20 or newer, a Firebase project (Auth with email/password, and Firestore), and the Firebase CLI (`npm i -g firebase-tools`).

```bash
npm install
cp .env.example .env     # then fill in your Firebase web app settings
npm run dev              # http://localhost:5173
```

### Environment (`.env`, never committed)

| Variable | What it is |
| --- | --- |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` | From Firebase console → Project settings → Your apps (required) |
| `VITE_PUSH_URL` | Address of the Cloudflare push worker, with `https://` (optional, see [PUSH.md](PUSH.md)) |
| `VITE_FIREBASE_VAPID_KEY` | Web Push key (optional; Firebase's default is used without it) |
| `VITE_APPCHECK_SITE_KEY` | Firebase App Check (optional, see [SECURITY.md](SECURITY.md)) |
| `VITE_PUBLIC_URL` | Public site address for share links, if it is not `https://vibebook.web.app/` |

### Build and deploy
```bash
npm run build                                   # type-checks, then builds to dist/
firebase deploy --only firestore:rules          # always deploy the rules when they change
firebase deploy --only hosting
```
`npm run deploy` does the build, hosting and Firestore in one go. On the free plan do not run a plain `firebase deploy` (it would try to deploy Cloud Functions).

After the first deploy, set your sign-in email links and encrypted messages up with [SETUP_AUTH.md](SETUP_AUTH.md).

## Project layout

```
src/                 the app (React + TypeScript)
  pages/             Feed, Groups, Friends, Logbook, Messages, profiles, posts
  material.css       Material 3 styles and motion (loaded last)
  formDocs.ts        the OJT forms (DTR, Journal, Plan, Evaluation, Comments)
  formWord.ts, formPdf.ts, reportWord.ts, reportPdf.ts   Word and PDF writers
  hoursCount.ts      half-hour counting rule
  changelog.ts       "What's new" shown in Settings → Updates
public/              manifest, service worker, icons
push-worker/         Cloudflare Worker that sends push notifications
functions/           optional Cloud Functions sender (needs the Blaze plan)
firestore.rules      security rules
.ai/conventions.json the project's lasting rules, readable by tools and AI assistants
```

## Documentation

| File | About |
| --- | --- |
| [PUSH.md](PUSH.md) | Turning on push notifications on the free plan |
| [ANDROID.md](ANDROID.md) | Building the Android app |
| [SETUP_AUTH.md](SETUP_AUTH.md) | Password reset, encrypted messages, private files |
| [SECURITY.md](SECURITY.md) | Abuse and flooding protection |
| [RUST_PREP.md](RUST_PREP.md), [RUST_PHOTOS.md](RUST_PHOTOS.md) | Notes on moving parts to Rust |
| [AGENTS.md](AGENTS.md) | Rules for anyone (or any AI assistant) who changes the code |

## Contributing

Read [AGENTS.md](AGENTS.md) and `.ai/conventions.json` first. In short: follow Material Design 3, keep UI text short, add a line to `src/changelog.ts` for every change people can notice, update `firestore.rules` (and say it needs deploying) when data changes, and run `npx tsc --noEmit` and `npm run build` before you finish.

## Privacy

Messages are end-to-end encrypted. Evaluation answers are never stored. Entries are private until you share them, and the Firestore rules, not the page, decide who can read what.
