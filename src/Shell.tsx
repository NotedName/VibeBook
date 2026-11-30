import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { User } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "./firebase";
import type { Entry } from "./entries";
import { toProfile } from "./profiles";
import { useSocial } from "./social";
import { syncFriendList } from "./friendList";
import { syncActivity } from "./activity";
import { useGroupInvites, useMyGroups } from "./groups";
import { useMyReposts } from "./reposts";
import { syncEntryPrivacy } from "./entryPrivacy";
import { useGroupAlerts } from "./groupAlerts";
import { useConversations } from "./messages";
import { startE2ee } from "./e2ee";
import { useActivePresence } from "./activeStatus";
import { useClockReminders, useLogReminder } from "./reminder";
import Tour, { tourDue } from "./Tour";
import { setCountRule } from "./hoursCount";
import { useHoursGoal, useRunningClock } from "./hours";
import { usePreferences } from "./preferences";
import { SessionProvider, type Session } from "./session";
import type { Profile } from "./types";
import { ArrowLeftIcon, BookIcon, CloseIcon, FeedIcon, GroupsIcon, PlusIcon, SettingsIcon, UsersIcon } from "./icons";
import EntrySheet from "./EntrySheet";
import SideColumn from "./SideColumn";
import ProfileSheet from "./ProfileSheet";
import SettingsSheet from "./SettingsSheet";
import AccountMenu from "./AccountMenu";
import DeactivatedGate from "./DeactivatedGate";
import MyLogbook from "./pages/MyLogbook";
import FeedPage from "./pages/FeedPage";
import GroupsPage from "./pages/GroupsPage";
import GroupPage from "./pages/GroupPage";
import { NetworkBanner } from "./network";
import PeoplePage from "./pages/PeoplePage";
import ArchivedPage from "./pages/ArchivedPage";
import ArchivedChatsPage from "./pages/ArchivedChatsPage";
import MessageRequestsPage from "./pages/MessageRequestsPage";
import { PersonRoute } from "./pages/PersonPage";
import PostPage from "./pages/PostPage";
import { parsePostHash } from "./share";
import { BrandName } from "./Logo";
import NotificationBell from "./NotificationBell";
import MessagesButton from "./MessagesButton";
import MessagesPage from "./pages/MessagesPage";
import ThreadPage from "./pages/ThreadPage";
import { FeedSkeleton, ProfileSkeleton } from "./Skeleton";
import { hideSplash } from "./splash";
import { useScrollLock } from "./scrollLock";
import { slideIn, slideOut, useSlidingIndicator } from "./slide";

type Route =
  | { name: "me" } | { name: "archived" } | { name: "archivedChats" } | { name: "requests" } | { name: "feed" } | { name: "people" } | { name: "groups" }
  | { name: "messages" } | { name: "thread"; uid: string }
  | { name: "person"; handle: string } | { name: "group"; id: string } | { name: "post"; uid: string; id: string };

function parse(hash: string): Route {
  const post = parsePostHash(hash);
  if (post) return { name: "post", uid: post.uid, id: post.id };
  if (hash.startsWith("#/u/")) return { name: "person", handle: decodeURIComponent(hash.slice(4)) }; // a username, or a uid from an older link
  if (hash.startsWith("#/m/")) return { name: "thread", uid: decodeURIComponent(hash.slice(4)) };
  if (hash.startsWith("#/g/")) return { name: "group", id: decodeURIComponent(hash.slice(4)) };
  if (hash === "#/me" || hash === "#/logbook") return { name: "me" };
  if (hash === "#/archived") return { name: "archived" };
  if (hash === "#/archived-chats") return { name: "archivedChats" };
  if (hash === "#/message-requests") return { name: "requests" };
  if (hash === "#/groups") return { name: "groups" };
  if (hash === "#/people") return { name: "people" };
  if (hash === "#/messages") return { name: "messages" };
  // The Feed is home: it is what an empty address, "#/" or "#/feed" opens.
  return { name: "feed" };
}

/**
 * Tells the CSS which way the page is being scrolled (html[data-scroll] = top | down | up), so the side panel can
 * make room while someone reads downwards and open again when they scroll back up or reach the top.
 */
function useScrollDirection() {
  useEffect(() => {
    const root = document.documentElement;
    let last = window.scrollY;
    let queued = false;
    const set = (v: string) => { if (root.dataset.scroll !== v) root.dataset.scroll = v; };
    const update = () => {
      queued = false;
      const y = window.scrollY;
      if (y < 24) { set("top"); last = y; }
      else if (y - last > 8) { set("down"); last = y; }
      else if (last - y > 8) { set("up"); last = y; }
    };
    const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
    set("top");
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); delete root.dataset.scroll; };
  }, []);
}

/** Position of a page's tab in the tab bar (Feed, Groups, Friends, Logbook), -1 for anything else. */
const tabOrder = (hash: string): number =>
  hash.startsWith("#/feed") ? 0 : hash.startsWith("#/groups") || hash.startsWith("#/g/") ? 1 : hash.startsWith("#/people") || hash.startsWith("#/u/") ? 2 : hash.startsWith("#/me") ? 3 : -1;

export default function Shell({ user }: { user: User }) {
  const uid = user.uid;
  useScrollDirection();
  const social = useSocial(uid);
  // Keeps the friends list other people can open in step with your real friendships (best effort).
  const friendKey = [...social.friends].sort().join(",");
  useEffect(() => {
    if (social.ready) syncFriendList(uid, social.friends).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, social.ready, friendKey]);
  // Uploads this device's activity log to your account once per visit, so it shows on your other devices too (best effort).
  useEffect(() => { syncActivity(uid).catch(() => {}); }, [uid]);
  // Looks for this person's encryption keys on this device (and on the server) so messages can be read and sent.
  useEffect(() => startE2ee(uid), [uid]);
  const chats = useConversations(uid, social.friends);
  const groups = useMyGroups(uid);
  const reposts = useMyReposts(uid);
  const allInvites = useGroupInvites(uid);
  // Puts your entries in line with your groups' privacy (an admin may have switched a group since you were last here). Best effort.
  useEffect(() => {
    if (groups.ready && !groups.error) syncEntryPrivacy(uid).catch(() => {});
  }, [uid, groups.ready, groups.error]);
  const groupIdList = useMemo(() => [...groups.ids].sort(), [groups.ids]);
  const { alerts: groupAlerts, markSeen: markGroupSeen } = useGroupAlerts(uid, groupIdList);
  const invites = useMemo(() => allInvites.filter((i) => !groups.ids.has(i.groupId)), [allInvites, groups.ids]);
  const [me, setMe] = useState<Profile | null | undefined>(undefined);
  useActivePresence(uid, !!me && !me.deactivated && me.activeStatus !== false);
  const [profileError, setProfileError] = useState("");
  const [waiting, setWaiting] = useState(false); // the server cannot be reached and nothing is cached yet
  const [route, setRoute] = useState<Route>(() => parse(location.hash));
  // Pages visited inside the app, so Back never leaves it: only offered when there is somewhere in the app to go.
  const trail = useRef<string[]>([location.hash]);
  const lastHash = useRef(location.hash);
  const [entrySheet, setEntrySheet] = useState<{ entry: Entry | null; groupId?: string; date?: string } | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [notice, setNotice] = useState("");
  const [manualCopy, setManualCopy] = useState<string | null>(null);
  useScrollLock(manualCopy !== null);
  // The highlight under the current tab glides to the new one (the measuring itself happens in slide.ts, from the tab that has class "on").
  const tabsRef = useRef<HTMLElement>(null);
  useSlidingIndicator(tabsRef, `${route.name}|${"handle" in route ? route.handle : ""}|${me === undefined ? "loading" : me ? me.username : "none"}|${social.incoming.length}|${invites.length}`);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const noticeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(
    () => onSnapshot(
      doc(db, "profiles", uid),
      (snap) => {
        // A profile that is simply missing from this device's cache while there is no connection is not "no profile":
        // wait for the server instead of asking the person to create one.
        if (!snap.exists() && snap.metadata.fromCache) { setWaiting(true); return; }
        setWaiting(false);
        setMe(snap.exists() ? toProfile(uid, snap.data() as Partial<Profile>) : null);
        setProfileError("");
      },
      (err) => {
        if (err.code === "unavailable" || !navigator.onLine) setWaiting(true);
        else setProfileError("Could not load your profile. If you just updated the app, deploy the Firestore rules first (npm run deploy).");
      },
    ),
    [uid],
  );

  // Profile answered (or failed): there is something to show, so let the splash screen go.
  useEffect(() => {
    if (me !== undefined || profileError || waiting) hideSplash();
  }, [me, profileError, waiting]);

  useEffect(() => {
    // Moving between pages is a shared-axis slide (Material 3): the old page slips out toward one side and fades, the new one arrives from
    // the other. Between the main tabs the direction follows the tab bar (right = forward); going deeper (a person, a group, a post) is
    // forward and coming back out is back. A chat only fades, because a transform would move its fixed message box.
    let moving = 0;
    const onHash = () => {
      const t = trail.current;
      if (t.length > 1 && t[t.length - 2] === location.hash) t.pop(); // went back
      else if (t[t.length - 1] !== location.hash) t.push(location.hash);
      const show = () => { setRoute(parse(location.hash)); window.scrollTo(0, 0); };
      const main = document.querySelector<HTMLElement>("main.logbook");
      const prev = lastHash.current;
      lastHash.current = location.hash;
      const from = tabOrder(prev), to = tabOrder(location.hash);
      const deeper = (h: string) => /^#\/(u|g|post|archived|message-requests|m)\b|^#\/p\//.test(h) || parsePostHash(h) !== null;
      let dir: 1 | -1 | 0 = 0;
      if (from >= 0 && to >= 0 && from !== to) dir = to > from ? 1 : -1;
      else if (!deeper(prev) && deeper(location.hash)) dir = 1;
      else if (deeper(prev) && !deeper(location.hash)) dir = -1;
      const chat = prev.startsWith("#/m/") || location.hash.startsWith("#/m/") || prev.startsWith("#/messages") || location.hash.startsWith("#/messages");
      if (!main || prev === location.hash) { show(); return; }
      const mine = ++moving;
      slideOut(main, chat ? 0 : dir).then(() => {
        if (mine !== moving) return; // a newer move took over
        flushSync(show);
        slideIn(main, chat ? 0 : dir);
      });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const notify = useCallback((message: string) => {
    setNotice(message);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(""), 2200);
  }, []);
  const closeEntry = useCallback(() => setEntrySheet(null), []);
  const closeProfile = useCallback(() => setEditingProfile(false), []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  useLogReminder(uid, notify);
  // every place that saves hours counts them the same way: rounding on or off, inside the person's schedule
  const hoursGoal = useHoursGoal(uid);
  const { roundHours, countExtra } = usePreferences();
  const runningClock = useRunningClock(uid);
  useClockReminders(uid, notify, hoursGoal.availability, runningClock);
  useEffect(() => {
    const t = hoursGoal.availability.startTime ? { start: hoursGoal.availability.startTime, end: hoursGoal.availability.endTime } : undefined;
    setCountRule({ round: roundHours, countExtra, start: t?.start, end: t?.end });
  }, [roundHours, countExtra, hoursGoal.availability.startTime, hoursGoal.availability.endTime]);
  const [tourOpen, setTourOpen] = useState(() => tourDue(uid));
  const entrySaved = useCallback((message: string) => { setEntrySheet(null); notify(message); }, [notify]);

  const session = useMemo<Session>(() => ({
    ...social, user, uid, me, groups, invites, reposts, groupAlerts, markGroupSeen, chats, notify,
    manualCopy: setManualCopy,
    editProfile: () => setEditingProfile(true),
    openEntry: (entry, groupId, date) => setEntrySheet({ entry, groupId, date }),
  }), [social, groups, invites, reposts, groupAlerts, markGroupSeen, chats, user, uid, me, notify]);

  if (profileError) return <p className="center error">{profileError}</p>;
  if (me === undefined) return <div className="page"><main className="logbook">{waiting && <NetworkBanner />}<ProfileSkeleton /><FeedSkeleton /></main></div>;
  if (me?.deactivated) return <DeactivatedGate uid={uid} name={me.displayName} />;

  const isMe = route.name === "person" && (route.handle === uid || route.handle.toLowerCase() === me?.username);
  const active = isMe ? { name: "me" } as Route : route;
  const incomingCount = social.incoming.length;
  const subPage = active.name === "person" || active.name === "group" || active.name === "post" || active.name === "archived" || active.name === "archivedChats" || active.name === "requests";
  const backTo = active.name === "group" ? "#/groups" : active.name === "person" ? "#/people" : active.name === "archived" ? "#/me" : active.name === "archivedChats" || active.name === "requests" || active.name === "thread" ? "#/messages" : "#/feed";
  // New entry only belongs on the pages you write to or browse entries on: Feed, Groups (and a group) and your Logbook.
  const showNew = !!me && (active.name === "feed" || active.name === "groups" || active.name === "group" || active.name === "me");
  const newEntry = () => setEntrySheet({ entry: null, groupId: active.name === "group" ? active.id : undefined });
  const goBack = () => { if (trail.current.length > 1) history.back(); else location.hash = backTo; };
  const tab = (href: string, on: boolean, icon: React.ReactNode, label: string, badge = 0) => (
    <a href={href} className={`tab${on ? " on" : ""}`} aria-current={on ? "page" : undefined} title={label}>
      {icon}<span>{label}</span>{badge > 0 && <i className="badge" aria-label={`${badge} new`}>{badge}</i>}
    </a>
  );

  return (
    <SessionProvider value={session}>
      <header className={`topbar${active.name === "thread" ? " in-chat" : ""}`}>
        <div className="topbar-in">
          <a className="brand" href="#/feed"><BrandName /></a>
          <div className="top-actions">
            <MessagesButton on={active.name === "messages" || active.name === "thread" || active.name === "archivedChats" || active.name === "requests"} />
            <NotificationBell />
            <button type="button" className="icon-btn" onClick={() => setSettingsOpen(true)}
              aria-label="Settings" aria-haspopup="dialog">
              <SettingsIcon />
            </button>
            <AccountMenu />
          </div>
        </div>
        <nav className="tabs" aria-label="Sections" ref={tabsRef}>
          <span className="ind" aria-hidden="true" />
          {tab("#/feed", active.name === "feed", <FeedIcon />, "Feed")}
          {tab("#/groups", active.name === "groups" || active.name === "group", <GroupsIcon />, "Groups", invites.length)}
          {me && (
            <button type="button" className={`tab tab-new${showNew ? "" : " off"}`} onClick={newEntry} aria-label="New entry" title="New entry">
              <i><PlusIcon /></i><span>New</span>
            </button>
          )}
          {tab("#/people", active.name === "people" || active.name === "person", <UsersIcon />, "Friends", incomingCount)}
          {tab("#/me", active.name === "me" || active.name === "archived", <BookIcon />, "Logbook")}
        </nav>
      </header>

      <div className="page">
      <main className={`logbook${active.name === "thread" ? " chat-page" : active.name === "messages" ? " inbox-page" : ""}`}>
        {subPage && (
          <div className="backbar">
            <button type="button" className="back-btn" onClick={goBack} aria-label="Go back">
              <ArrowLeftIcon /><span>Back</span>
            </button>
          </div>
        )}
        {me && active.name === "me" && <MyLogbook />}
        {active.name === "feed" && <FeedPage />}
        {me && active.name === "archived" && <ArchivedPage />}
        {active.name === "archivedChats" && <ArchivedChatsPage />}
        {active.name === "requests" && <MessageRequestsPage />}
        {active.name === "groups" && <GroupsPage />}
        {active.name === "group" && <GroupPage key={active.id} gid={active.id} />}
        {active.name === "people" && <PeoplePage />}
        {active.name === "messages" && <MessagesPage />}
        {active.name === "thread" && <ThreadPage key={active.uid} uid={active.uid} />}
        {active.name === "person" && <PersonRoute key={active.handle} handle={active.handle} />}
        {active.name === "post" && <PostPage key={`${active.uid}/${active.id}`} uid={active.uid} id={active.id} />}
      </main>
      {me && <SideColumn showNew={showNew} onNewEntry={newEntry} groupId={active.name === "group" ? active.id : undefined} />}
      </div>

      {entrySheet && (
        <EntrySheet key={entrySheet.entry?.id ?? "new"} uid={uid} entry={entrySheet.entry}
          defaultGroupId={entrySheet.groupId} defaultDate={entrySheet.date} onClose={closeEntry} onSaved={entrySaved} />
      )}
      {tourOpen && me && me.username && !editingProfile && <Tour uid={uid} onClose={() => setTourOpen(false)} />}
      {(me === null || editingProfile || !me.username) && (
        <ProfileSheet profile={me} suggestedName={user.displayName ?? ""} onClose={closeProfile} />
      )}

      {settingsOpen && <SettingsSheet onClose={closeSettings} />}

      {manualCopy !== null && (
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && setManualCopy(null)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Copy text">
            <div className="sheet-head">
              <h2>Copy this text</h2>
              <button type="button" className="icon-btn close" aria-label="Close" onClick={() => setManualCopy(null)}><CloseIcon /></button>
            </div>
            <div className="sheet-body">
              <p className="hint">Your browser blocked automatic copying. Select the text and copy it.</p>
              <textarea readOnly rows={10} value={manualCopy} autoFocus onFocus={(e) => e.target.select()} />
            </div>
          </div>
        </div>
      )}

      {notice && <div className="toast" role="status">{notice}</div>}
    </SessionProvider>
  );
}
