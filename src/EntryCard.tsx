import { useEffect, useRef, useState } from "react";
import { deleteEntry, loadPhotos, setEntryArchived, setEntryGroups, setEntryVisibility, type Entry, type Photo } from "./entries";
import { copyText, entryText, entryWhen, longDay } from "./report";
import { useProfile, useSession } from "./session";
import { personHash } from "./profiles";
import { VISIBILITY, type Visibility } from "./types";
import { chosenVisibility } from "./entryPrivacy";
import Avatar from "./Avatar";
import ClampedText from "./ClampedText";
import { Linkified } from "./links";
import InteractionsSheet from "./InteractionsSheet";
import { ArchiveIcon, CheckIcon, CommentIcon, CopyIcon, DownloadIcon, EditIcon, GlobeIcon, GroupsIcon, LockIcon, MoreIcon, RepostIcon, ShareIcon, TrashIcon, UnarchiveIcon, UsersIcon } from "./icons";
import ShareSheet from "./ShareSheet";
import { removeRepost, repostId } from "./reposts";
import { removePostFromGroup, useGroup } from "./groups";
import Comments from "./Comments";
import { useCommentCount } from "./commentStore";
import ReactionBar from "./ReactionBar";
import VideoPlayer from "./VideoPlayer";
import PhotoViewer from "./PhotoViewer";
import SkillChips from "./SkillChips";
import { downloadPhotos } from "./download";
import LockedPost from "./LockedPost";

type Props = {
  entry: Entry;
  onEdit?: (entry: Entry) => void;
  /** Shown inside this group's feed. Admins and moderators can take posts out of it. */
  inGroup?: { id: string; canModerate: boolean };
  /** The entry opened on its own page: comments start open, the description is shown in full, and nothing links to itself. */
  single?: boolean;
};

function GroupLink({ id }: { id: string }) {
  const g = useGroup(id);
  if (!g) return null;
  return <li><a href={`#/g/${encodeURIComponent(id)}`}><GroupsIcon />{g.name}</a></li>;
}

const VIS_ICON = { private: <LockIcon />, friends: <UsersIcon />, public: <GlobeIcon /> };

/** A post in a private group the viewer is not in shows as a placeholder; everything else is the full card. */
export default function EntryCard(props: Props) {
  return props.entry.lockedGroupId !== undefined ? <LockedPost entry={props.entry} /> : <FullEntryCard {...props} />;
}

function FullEntryCard({ entry, onEdit, inGroup, single = false }: Props) {
  const s = useSession();
  const ownerUid = entry.ownerUid ?? s.uid;
  const mine = ownerUid === s.uid;
  const owner = useProfile(ownerUid);
  const [photos, setPhotos] = useState<Photo[]>([]);
  // Index of the photo open in the viewer, null when it is closed.
  const [viewing, setViewing] = useState<number | null>(null);
  const [armed, setArmed] = useState(false);
  const [armedRemove, setArmedRemove] = useState(false);
  const [commenting, setCommenting] = useState(single);
  const commentCount = useCommentCount(ownerUid, entry.id);
  const [menu, setMenu] = useState(false);
  const [visOpen, setVisOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [interactions, setInteractions] = useState(false);
  const reposter = useProfile(entry.repostedBy);
  const menuRef = useRef<HTMLDivElement>(null);
  const groupIds = (entry.groupIds ?? []).filter((id) => s.groups.ids.has(id));
  const vis = VISIBILITY.find((v) => v.id === (entry.visibility ?? "private"))!;
  // An entry in a private group is stored as "private"; say what is really going on.
  const hasPrivateGroup = (entry.groupIds ?? []).some((id) => s.groups.list.some((g) => g.id === id && g.privacy === "private"));
  const inPrivateGroup = entry.alsoOnProfile !== true && (entry.groupIds ?? []).some((id) => s.groups.list.some((g) => g.id === id && g.privacy === "private"));

  // createdAt/updatedAt change once the server confirms a write, which refreshes photos
  // that were still being committed when the first local snapshot arrived.
  const stamp = `${entry.createdAt?.seconds ?? 0}-${entry.updatedAt?.seconds ?? 0}`;
  useEffect(() => {
    let live = true;
    if (entry.photoCount > 0) {
      loadPhotos(ownerUid, entry.id).then((p) => live && setPhotos(p), () => {});
    } else {
      setPhotos([]);
    }
    return () => { live = false; };
  }, [ownerUid, entry.id, entry.photoCount, stamp]);

  useEffect(() => {
    if (!armed && !armedRemove) return;
    const t = setTimeout(() => { setArmed(false); setArmedRemove(false); }, 3500);
    return () => clearTimeout(t);
  }, [armed, armedRemove]);

  useEffect(() => {
    if (!menu) return;
    const close = () => { setMenu(false); setVisOpen(false); setArmed(false); setArmedRemove(false); };
    const onDown = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [menu]);

  async function copy() {
    setMenu(false);
    const text = entryText(entry);
    if (await copyText(text)) s.notify("Entry copied");
    else s.manualCopy(text);
  }

  async function downloadAll() {
    setMenu(false);
    if (await downloadPhotos(photos, entry.title)) s.notify(photos.length > 1 ? "Photos saved" : "Photo saved");
    else s.notify("Could not download the photos");
  }

  /**
   * "Who can see this" for your own logbook. An entry shared to a private group is group-only by default; choosing Friends or Public
   * here keeps it on your profile for that audience as well, and "Group members only" puts it back.
   */
  function changeVisibility(v: Visibility | "group") {
    setMenu(false);
    setVisOpen(false);
    const done = () => s.notify(v === "group" ? "Only the group's members can see this entry" : `Now visible to: ${VISIBILITY.find((x) => x.id === v)!.label.toLowerCase()}`);
    const failed = () => s.notify("Could not change who can see this");
    if (hasPrivateGroup) {
      if (v === "group" || v === "private") { if (entry.alsoOnProfile === true) void setEntryGroups(ownerUid, entry, entry.groupIds ?? [], false).then(done, failed); return; }
      if (entry.alsoOnProfile === true && v === chosenVisibility(entry)) return;
      void setEntryGroups(ownerUid, entry, entry.groupIds ?? [], true, v).then(done, failed);
      return;
    }
    if (v === "group" || v === chosenVisibility(entry)) return;
    void setEntryVisibility(ownerUid, entry, v).then(done, failed);
  }

  function toggleArchive() {
    setMenu(false);
    const archive = entry.archived !== true;
    setEntryArchived(ownerUid, entry, archive).then(
      () => s.notify(archive ? "Entry archived. Find it under Archived entries in your account menu." : "Entry restored to your logbook"),
      () => s.notify(archive ? "Could not archive the entry" : "Could not restore the entry"),
    );
  }

  const isPublic = (entry.visibility ?? "private") === "public";
  const myRepost = s.reposts.get(repostId(ownerUid, entry.id));
  const iReposted = entry.repostedBy === s.uid;
  const reposterName = entry.repostedBy === s.uid ? "You" : reposter?.displayName || "Someone";

  const expecting = entry.photoCount > 0 && photos.length === 0;
  const name = owner?.displayName || (owner === undefined ? "…" : "VibeBook member");

  return (
    <article className="post">
      {entry.repostedBy && (
        <p className="repost-note"><RepostIcon />
          {entry.repostedBy === s.uid ? <b>{reposterName}</b> : <a href={personHash(entry.repostedBy, reposter)}><b>{reposterName}</b></a>} reposted
        </p>
      )}
      <header className="post-head">
        {mine ? <Avatar profile={owner} /> : (
          <a href={personHash(ownerUid, owner)} aria-label={`${name}'s profile`}><Avatar profile={owner} /></a>
        )}
        <div className="post-who">
          {mine ? <b>{name}</b> : <a className="post-name" href={personHash(ownerUid, owner)}>{name}</a>}
          <time>{longDay(entry.date)} · {entryWhen(entry)}</time>
          {entry.createdAt?.toDate && <small className="posted-at" title="When the entry was really posted. It cannot be changed."><span>Posted</span> {entry.createdAt.toDate().toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })} · {entry.createdAt.toDate().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</small>}
          {mine && entry.archived && <span className="archived-tag" title="Only you can see this entry"><ArchiveIcon />Archived</span>}
          {groupIds.length > 0 && <ul className="group-links" aria-label="Shared to groups">{groupIds.map((id) => <GroupLink key={id} id={id} />)}</ul>}
        </div>
        {mine && (inPrivateGroup
          ? <span className="vis vis-group" title="Shared to a private group: only its members can see this entry."><LockIcon /><span className="lbl">Private group</span></span>
          : <span className={`vis vis-${vis.id}`} title={vis.hint} aria-label={vis.label}>{VIS_ICON[vis.id]}<span className="lbl">{vis.label}</span></span>)}
        <div className="post-menu" ref={menuRef}>
          <button type="button" className="icon-btn menu-btn" aria-label="More actions" aria-haspopup="menu"
            aria-expanded={menu} onClick={() => setMenu(!menu)}><MoreIcon /></button>
          {menu && (
            <div className="menu" role="menu">
              {!single && (
                <a role="menuitem" className="menu-link" href={`#/p/${encodeURIComponent(ownerUid)}/${encodeURIComponent(entry.id)}`} onClick={() => setMenu(false)}><CommentIcon />Open post</a>
              )}
              <button type="button" role="menuitem" onClick={copy}><CopyIcon />Copy</button>
              {photos.length > 0 && (
                <button type="button" role="menuitem" onClick={downloadAll}><DownloadIcon />{photos.length > 1 ? `Download ${photos.length} photos` : "Download photo"}</button>
              )}
              {myRepost && (
                <button type="button" role="menuitem" onClick={() => {
                  setMenu(false);
                  removeRepost(s.uid, myRepost).then(() => s.notify("Repost removed"), () => s.notify("Could not remove repost"));
                }}><RepostIcon />Undo repost</button>
              )}
              {inGroup?.canModerate && (entry.repostedBy ?? ownerUid) !== s.uid && (
                <button type="button" role="menuitem" className={`danger${armedRemove ? " armed" : ""}`}
                  onClick={() => {
                    if (!armedRemove) return setArmedRemove(true);
                    setMenu(false); setArmedRemove(false);
                    removePostFromGroup(inGroup.id, ownerUid, entry.id, entry.repostedBy)
                      .then(() => s.notify("Removed from the group"), () => s.notify("Could not remove the post"));
                  }}>
                  <TrashIcon />{armedRemove ? "Tap to confirm" : "Remove from group"}
                </button>
              )}
              {mine && (
                <button type="button" role="menuitem" onClick={toggleArchive}>
                  {entry.archived ? <><UnarchiveIcon />Unarchive</> : <><ArchiveIcon />Archive</>}
                </button>
              )}
              {mine && (
                <>
                  <button type="button" role="menuitem" aria-expanded={visOpen} onClick={() => setVisOpen(!visOpen)}>
                    {inPrivateGroup ? <LockIcon /> : VIS_ICON[vis.id]}Who can see this
                  </button>
                  {visOpen && hasPrivateGroup && (
                    <button type="button" role="menuitemradio" className="menu-sub" aria-checked={inPrivateGroup} onClick={() => changeVisibility("group")}>
                      {inPrivateGroup ? <CheckIcon /> : <span className="menu-gap" aria-hidden="true" />}Group members only
                    </button>
                  )}
                  {visOpen && VISIBILITY.filter((v) => !hasPrivateGroup || v.id !== "private").map((v) => {
                    const on = hasPrivateGroup ? !inPrivateGroup && chosenVisibility(entry) === v.id : chosenVisibility(entry) === v.id;
                    return (
                      <button key={v.id} type="button" role="menuitemradio" className="menu-sub" aria-checked={on} onClick={() => changeVisibility(v.id)}>
                        {on ? <CheckIcon /> : <span className="menu-gap" aria-hidden="true" />}{v.label}
                      </button>
                    );
                  })}
                </>
              )}
              {mine && !entry.repostedBy && (
                <button type="button" role="menuitem" onClick={() => { setMenu(false); setInteractions(true); }}><UsersIcon />View interactions</button>
              )}
              {mine && onEdit && (
                <>
                  <button type="button" role="menuitem" onClick={() => { setMenu(false); onEdit(entry); }}><EditIcon />Edit</button>
                  <button type="button" role="menuitem" className={`danger${armed ? " armed" : ""}`}
                    onClick={() => {
                      if (!armed) return setArmed(true);
                      setMenu(false);
                      deleteEntry(ownerUid, entry).then(() => s.notify("Entry deleted"), () => s.notify("Could not delete"));
                    }}>
                    <TrashIcon />{armed ? "Tap to confirm" : "Delete"}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </header>

      <div className="post-body">
        <h2 className="post-title">{single ? entry.title : <a href={`#/p/${encodeURIComponent(ownerUid)}/${encodeURIComponent(entry.id)}`}>{entry.title}</a>}</h2>
        {entry.description && (single ? <p className="post-desc"><Linkified text={entry.description} /></p> : <ClampedText className="post-desc" text={entry.description} />)}
        <SkillChips skills={entry.skills} />
      </div>

      {expecting && <div className="photo-grid placeholder" aria-hidden="true" />}
      {photos.length > 0 && (
        <div className={`photo-grid ${photos.length % 2 ? "odd" : "even"}`}>
          {photos.map((p, i) => (
            <button key={p.id} type="button" className="photo-btn" onClick={() => setViewing(i)}
              aria-label={`Open photo ${i + 1} of ${entry.title}`}>
              <img src={p.data} alt={`${entry.title} photo ${i + 1}`} loading="lazy" />
            </button>
          ))}
        </div>
      )}

      {entry.gif && <img className="post-gif" src={entry.gif} alt={`GIF on ${entry.title}`} loading="lazy" referrerPolicy="no-referrer" />}
      {entry.videoUrl && <VideoPlayer url={entry.videoUrl} title={entry.title} />}

      <div className="post-actions">
        <ReactionBar ownerUid={ownerUid} entryId={entry.id} title={entry.title} myUid={s.uid} onError={s.notify} />
        <button type="button" className={`act${commenting ? " on" : ""}`} aria-expanded={commenting}
          aria-label={commentCount ? `Comment, ${commentCount} so far` : "Comment"}
          onClick={() => setCommenting(!commenting)}><CommentIcon /><span className="label">Comment</span>{!!commentCount && <b className="count">{commentCount}</b>}</button>
        {(isPublic || mine) && (
          <button type="button" className={`act${myRepost ? " on" : ""}`} aria-label={myRepost ? "Share, you reposted this" : "Share"} title={myRepost ? "Share (you reposted this)" : "Share"}
            onClick={() => setSharing(true)}><ShareIcon /><span className="label">Share</span></button>
        )}
      </div>

      {interactions && <InteractionsSheet ownerUid={ownerUid} entryId={entry.id} onClose={() => setInteractions(false)} />}
      {sharing && <ShareSheet entry={entry} onClose={() => setSharing(false)} />}
      {commenting && <Comments ownerUid={ownerUid} entryId={entry.id} title={entry.title} />}

      {viewing !== null && photos.length > 0 && (
        <PhotoViewer ownerUid={ownerUid} entryId={entry.id} title={entry.title} photos={photos}
          index={viewing} onIndex={setViewing} onClose={() => setViewing(null)} myUid={s.uid} onError={s.notify} />
      )}
    </article>
  );
}
