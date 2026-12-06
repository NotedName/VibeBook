/**
 * WHAT'S NEW, shown in Settings > About > "What's new".
 *
 * NOTE FOR ANY AI ASSISTANT (or developer) WHO CHANGES THIS APP, NOW OR IN THE FUTURE:
 *   Every time you add, change, move or fix something that a person using the app can notice, add a line to the NEWEST release below
 *   (or start a new release at the top; the newest release shows the build date automatically, so its date here only matters once a newer one exists) in plain, short, friendly language. Say what the person can now do or what
 *   behaves differently, not which file you touched. Keep the list newest first. Also keep the "About" list in SettingsSheet.tsx
 *   true when a main feature is added or removed, and mention a new Firestore rule in the release so it is not forgotten to deploy.
 *   The same instruction is in AGENTS.md at the root of the project, and the owner's other lasting rules are in /.ai/conventions.json.
 */
export type Release = { date: string; title: string; changes: string[] };

export const CHANGELOG: Release[] = [
  {
    date: "2026-12-05",
    title: "Break timer, DTR breaks and safer editing",
    changes: [
      "On a break, the hours card counts up how long you have been on it, and the Resume button shows the time.",
      "The Daily Time Record export can include a Break column.",
      "The Term Journal questions and boxes in the export are evenly spaced.",
      "Leaving an edit screen with unsaved changes asks in a VibeBook dialog, for groups, your profile, entries and hours.",
      "Settings > Privacy & security no longer jumps to the passphrase boxes when it opens.",
      "Other people's hours card shows their estimated finish date, only when they share both their hours and their schedule with you.",
    ],
  },
  {
    date: "2026-12-04",
    title: "Overtime, schedules and fixes",
    changes: [
      "Hours can go past the required total: the bar fills and the card shows the overtime. Days over the planned hours show as Overtime.",
      "Logged hours: a divider separates the running clock from the days, the day cards line up evenly, and edit and delete open on top.",
      "Other people's schedules show their break time and their estimated finish date.",
      "Holidays can be added for days that have passed, and the To date has its picker.",
      "Week headings on other people's logbooks show the week number again, and their Months view includes entries shared with you through a group.",
      "Push notifications no longer need the sender ID or Web Push key in .env.",
      "The About logo is steady on small screens, and What's new shows the day it was pushed.",
    ],
  },
  {
    date: "2026-11-25",
    title: "Monthly reports, half-hour totals and reminders",
    changes: [
      "Export a monthly report, with the same days, pictures, header and footer options as the week.",
      "Hours are counted in whole and half hours, so totals are easy to add up. Recount logged hours applies it to older shifts.",
      "New Notifications tab in Settings: push, in-app alerts, the log reminder and new clock in and clock out reminders.",
      "Clock reminders nudge you at the start of your scheduled day, before it ends, and every 30 minutes after, so you do not go over your time.",
      "Each Settings tab opens at the top.",
      "The logbook, feed and notifications draw a page at a time and load more as you scroll.",
    ],
  },
  {
    date: "2026-11-24",
    title: "Cleaner reports",
    changes: [
      "Reports no longer overlap: the school lines at the top of each page stay clear of the title.",
      "Pictures and descriptions are now grouped by day, with a heading for each day.",
      "Each entry has its own row: its pictures on the left, and its title, time and description on the right, side by side.",
    ],
  },
  {
    date: "2026-11-23",
    title: "Attendance-style hours and update notice",
    changes: [
      "Logged hours are now an attendance record: one card per day with time in, time out, total and a status (full day, half day, partial, no log).",
      "Tap a day to see your schedule against what you did, the logs of that day, and edit or delete them or add another shift.",
      "Hours round to the nearest half hour and count only your scheduled day, so 7:13 to 5:35 on a 7:30 to 5:30 day counts as 9 hours with the break out. Change this in Settings > Preferences > Hours.",
      "Recount logged hours applies the rounding to hours you already logged.",
      "VibeBook now tells you when a new version has been published and how to refresh on your device.",
    ],
  },
  {
    date: "2026-11-22",
    title: "Fixes, square edges and an Updates tab",
    changes: [
      "Chat info looks right again, and changing the chat theme leaves a line in the chat for both of you.",
      "Photos open full screen again.",
      "What's new and Install now live in Settings > Updates.",
      "An entry in a private group can still have its own Who can see this for your logbook: Group members only, Friends or Public.",
      "Tabs, chips, icon buttons and other round edges are now square-edged to match the buttons.",
      "Layouts adapt better to small, wide and folding screens.",
      "Push notifications can run on the free Firebase plan with a small free Cloudflare worker (see PUSH.md).",
      "Change single dates shows your estimated finish date as you edit.",
      "On phones: buttons no longer turn black when tapped, the show-password eye stays in place, and the logo is always whole.",
      "On small screens the visibility badge and some labels shrink to icons.",
    ],
  },
  {
    date: "2026-11-21",
    title: "Chat themes, tidier chat info, install as an app",
    changes: [
      "Pick a chat theme (color) for the chat background and bubbles, shared with the other person.",
      "Chat info is organized in dropdown groups, shows that the chat is end-to-end encrypted, and has Search in conversation.",
      "Tap the person's name or photo at the top of a chat to open their profile. Tap the i for chat info.",
      "Enter sends is now clear: on, Enter sends and Shift+Enter adds a line; off, Enter adds a line and Shift+Enter sends.",
      "Your note shows how long it has left. Skills shows the count in brackets.",
      "Install VibeBook to your home screen on Android, iPhone or desktop from Settings > About. It opens offline.",
      "Posted shows the day and time. The evaluation form opens centered on the screen.",
    ],
  },
  {
    date: "2026-11-20",
    title: "One-time evaluation links, hours controls, push",
    changes: [
      "Evaluation links work once: after your supervisor exports the form, the link says \"Evaluation completed\". Making a link closes the export.",
      "The evaluation forms print shaded sections, the term dates under Date Completed, and comments in boxes like the school's form.",
      "New toggle in the export: Include header and footer, on every document.",
      "The Training Plan lists dates, activities and a blank Person Responsible column.",
      "Hours: set a Starting date, delete logged hours, add past hours inside Logged hours (with a check), and reset all hours in Settings.",
      "Settings: turn Track hours off if you only want the logbook, hide your profile and cover photo, and turn on push notifications.",
      "Entries show when something happened and, separately, when it was posted. Recent suggestions are limited to four.",
      "Skills and the chat info page are easier to read.",
    ],
  },
  {
    date: "2026-11-19",
    title: "Forms that match the school's, tour and tidy-up",
    changes: [
      "The DTR, Term Journal, Training Plan and evaluation forms now follow the school's documents closely, with an address line you can change.",
      "Evaluation forms: make a link for your supervisor, who rates you and prints the form. You never see their answers.",
      "The DTR has a supervisor name, and the plan has a company and the first day of deployment.",
      "A short tour for new people, with Skip, and again for new features. Replay it from Settings > About.",
      "Open someone's note to read it and reply, as in Messenger.",
      "Tap Skills in your logbook to see every skill. Edit logged hours without opening the entry.",
      "Settings > Data & Account can reset the hours timer, archive all entries or delete all entries.",
      "Sort goes back to Newest when you leave a tab, and shows a tag when it is not Newest.",
      "Changed dates stay marked after the day has passed.",
      "Buttons are rounded squares, menus follow Material 3, and animations are springier.",
      "Headline is now Position.",
    ],
  },
  {
    date: "2026-11-18",
    title: "OJT forms, smarter chats, tidier logbook",
    changes: [
      "Export the school's OJT forms: Daily Time Record, Term Journal Report, Training Evaluation Report and Evaluation Comments, as Word or PDF.",
      "The Daily Time Record is made from your logged hours. The evaluation forms come with your details filled in so your supervisor can edit them.",
      "The Term Journal asks the six questions in the export screen and prints your answers in the school's format.",
      "Shared entries in a chat now appear as a card, like Messenger. Reply and quick-react buttons sit beside the message menu.",
      "Pick your own quick-react emoji in Settings (this device only), with a button to go back to the original.",
      "The chat box is a rounded rectangle, the emoji button is inside it, and the camera and photo buttons fold away while you type on a small screen.",
      "Settings has a Clear suggestion history button, and suggestions are chips you switch on and off.",
      "The feed has a search button, and the People tab is now called Friends, with a clear Find people search.",
      "Logbook: Days shows only days and their hours; Weeks shows each week with its days. The Likes tab is now Vibes.",
      "Add an entry for a workday you missed, or mark it as a day off (holiday or absent). Changing single dates now toggles on and off.",
      "You can set the time an entry is about (when it happened) without changing the time it was actually posted.",
      "If the network is down you now see \"Network unavailable\" or a loading skeleton, not \"Profile not found\" or an empty Edit profile.",
      "Group owners can choose a default cover photo, and join requests moved into Manage members.",
      "Posts shared to a private group have their own \"Who can see this\" choice for your profile.",
      "Inputs and search bars share one rounded-square shape, and screens adapt better to foldables.",
      "Times are chosen from hour, minutes and AM/PM lists instead of typed.",
      "The hours card now says what is planned this week (available days × hours a day) next to what you logged.",
      "An entry shows when it was really posted. You can change the date and time it is about, but not the posted time.",
      "Marked holidays and absences stay marked, so past days off no longer count as missed workdays.",
    ],
  },
  {
    date: "2026-11-17",
    title: "Training plan, interactions and suggestions",
    changes: [
      "Export a Training Plan built from the activities in your entries.",
      "View interactions on your own entries: who vibed and who passed.",
      "Days, Weeks and Months views in other people's logbooks.",
      "A Past hours button lets you add hours for days you forgot to log.",
      "Edit an entry's date and time. Activities are separated by commas, like skills.",
      "A daily reminder to log your work, a 24-hour note on your profile, and owners can delete a group.",
    ],
  },
];

declare const __BUILD_ID__: string;
/**
 * The date shown for a release in Settings > Updates. The newest release shows the day this build was made, which is the day it was
 * pushed, so it never says tomorrow. Older releases keep the date written in the list above.
 */
export function releaseDate(r: Release, index: number): Date {
  const built = typeof __BUILD_ID__ === "string" ? new Date(__BUILD_ID__) : null;
  if (index === 0 && built && !Number.isNaN(built.getTime())) return built;
  return new Date(`${r.date}T00:00:00`);
}
