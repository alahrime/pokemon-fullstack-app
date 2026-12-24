import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { moveTypeStyle } from '../lib/pokemonTypes';
import { LEAGUE_BY_ID, displayName, makeRef, movesFor, parseRef, speciesOf } from '../lib/data';
import { atMegaLevel, bestBuddyEligible, bestSpreadFor, boostShown, chargesOf, defaultSpreadFor, getEntry, isMega, selectedCharges } from '../lib/engine';
import { BestBuddyToggle } from './BestBuddyToggle';
import { SpeciesSearch } from './SpeciesSearch';
import { Sprite } from './Sprite';
import { CommitButton } from './CommitButton';
import { TypeBadge } from './TypeBadge';
import { IVAdjuster } from './IVAdjuster';
import type { IV, LeagueId } from '../lib/types';

/**
 * Add a Pokemon to a team, with its build.
 *
 * The slot's "+" opens this rather than dropping a species in at its rated set.
 * The search box beside the slots is still there and still the fast path — this
 * is for when the build matters, which on a team it usually does: §1d records
 * that the rated set is often not the played set, and a team of three is
 * exactly where that bites.
 *
 * Everything defaults to the rated set and the rank-1 spread, so committing
 * immediately gives the same result the search box would have. Nothing here has
 * to be touched for the fast path to stay fast.
 */

/**
 * How tall the results list may be inside this panel.
 *
 * Derived from the panel's guaranteed floor rather than picked, and it has to
 * move whenever that floor does. `.modal-panel` now stands at least
 * `min(500px, 88vh)`; on the shortest viewport that matters (720) that is 500,
 * less the 46px head, the 51px foot, the body's 16px of padding above the
 * search, the 40px search box itself, 16px of clearance under the list and
 * the dropdown's 29px status strip — which leaves 302 for a list in a
 * dropdown that spends 2 on its own border.
 *
 * Nearly six rows at the 52px the search uses. Fewer than the nine the taller panel
 * held, which is the trade: the dialog no longer covers most of the screen.
 * Raising this past the space the panel has puts the last rows back under the
 * footer, out of reach — the bug the floor exists to prevent.
 */
export const MODAL_LIST_H = 300;

/**
 * The list height while still choosing — before a species is picked, when the
 * panel widens to `.modal-panel.is-picking` so the results board shows 3 rows
 * of 8–9 instead of 4x2 (the same eight options the old one-column list did).
 * Three rows of the board (2x10 inset + 3x136 pitch - 8 gap = 420) against
 * that state's 620px floor, less the same 198px of chrome as above.
 */
export const MODAL_PICK_LIST_H = 420;

export interface AddPokemonChoice {
  ref: string;
  /** Empty means the league's rated set. */
  chargeIds: string[];
  fastIdx: number;
  iv: IV;
  /** Set only by callers that ask for it (`buddy`); absent means not Best Buddy. */
  bestBuddy?: boolean;
}

/** Shadows cannot learn Return, so it is offered only on a shadow-eligible Pokémon that is not a Shadow (a Mega is never shadow-eligible, so never offers it). */
export const RETURN_ID = 'RETURN';

export function AddPokemonModal({
  league,
  restrictTo,
  initial,
  buddy = false,
  commitLabel = 'Add to team',
  onCommit,
  onClose,
}: {
  league: LeagueId;
  restrictTo?: ReadonlySet<string>;
  /** Opens on this build instead of the rated one, for editing a member already placed. */
  initial?: AddPokemonChoice;
  /** Offer the Best Buddy toggle; only meaningful where the result is used for it. */
  buddy?: boolean;
  /** The add button's wording, for callers that are not adding to a team. */
  commitLabel?: string;
  onCommit: (choice: AddPokemonChoice) => void;
  onClose: () => void;
}) {
  const [ref, setRef] = useState<string>(initial?.ref ?? '');
  const [fastIdx, setFastIdx] = useState(initial?.fastIdx ?? 0);
  const [chargeIds, setChargeIds] = useState<string[]>(initial?.chargeIds ?? []);
  const [iv, setIv] = useState<IV>(initial?.iv ?? { a: 0, d: 15, s: 15 });
  const [bestBuddy, setBestBuddy] = useState(initial?.bestBuddy ?? false);
  // The reset below must not overwrite the build being edited. Cleared once the species changes, and compared
  // rather than flagged so StrictMode's second effect pass cannot consume it.
  const seedMoves = useRef(initial?.ref ? parseRef(initial.ref).id : null);
  const seedIv = useRef(initial?.ref ?? null);
  const isShadow = parseRef(ref).shadow;
  const baseId = parseRef(ref).id;
  const panel = useRef<HTMLDivElement>(null);

  const sp = ref ? speciesOf(ref) : null;
  const canShadow = !!sp?.shadowEligible;
  const rated = useMemo(() => (sp ? movesFor(sp, league, isShadow) : null), [sp, league, isShadow]);
  const best = useMemo(() => (ref && sp ? bestSpreadFor(ref, league, true) : null), [ref, sp, league]);
  // What the slot opens on: the same roll the cards and the rankings show, so
  // adding without touching anything matches what the rest of the app said this
  // Pokemon was. The Rank-1 button below still aims at rank 1, which is a
  // different spread wherever the two disagree.
  const opening = useMemo(
    () => (ref && sp ? defaultSpreadFor(ref, league, true) : null),
    [ref, sp, league],
  );

  // Picking a species resets the build: a fast-move index or charge id carried
  // over from the previous pick names a move the new species does not learn.
  // The same bug the nav search had (see App.tsx), in a place where it would be
  // even less visible.
  // Moves follow the species, IVs follow the ref: flipping Shadow keeps the moves picked but re-rolls the spread,
  // since a Shadow's best IVs are not its base form's.
  useEffect(() => {
    if (!sp || !rated) return;
    if (seedMoves.current === baseId) return;
    seedMoves.current = null;
    setFastIdx(Math.max(0, sp.fastMoves.findIndex((m) => m.id === rated.fast.id)));
    setChargeIds(rated.charges.map((c) => c.id));
  }, [baseId, sp, rated]);
  useEffect(() => {
    if (!opening) return;
    if (seedIv.current === ref) return;
    seedIv.current = null;
    setIv({ a: opening.a, d: opening.d, s: opening.s });
  }, [ref, opening]);

  /**
   * Escape closes; focus moves into the panel so the keyboard lands somewhere,
   * and goes back where it came from when the panel goes away.
   *
   * `preventScroll` is the whole point of both calls. The scrim is fixed and
   * the panel is centred in it, but a plain `.focus()` still scrolls the
   * document to bring the target into view: opening this from the slots on a
   * long team page jumped the page from the top to 2559px, and closing it left
   * you there. Focus should move; the page should not.
   */
  // Read through a ref so the effect below runs once. Callers pass `onClose` inline, a new function every render,
  // and with it in the deps every re-render of the parent (an async load finishing, say) re-ran the effect:
  // its cleanup and setup moved focus to the panel, out of the search box mid-selection, and the list collapsed.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', onKey);
    panel.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      // The "+" that opened this is gone once the slot is filled, so only
      // restore to something still on the page.
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  const entry = useMemo(() => (ref ? getEntry(ref, iv, league, bestBuddy).entry : null), [ref, iv, league, bestBuddy]);
  const allCharges = sp ? chargesOf(sp.chargeMove, sp.chargeMove2).concat(sp.chargeMoves) : [];
  const chargePool = useMemo(() => {
    const seen = new Set<string>();
    return allCharges.filter((c) => (isShadow && c.id === RETURN_ID) || seen.has(c.id) ? false : (seen.add(c.id), true));
  }, [allCharges, isShadow]);

  const toggleCharge = (id: string) =>
    setChargeIds((cur) =>
      cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= 2 ? [cur[1], id] : [...cur, id],
    );

  const commit = () => {
    if (!ref) return;
    onCommit({ ref, chargeIds, fastIdx, iv, ...(buddy && bestBuddy ? { bestBuddy: true } : {}) });
    onClose();
  };

  /*
   * Rendered into <body>, not where it is written.
   *
   * `position: fixed` is only fixed to the viewport while no ancestor holds a
   * transform, filter or perspective — any of those makes that ancestor the
   * containing block instead. The screen wrapper animates in on a transform,
   * so the scrim measured 1280x5639 and centred the panel 2709px down the
   * page: opening the dialog from the slots scrolled the whole page to it, and
   * closing it left you stranded there. That is the "focus jumps to the middle
   * of the page" report.
   *
   * A portal ends the whole class of bug rather than the one instance of it —
   * no ancestor of this component can contain it, whatever it is styled with
   * later.
   */
  return createPortal(
    <div className="modal-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        // Wide while choosing, so the results board has room to be a board;
        // back to the reading width once there is a build to edit.
        className={`modal-panel ${sp ? '' : 'is-picking'}`.trim()}
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={initial ? 'Edit a Pokémon' : 'Add a Pokémon'}
      >
        <div className="modal-head">
          <span className="hud-label">{initial ? 'Edit a Pokémon' : 'Add a Pokémon'}</span>
          <button className="btn btn-sm py-0.5 px-2" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <div className="modal-body">
          <SpeciesSearch
            id="modal-species"
            value={ref}
            onChange={setRef}
            placeholder="Search any Pokémon…"
            includeShadow
            restrictTo={restrictTo}
            className="modal-search"
            listHeight={sp ? MODAL_LIST_H : MODAL_PICK_LIST_H}
          />

          {!sp && (
            <p className="text-faint modal-hint">
              Pick a Pokémon to choose its moves and roll. Both default to what the league rates, so
              adding one without touching anything matches the quick picker beside the slots.
            </p>
          )}

          {sp && rated && entry && (
            <>
              {(canShadow || buddy) && (
                <div className="modal-section modal-forms">
                  {canShadow && (
                    <div>
                      <div className="hud-label">Form</div>
                      <div className="form-toggle" role="group" aria-label="Form">
                        <button type="button" className={`form-opt${isShadow ? '' : ' is-active'}`} aria-pressed={!isShadow}
                          onClick={() => setRef(makeRef(baseId, false))}>Normal</button>
                        <button type="button" className={`form-opt form-opt-shadow${isShadow ? ' is-active' : ''}`} aria-pressed={isShadow}
                          onClick={() => {
                            setRef(makeRef(baseId, true));
                            setChargeIds((cur) => cur.filter((id) => id !== RETURN_ID));
                          }}>Shadow</button>
                      </div>
                    </div>
                  )}
                  {buddy && (
                    <div>
                      <div className="hud-label">Level cap</div>
                      <BestBuddyToggle on={boostShown(sp, bestBuddy)} eligible={bestBuddyEligible(sp, LEAGUE_BY_ID.get(league)!)} mega={isMega(sp)} onChange={(v) => setBestBuddy(boostShown(sp, v))} />
                    </div>
                  )}
                </div>
              )}

              <div className="modal-id" style={{
                ['--t1' as string]: `var(--type-${sp.types[0]})`,
                ['--t2' as string]: `var(--type-${sp.types[1] ?? sp.types[0]})`,
              }}>
                <Sprite sprite={sp.sprite} dex={sp.dex} size={72} shadow={parseRef(ref).shadow} sparkle />
                <div className="min-w-0">
                  <div className="modal-name">{displayName(ref)}</div>
                  <div className="flex gap-1 my-1 mx-0 flex-wrap">{sp.types.map((t) => <TypeBadge key={t} type={t} />)}</div>
                  <div className="numeric modal-stats">
                    <span><i>CP</i>{entry.cp}</span>
                    <span><i>LVL</i>{entry.lvl}</span>
                    <span><i>RANK</i>{entry.rank}</span>
                    <span><i>SP</i>{(entry.sp / 1e6).toFixed(2)}M</span>
                  </div>
                </div>
              </div>

              <div className="modal-section">
                <div className="hud-label">IVs</div>
                <IVAdjuster
                  iv={iv}
                  onBump={(k, d) => setIv((v) => ({ ...v, [k]: Math.max(0, Math.min(15, v[k] + d)) }))}
                  onSet={(k, val) => setIv((v) => ({ ...v, [k]: val }))}
                  size={28}
                />
                <button
                  className="btn btn-sm modal-reset"
                  onClick={() => best && setIv({ a: best.a, d: best.d, s: best.s })}
                  title="Back to the rank-1 roll for this league"
                >
                  Rank-1 roll
                </button>
              </div>

              <div className="modal-section">
                <div className="hud-label">Fast move</div>
                <div className="modal-moves">
                  {sp.fastMoves.map((m, i) => (
                    <button
                      key={m.id}
                      className={`btn chip-btn move-chip${i === fastIdx ? ' is-active' : ''}`}
                      style={moveTypeStyle(m.type)}
                      onClick={() => setFastIdx(i)}
                      title={`${m.energyGain} energy over ${m.turns} turn${m.turns > 1 ? 's' : ''}`}
                    >
                      {m.name}
                      <span className="numeric modal-move-eco">
                        {(m.energyGain / m.turns).toFixed(1)}<i>e/t</i>
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="modal-section">
                <div className="hud-label">
                  Charged moves <span className="text-faint">— pick up to two</span>
                </div>
                <div className="modal-moves">
                  {chargePool.map((c) => (
                    <button
                      key={c.id}
                      className={`btn chip-btn move-chip${chargeIds.includes(c.id) ? ' is-active' : ''}`}
                      style={moveTypeStyle(c.type)}
                      onClick={() => toggleCharge(c.id)}
                      title={c.id === RETURN_ID
                        ? `Non-Shadow only · ${c.energy} energy · ${(c.power / c.energy).toFixed(2)} damage per energy`
                        : `${c.energy} energy · ${(c.power / c.energy).toFixed(2)} damage per energy`}
                    >
                      {c.name}
                      <span className="numeric modal-move-eco">
                        {c.energy}<i>e</i>
                      </span>
                    </button>
                  ))}
                </div>
                {chargeIds.length === 0 && (
                  <p className="text-faint modal-hint">
                    A Pokémon with no charged move can still be added — it will simply never throw one.
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        {/* 8 + 34 + 8 and the rule: the 51px MODAL_LIST_H budgets for. The rule lights while the commit arms. */}
        <div className="modal-foot items-center py-2 transition-[border-color] duration-(--dur-3) has-[[data-armed]]:border-t-(--color-accent)">
          {!ref && (
            <span id="modal-commit-why" className="modal-foot-why transition-opacity duration-(--dur-3) starting:opacity-0">
              Pick a Pokémon first
            </span>
          )}
          <CommitButton intent="secondary" size="sm" onClick={onClose}>Cancel</CommitButton>
          <CommitButton size="sm" onClick={commit} disabled={!ref} aria-describedby={ref ? undefined : 'modal-commit-why'}>
            {initial ? 'Save changes' : commitLabel}
          </CommitButton>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Resolve a modal choice into the moves the engine should use. */
export function movesForChoice(choice: AddPokemonChoice, league: LeagueId) {
  const sp = speciesOf(choice.ref);
  if (!sp) return null;
  const rated = movesFor(sp, league, parseRef(choice.ref).shadow);
  const fast = sp.fastMoves[Math.min(choice.fastIdx, sp.fastMoves.length - 1)] ?? rated.fast;
  const charges = atMegaLevel(sp, !!choice.bestBuddy, choice.chargeIds.length ? selectedCharges(sp, choice.chargeIds) : rated.charges);
  return { fast, charges };
}
