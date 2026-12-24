import { useEffect, useState, type FormEvent } from 'react';
import { ScreenHeader } from '../components/ScreenHeader';
import { ChallengeSheet } from '../components/ChallengeSheet';
import { ChallengeCard } from '../components/ChallengeCard';
import { isLiveChallenge, myChallenges, type Challenge } from '../lib/challenges';
import { useAppState } from '../state/AppState';
import { openDm, resolveDisplayNames, searchProfilesByName } from '../lib/channels';
import { listMyRecords, type RecordRow } from '../lib/records';
import { useChatDockRequest } from '../state/ChatDockContext';
import { FriendCard } from '../components/FriendCard';
import { SearchField, SearchSubmit } from '../components/SearchField';
import { MiniTeam, TrainerAvatar, TrainerChips, useProfiles } from '../components/TrainerBits';
import { confirmDialog } from '../components/ConfirmDialog';
import { opponentFriendCode } from '../lib/matchmaking';
import { useSession } from '../state/SessionContext';
import {
  blockUser,
  listBlocks,
  listFriends,
  removeFriendship,
  requestFriendship,
  respondToFriendship,
  unblockUser,
  type Friend,
} from '../lib/social';

/** Honest fallback for a friend/block row whose profile cannot be resolved
 * (a deleted account, say) — never the raw uuid `listFriends`/`listBlocks`
 * actually return. */
const UNKNOWN_TRAINER = 'Unknown trainer';

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

interface ProfileHit {
  id: string;
  displayName: string;
}

/**
 * The Friends screen: everything `lib/social.ts` (Task 4) exposes about the
 * friendship graph, on one page — who is waiting on you, who you are waiting
 * on, who you are already friends with, and who you have shut out.
 *
 * Four sections read from exactly two calls, `listFriends()` and
 * `listBlocks()`, and partitioned here rather than by the server: a
 * `friendships` row is one of `pending`/`theyAsked`, `pending`/`!theyAsked`
 * or `accepted`, and those three plus the separate blocks list are the whole
 * of the four sections below. `theyAsked` is what keeps an outgoing request
 * from ever growing an Accept button — offering Accept on a request YOU sent
 * is the exact bug that field exists to prevent (see its doc comment on
 * `Friend` in `lib/social.ts`).
 *
 * Every mutation (`respondToFriendship`, `removeFriendship`, `blockUser`,
 * `unblockUser`, `requestFriendship`) re-runs `load()` on success rather than
 * patching local state by hand — the same shape `MatchmakingScreen` uses for
 * its own queue/offer actions, and for the same reason: the server is the
 * one place that knows, for instance, that accepting a request also removes
 * it from someone else's "requests you sent" list.
 *
 * Gated on `useSession().user`, the same house pattern `MatchmakingScreen`
 * uses: without it, a signed-out visitor would see all four sections
 * truthfully reporting empty ("No friends yet.", "You have not blocked
 * anyone.") and a search box that always answers "No trainers found." —
 * `friendships` and `profiles` are both `to authenticated`, so every read
 * would just come back empty rather than fail, which reads as a confident
 * falsehood rather than as "you are not signed in."
 *
 * Every row's mutation button (`Remove`, `Block`, `Withdraw`, `Unblock`)
 * carries a name in its visible text, the same way `Accept` and `Decline`
 * already do — a list with more than one row must not leave several buttons
 * sharing one accessible name. That name is a resolved display name, not the
 * raw `otherId`/`id` uuid `listFriends`/`listBlocks` actually return: `names`
 * below is built by one call to `resolveDisplayNames()` (`lib/channels.ts`,
 * shared with `ChatDock`'s own name resolution for the same reason) covering
 * every id this screen has anywhere on it — incoming, outgoing, accepted and
 * blocked alike — rather than one profile lookup per row. `UNKNOWN_TRAINER`
 * is what a row falls back to when that lookup comes up empty; it is never
 * the uuid itself, the defect this resolution exists to close.
 */
/** New challenges are found by this poll; each card then follows its own row in real time. */
const CHALLENGE_POLL_MS = 15_000;

export function FriendsScreen() {
  const { user } = useSession();
  const { patch } = useAppState();
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [blocked, setBlocked] = useState<string[] | null>(null);
  // Friend codes for accepted friends only — `opponentFriendCode` reads
  // `friend_codes`, which policy only opens to an ACCEPTED friend (the Task 3
  // policy the brief refers to), so asking for anyone else's would just be a
  // read RLS was always going to refuse.
  const [codes, setCodes] = useState<Record<string, string | null>>({});
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [challengeTarget, setChallengeTarget] = useState<{ id: string; name: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [records, setRecords] = useState<RecordRow[] | null>(null);
  const { requestChannel } = useChatDockRequest();

  const [term, setTerm] = useState('');
  const [results, setResults] = useState<ProfileHit[] | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  async function load() {
    setLoadError(null);
    try {
      // A failing challenges read must not blank the friends list; the poll below retries it.
      // Records only feed the cards' head-to-head; a failed read leaves that strip out rather than the screen.
      void listMyRecords().then(setRecords, () => setRecords(null));
      const [f, b, c] = await Promise.all([listFriends(), listBlocks(), myChallenges().catch(() => [] as Challenge[])]);
      const now = new Date();
      setFriends(f);
      setBlocked(b);
      setChallenges(c.filter((x) => isLiveChallenge(x, now)));
      // One batched lookup for every id anywhere on this screen — incoming,
      // outgoing, accepted and blocked alike — rather than one per row. See
      // this file's own doc comment on why a uuid must never reach a row's
      // visible text or its accessible name.
      setNames(await resolveDisplayNames([...f.map((x) => x.otherId), ...b, ...c.flatMap((x) => [x.proposerId, x.targetId])]));
      const acceptedIds = f.filter((x) => x.status === 'accepted').map((x) => x.otherId);
      const pairs = await Promise.all(
        acceptedIds.map(async (id): Promise<[string, string | null]> => {
          try {
            return [id, await opponentFriendCode(id)];
          } catch {
            // A code that cannot be read is not a load failure for the whole
            // screen — it is just a friend with no code shown, the same as
            // one who never saved one.
            return [id, null];
          }
        }),
      );
      setCodes(Object.fromEntries(pairs));
    } catch (e) {
      setLoadError(messageOf(e));
    }
  }

  useEffect(() => {
    if (!user) return;
    void load();
    let live = true;
    const id = setInterval(() => {
      void myChallenges().then((c) => {
        const now = new Date();
        if (!live) return;
        const next = c.filter((x) => isLiveChallenge(x, now));
        // A challenge from someone not yet named (a stranger met in a match) needs the full reload's name lookup.
        setChallenges((cur) => {
          if (next.some((x) => !cur.some((y) => y.id === x.id))) void load();
          return next;
        });
      }).catch(() => {});
    }, CHALLENGE_POLL_MS);
    return () => { live = false; clearInterval(id); };
  }, [user]);

  /** A resolved display name for `id`, or `UNKNOWN_TRAINER` — never `id`
   * itself. */
  function nameFor(id: string): string {
    return names.get(id) ?? UNKNOWN_TRAINER;
  }

  const incoming = (friends ?? []).filter((f) => f.status === 'pending' && f.theyAsked);
  const outgoing = (friends ?? []).filter((f) => f.status === 'pending' && !f.theyAsked);
  const accepted = (friends ?? []).filter((f) => f.status === 'accepted');
  const profiles = useProfiles((friends ?? []).map((f) => f.otherId));

  async function message(id: string) {
    setActionError(null);
    try {
      requestChannel(await openDm(id));
    } catch (e) {
      setActionError(messageOf(e));
    }
  }

  /** A friend's name as the way into their profile. */
  function profileLink(id: string) {
    return (
      <button type="button" className="btn btn-ghost px-1 font-semibold [overflow-wrap:anywhere]" aria-label={`View ${nameFor(id)}'s profile`}
        onClick={() => patch({ screen: 'player', activePlayerId: id })}>
        {nameFor(id)}
      </button>
    );
  }

  /** Runs one mutation against `f.otherId`/`id`, then reloads on success. */
  async function act(id: string, fn: () => Promise<unknown>) {
    setBusyId(id);
    setActionError(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setActionError(messageOf(e));
    } finally {
      setBusyId(null);
    }
  }

  async function runSearch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = term.trim();
    if (!q) return;
    setSearchBusy(true);
    setSearchError(null);
    try {
      setResults(await searchProfilesByName(q));
    } catch (e) {
      setSearchError(messageOf(e));
    } finally {
      setSearchBusy(false);
    }
  }

  async function send(id: string) {
    setBusyId(id);
    setSearchError(null);
    try {
      await requestFriendship(id);
      await load();
    } catch (e) {
      // Never mapped to anything friendlier: `request_friendship` raises one
      // sentence for blocked-either-direction, no-such-profile and yourself
      // alike, on purpose — see `lib/social.ts`'s own doc comment on
      // `requestFriendship`. Rendering anything but `e.message` verbatim
      // would turn that deliberate ambiguity back into a block detector.
      setSearchError(messageOf(e));
    } finally {
      setBusyId(null);
    }
  }

  if (!user) {
    return (
      <div className="friends-screen">
        <ScreenHeader
          title="Friends"
          blurb="Send and accept friend requests, see friend codes, and block people."
        />
        <div className="panel text-muted">
          Sign in to send and accept friend requests, see friend codes, and block people.
        </div>
      </div>
    );
  }

  return (
    <div className="friends-screen">
      <ScreenHeader
        title="Friends"
        blurb="Send and accept friend requests, see friend codes, and block people."
      />

      {loadError && (
        <p className="friend-notice" role="alert">
          {loadError}
        </p>
      )}

      <section className="panel" aria-label="Challenges">
        <div className="hud-label">Challenges</div>
        {challenges.length === 0 && <p className="text-muted">No live challenges. Challenge a friend from the list below.</p>}
        <ul className="match-list">
          {challenges.map((c) => {
            const incoming = c.targetId === user.id;
            const other = incoming ? c.proposerId : c.targetId;
            return (
              <li key={c.id} className="flex flex-col gap-1" data-kind={incoming ? 'incoming' : 'outgoing'}>
                <p className="[overflow-wrap:anywhere]">{incoming ? 'From ' : 'To '}{profileLink(other)}</p>
                <ChallengeCard offerId={c.id} />
              </li>
            );
          })}
        </ul>
      </section>

      <form className="panel" onSubmit={(e) => void runSearch(e)}>
        <div className="hud-label">Find a trainer</div>
        <div className="friend-search-row">
          <SearchField
            id="friend-search"
            type="text"
            placeholder="Search by display name"
            aria-label="Search by display name"
            value={term}
            onValueChange={setTerm}
            action={
              <SearchSubmit busy={searchBusy} disabled={searchBusy || !term.trim()}>
                {searchBusy ? 'Searching…' : 'Search'}
              </SearchSubmit>
            }
          />
        </div>
        {searchError && (
          <p className="friend-notice" role="alert">
            {searchError}
          </p>
        )}
        {results && (
          <ul className="match-list">
            {results.length === 0 && <li className="text-muted">No trainers found.</li>}
            {results.map((r) => (
              <li key={r.id} className="friend-row [overflow-wrap:anywhere]">
                <span>{r.displayName}</span>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busyId === r.id}
                  onClick={() => void send(r.id)}
                >
                  Send friend request
                </button>
              </li>
            ))}
          </ul>
        )}
      </form>

      <section className="panel">
        <div className="hud-label">Requests waiting on you</div>
        {incoming.length === 0 && <p className="text-muted">Nobody is waiting on you right now.</p>}
        <ul className="match-list">
          {incoming.map((f) => (
            <li key={f.otherId} className="friend-row friend-request [overflow-wrap:anywhere]" data-kind="incoming">
              <TrainerAvatar profile={profiles.get(f.otherId)} name={nameFor(f.otherId)} />
              <span className="friend-request-id">
                <strong>{nameFor(f.otherId)}</strong>
                <TrainerChips profile={profiles.get(f.otherId)} />
              </span>
              <MiniTeam refs={profiles.get(f.otherId)?.favoritePokemon ?? []} size={32} label={`${nameFor(f.otherId)}'s favorites`} />
              <button
                type="button"
                className="btn btn-primary"
                disabled={busyId === f.otherId}
                onClick={() => void act(f.otherId, () => respondToFriendship(f.otherId, true))}
              >
                Accept {nameFor(f.otherId)}
              </button>
              <button
                type="button"
                className="btn"
                disabled={busyId === f.otherId}
                onClick={() => void act(f.otherId, () => respondToFriendship(f.otherId, false))}
              >
                Decline {nameFor(f.otherId)}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <div className="hud-label">Requests you sent</div>
        {outgoing.length === 0 && <p className="text-muted">You have not sent any requests.</p>}
        <ul className="match-list">
          {outgoing.map((f) => (
            <li key={f.otherId} className="friend-row [overflow-wrap:anywhere]" data-kind="outgoing">
              <span>{nameFor(f.otherId)}</span>
              <span className="text-faint">Waiting on them</span>
              <button
                type="button"
                className="btn"
                disabled={busyId === f.otherId}
                onClick={() => void act(f.otherId, () => removeFriendship(f.otherId))}
              >
                Withdraw {nameFor(f.otherId)}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <div className="hud-label">Friends</div>
        {accepted.length === 0 && <p className="text-muted">No friends yet.</p>}
        <div className="friend-grid">
          {accepted.map((f) => (
            <FriendCard
              key={f.otherId}
              id={f.otherId}
              name={nameFor(f.otherId)}
              profile={profiles.get(f.otherId)}
              code={codes[f.otherId]}
              since={f.createdAt}
              records={records}
              busy={busyId === f.otherId}
              onOpenProfile={() => patch({ screen: 'player', activePlayerId: f.otherId })}
              onMessage={() => void message(f.otherId)}
              onChallenge={() => setChallengeTarget({ id: f.otherId, name: nameFor(f.otherId) })}
              onRemove={() => void act(f.otherId, () => removeFriendship(f.otherId))}
              onBlock={async () => {
                const name = nameFor(f.otherId);
                if (!(await confirmDialog({ title: 'Block player', body: `Block ${name}? They will no longer be able to message you.`, confirmLabel: 'Block' }))) return;
                void act(f.otherId, () => blockUser(f.otherId));
              }}
            />
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="hud-label">Blocked</div>
        {(blocked ?? []).length === 0 && <p className="text-muted">You have not blocked anyone.</p>}
        <ul className="match-list">
          {(blocked ?? []).map((id) => (
            <li key={id} className="friend-row [overflow-wrap:anywhere]" data-kind="blocked">
              <span>{nameFor(id)}</span>
              <button
                type="button"
                className="btn"
                disabled={busyId === id}
                onClick={() => void act(id, () => unblockUser(id))}
              >
                Unblock {nameFor(id)}
              </button>
            </li>
          ))}
        </ul>
      </section>

      {actionError && (
        <p className="friend-notice" role="alert">
          {actionError}
        </p>
      )}

      {challengeTarget && <ChallengeSheet target={challengeTarget} onClose={() => { setChallengeTarget(null); void load(); }} />}
    </div>
  );
}
