import { flushSync } from 'react-dom';
import { useEffect, useMemo, useState } from 'react';
import { leaguePatch, useAppState } from '../state/AppState';
import { useRankedOpponents } from '../state/useRankedOpponents';
import { LeagueVerdicts } from '../components/LeagueVerdicts';
import { EvolutionLine } from '../components/EvolutionLine';
import { SPECIES_BY_ID, makeRef, parseRef, LEAGUE_BY_ID } from '../lib/data';
import {
  dmg,
  bestBuddyEligible,
  bpRowsFor,
  buildHeatCells,
  flipGrid,
  flipMatchupRows,
  getEntry,
  opponentInfo,
  paletteFor,
  rulersFor,
  scenarioMatrix,
  verdictLine,
  leagueVerdicts,
  boostShown,
  isMega,
  onBuddyBoost,
} from '../lib/engine';
import { IVAdjuster } from '../components/IVAdjuster';
import { OpponentGrid } from '../components/OpponentGrid';
import { MetricTabs } from '../components/MetricTabs';
import { metricSortLabel } from '../lib/metrics';
import { MovesPanel } from '../components/MovesPanel';
import { Board, BoardControls } from '../components/Board';
import { VizTabs } from '../components/VizTabs';
import { SpeciesSearch } from '../components/SpeciesSearch';
import { Switch } from '../components/Switch';
import { SegButton, SegGroup } from '../components/Seg';
import { SpeciesHero } from '../components/SpeciesHero';
import { Sprite } from '../components/Sprite';
import { TypeBadge } from '../components/TypeBadge';
import { HeatmapKey, HeatmapView } from './detail/HeatmapView';
import { RulerView } from './detail/RulerView';
import { ThresholdTable } from './detail/ThresholdTable';
import { FlipView } from './detail/FlipView';
import { FloorThresholds } from './detail/FloorThresholds';

/**
 * Cells per page. The scan itself is uncapped — every league-legal opponent
 * whose damage thresholds this species can actually cross is included, which
 * runs to several hundred, so the board pages through them rather than
 * truncating at an arbitrary depth.
 */
/** The board's default window. The pager can widen it; this is where it starts. */
const OPPONENT_WINDOW = 16;

/** Storage key for the right column's panel order. */
const REPORT_BOARD = 'report-analysis';

function FullReport() {
  const { state, set, patch, bumpIv } = useAppState();
  const { league, species: speciesId, shadow, bestBuddy, chargeIds, iv, viz, colorBy, oppId, moveIdx, reportPage } = state;

  const species = SPECIES_BY_ID.get(speciesId)!;
  // Everything downstream keys off the *ref*, which encodes Shadow. The engine
  // parses the suffix, so no other call signature changes.
  const isShadow = shadow && species.shadowEligible;
  const ref = makeRef(speciesId, isShadow);
  const { entry, table } = getEntry(ref, iv, league, bestBuddy);
  const verdicts = useMemo(() => leagueVerdicts(ref, iv, bestBuddy), [ref, iv, bestBuddy]);
  const bbEligible = useMemo(
    () => bestBuddyEligible(species, LEAGUE_BY_ID.get(league)!),
    [species, league],
  );
  const relevanceKind = viz === 'heat' && colorBy !== 'rank' ? colorBy : 'either';
  // The scan finds far more decidable matchups than fit on screen. Keep the
  // full slate for selection validity and show a rotating window of it.
  const { relevance, scanning } = useRankedOpponents(ref, league, moveIdx, relevanceKind, chargeIds, bestBuddy);
  const opponents = useMemo(() => relevance.map((r) => r.info), [relevance]);

  // Sorted by whichever metric is selected, then paged. The scan finds ~48
  // decidable matchups against 16 cells; paging shows the surplus without the
  // movement an auto-rotating board introduced.
  const [editing, setEditing] = useState(false);
  // Bumped on reset so the Board remounts and re-reads cleared storage.
  const [boardNonce, setBoardNonce] = useState(0);
  const [sortDesc, setSortDesc] = useState(true);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(OPPONENT_WINDOW);

  /**
   * Open this species against one of its listed opponents in the simulator.
   *
   * Carries the roll, the fast move and the charged selection across, so the
   * fight you land on is the one you were reading about rather than the
   * league's rated default.
   */
  const openBattle = (oppId: string) => {
    patch({
      screen: 'battle',
      battleA: ref,
      battleB: oppId,
      fastA: moveIdx,
      ivA: iv,
      chargeIdsA: chargeIds,
      // The opponent arrives on its own rated set, which is what the relevance
      // scan measured it at.
      fastB: 0,
      chargeIdsB: [],
    });
  };

  const sorted = useMemo(() => {
    const myFast = species.fastMoves[Math.min(moveIdx, species.fastMoves.length - 1)];
    const rankOf = (r: (typeof relevance)[number]) =>
      SPECIES_BY_ID.get(parseRef(r.info.id).id)?.leagueRank[league] ?? 9999;
    const key = (r: (typeof relevance)[number]) => {
      if (colorBy === 'break') return dmg(entry.atk, r.info.def, myFast, r.info.types);
      if (colorBy === 'bulk') return dmg(r.info.atk, entry.def, r.info.fastMove, species.types);
      // Rank: lower is better, so negate to keep "descending = strongest first".
      return -rankOf(r);
    };
    // Damage leads, because a breakpoint list is about the step. But damage is
    // a small integer and almost everything ties on it — measured over three
    // species, 30 to 38 of 40 rows shared a value, and Registeel's breakpoints
    // put 39 of 40 in one group. Ordering those ties by league rank is what
    // makes the list read meta-first instead of arbitrarily.
    return [...relevance].sort(
      (a, b) => (sortDesc ? key(b) - key(a) : key(a) - key(b)) || rankOf(a) - rankOf(b),
    );
  }, [relevance, colorBy, sortDesc, entry.atk, entry.def, species, moveIdx, league]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  // Reset to the first page whenever the ordering or the slate changes, or the
  // board can land on a page that no longer exists.
  useEffect(() => setPage(0), [ref, league, moveIdx, relevanceKind, chargeIds, colorBy, sortDesc, bestBuddy]);
  const visible = useMemo(
    () => sorted.slice(page * pageSize, page * pageSize + pageSize),
    [sorted, page, pageSize],
  );

  // While the scan runs there is no slate to check against, so the opponent stands.
  const effectiveOppId = scanning || opponents.some((o) => o.id === oppId) ? oppId : (opponents[0]?.id ?? oppId);
  useEffect(() => {
    if (effectiveOppId !== oppId) set('oppId', effectiveOppId);
  }, [effectiveOppId, oppId, set]);
  const activeOppIdx = Math.max(0, visible.findIndex((r) => r.info.id === effectiveOppId));
  const opp = useMemo(() => opponentInfo(effectiveOppId, league), [effectiveOppId, league]);

  const isRank1 = entry.rank === 1;
  const bpRows = useMemo(() => bpRowsFor(ref, iv, league, opp), [ref, iv, league, opp]);

  const heatCells = useMemo(
    () => (viz === 'heat' ? buildHeatCells(ref, iv, league, opp, moveIdx, colorBy) : []),
    [viz, ref, iv, league, opp, moveIdx, colorBy],
  );
  const rulers = useMemo(() => (viz === 'ruler' ? rulersFor(ref, iv, league, opp) : []), [viz, ref, iv, league, opp]);
  const grid = useMemo(
    () => (viz === 'flip' ? flipGrid(ref, iv, league, opp.id, moveIdx, state.shields, chargeIds, state.shieldsOpp) : null),
    [viz, ref, iv, league, opp, moveIdx, state.shields, state.shieldsOpp, chargeIds],
  );
  // Nine outcomes for the current spread vs the selected opponent - the
  // scenario picker doubles as a readout of the whole matchup.
  const scenarios = useMemo(
    () => (viz === 'flip' ? scenarioMatrix(ref, iv, league, opp.id, moveIdx, chargeIds) : []),
    [viz, ref, iv, league, opp, moveIdx, chargeIds],
  );
  const flipRows = useMemo(
    () => (viz === 'flip' ? flipMatchupRows(ref, iv, league, moveIdx, visible.map((r) => r.info.id), chargeIds, state.shieldsOpp) : []),
    [viz, ref, iv, league, moveIdx, visible, chargeIds, state.shieldsOpp],
  );

  // One palette for the whole report, derived from this species' typing.
  const palette = useMemo(() => paletteFor(species), [species]);
  const mv = species.fastMoves[Math.min(moveIdx, species.fastMoves.length - 1)];
  const colorByLabel = colorBy === 'rank' ? 'stat product rank' : colorBy === 'break' ? `${mv.name} damage dealt` : `${opp.fastMove.name} damage taken`;

  const footnote =
    'Stat product = Atk × Def × floor(HP) at the highest level under the cap; ranks recomputed per species per league. Damage model: floor(0.5 · power · Atk/Def · STAB) + 1. Click any heatmap cell to load that spread.';

  // Master has no CP cap, so there's no level/IV trade-off: every mon sits at
  // level 50 and every IV point is strictly better. Rank still sorts, but it
  // encodes nothing a player can act on - only near-perfect rolls are real
  // options - so the report says so rather than implying a decision exists.
  const uncapped = table.league.uncapped;
  const ivFloor = Math.min(iv.a, iv.d, iv.s);

  // One line reading the rank, shown under the hero's rank figure.
  const verdict = uncapped
    ? ivFloor === 15
      ? 'Perfect. In an uncapped league that is the only spread that matters.'
      : `Uncapped: every IV point is strictly better, so rank is just "more is better". Lowest IV is ${ivFloor}.`
    : verdictLine(entry.rank);

  // Normal vs Shadow at the *same* IVs against the current opponent. Since the
  // multipliers cancel in stat product, rank is identical either way - the only
  // thing that moves is damage, so that's all this compares.
  const shadowCompare = useMemo(() => {
    if (!species.shadowEligible) return null;
    const n = getEntry(speciesId, iv, league).entry;
    const sh = getEntry(makeRef(speciesId, true), iv, league).entry;
    return {
      dealtN: dmg(n.atk, opp.def, mv, opp.types),
      dealtS: dmg(sh.atk, opp.def, mv, opp.types),
      takenN: dmg(opp.atk, n.def, opp.fastMove, species.types),
      takenS: dmg(opp.atk, sh.def, opp.fastMove, species.types),
      rankN: species.leagueRank[league],
      rankS: species.shadowLeagueRank[league],
    };
  }, [species, speciesId, iv, league, opp, mv]);

  // Rendered twice: in the bar at the top on wide screens, and in the pinned
  // phone bar beside its search, so switching pages never needs a scroll up.
  const pageTabs = (
    <SegGroup className="seg-lit rs-page-tabs">
      <SegButton active={reportPage === 'report'} onClick={() => set('reportPage', 'report')}>Report</SegButton>
      <SegButton active={reportPage === 'analysis'} onClick={() => set('reportPage', 'analysis')}>Analysis</SegButton>
    </SegGroup>
  );

  // The card heads both pages, in the same place, so flipping Report and
  // Analysis changes what is under it rather than moving the subject. Keyed on
  // the species: its entrance plays for a new subject, not for every IV bump.
  const hero = (
      <SpeciesHero
        key={speciesId}
        species={species}
        entry={entry}
        league={league}
        shadow={isShadow}
        bestBuddy={onBuddyBoost(species, entry.lvl)}
        verdict={verdict}
        aside={
          // Two yes/no properties of the subject, so they sit on its name.
          // Their explanations ride in the titles.
          <div className="rs-props">
            <Switch
              label="Shadow"
              tone="shadow"
              checked={isShadow}
              disabled={!species.shadowEligible}
              onChange={(v) => set('shadow', v)}
              title={species.shadowEligible
                ? 'Attack x1.2, defense x5/6. Those cancel exactly, so your rank never moves — but every damage threshold does.'
                : `${species.name} has no Shadow form`}
            />
            {isMega(species) ? (
              <Switch
                label="Mega Level 4"
                checked={boostShown(species, bestBuddy)}
                disabled={!bbEligible}
                onChange={(v) => set('bestBuddy', boostShown(species, v))}
                title={bbEligible
                  ? `Level 3 stops at level 50. Level 4 adds two levels, up to 52${species.chargeMoves.some((c) => c.mega) ? ', and Plus moves hit ×1.3 instead of ×1.2' : ''}.`
                  : `${species.name} tops out below level 50 here, so its Mega Level changes nothing.`}
              />
            ) : (
              <Switch
                label="Best Buddy"
                tone="buddy"
                checked={bestBuddy && bbEligible}
                disabled={!bbEligible}
                onChange={(v) => set('bestBuddy', v)}
                title={bbEligible
                  ? 'Adds levels 50.5 and 51 to your spread. Opponents are always priced at their own Best Buddy ceiling, toggle or not.'
                  : `${species.name} tops out below level 50 here, so the boost changes nothing for it. Opponents are still priced at theirs.`}
              />
            )}
          </div>
        }
      />
  );

  return (
    <>
      {/* The whole report takes the colour of what it is reporting on.
          --t1/--t2 come from the species' own typing and are consumed by the
          wash, the rules and the hero below; a Steel/Fairy report and a
          Water/Ghost one are recognisable before either name is read. Set as
          custom properties rather than classes so a dual type blends instead
          of picking a side. */}
      <div
        className="report-frame"
        style={{
          ['--t1' as string]: `var(--type-${species.types[0]})`,
          ['--t2' as string]: `var(--type-${species.types[1] ?? species.types[0]})`,
        }}
      >
        <span className="report-wash" aria-hidden="true" />
        {/* Phones only (CSS): one column puts the search below the hero, the
            roll and its table, two screens down. This copy is pinned under the
            slim nav instead, and picking scrolls the new Pokémon's card, roll
            and every-league panel up under it. The column's own search hides there. */}
        <div className="report-search-bar">
          {pageTabs}
          <SpeciesSearch
            id="report-species-pinned"
            includeShowcase
            value={speciesId}
            onChange={(id) => {
              // Rendered now, so the new species' card is the one measured below.
              flushSync(() => patch({ species: id, moveIdx: 0, chargeIds: [] }));
              // The card lands right under the pinned bars, with the roll and
              // its ranking window beneath it; measured, since the bars' height
              // is the theme's. On a short screen the window wins: scroll on
              // until its foot is in view, letting the top of the card go
              // under the bar.
              {
                const side = document.querySelector('.report-side .hero');
                const bar = document.querySelector('.report-search-bar');
                const win = document.querySelector('.report-side > .hv-key');
                if (!side || !bar) return;
                // Where the bar's foot will be once pinned, not where it is: at
                // the top of the page it has not stuck yet and sits ~260px lower.
                const pinned = (parseFloat(getComputedStyle(bar).top) || 0) + bar.getBoundingClientRect().height;
                const toCard = side.getBoundingClientRect().top - pinned;
                const toWin = win ? win.getBoundingClientRect().bottom - window.innerHeight : -Infinity;
                window.scrollTo({ top: window.scrollY + Math.max(toCard, Math.min(toWin, toCard + side.getBoundingClientRect().height)) });
              }
            }}
            placeholder="Search a Pokémon…"
            className="report-search"
          />
        </div>
      {/* Report | Analysis, then the picker, then Arrange (Analysis only). The
          picker sits between the two rather than leading, and Arrange stays
          pinned to the right edge so it lines up with the board beneath it. */}
      <div className="rs-bar">
        {pageTabs}
        {editing && reportPage === 'analysis' && (
          <span className="hud-label text-(--text-faint) whitespace-nowrap">Drag a panel, or use the arrows</span>
        )}
        <SpeciesSearch
          id="report-species"
          includeShowcase
          value={speciesId}
          onChange={(id) =>
            // chargeIds must clear with the species. Held across a change
            // they name moves the new species does not learn, and the moves
            // panel then matches nothing and renders empty.
            patch({ species: id, moveIdx: 0, chargeIds: [] })
          }
          placeholder="Name, type, gen1, @counter, water&!legendary…"
          className="report-search"
        />
        {/* No margin of its own: the picker's auto margins absorb the row's
            free space, which leaves nothing after this and puts it on the
            edge anyway. */}
        {reportPage === 'analysis' && (
          <BoardControls
            storageKey={REPORT_BOARD}
            editing={editing}
            onEditing={setEditing}
            onReset={() => setBoardNonce((n) => n + 1)}
          />
        )}
      </div>
      <div className="rs-split">
        {reportPage === 'report' ? (
        // Two columns on a wide screen: the card (Shadow and Best Buddy beside
        // its name), the roll, every league and the line on the left; the
        // ranking window holds the right, pinned in view, so each bump of the
        // roll shows its rank without a scroll. On phones the left column
        // dissolves (display: contents) so the window can follow the roll.
        <div className="report-side">
          <div className="rs-col">
          {hero}

          <div className="side-block rs-roll">
            <div className="hud-label mb-[7px] flex items-center">
              <span className="flex-1">Adjust roll</span>
              {/* Rank 1 is a specific spread, not 15/15/15 — under a cap a low
                  attack IV usually buys enough extra level to win on stat
                  product. Stepping to it by hand means knowing which of the
                  4096 it is, so this jumps straight there. Disabled once you
                  are on it, which doubles as the "already optimal" readout. */}
              <button
                type="button"
                className="btn chip-btn iv-max-btn"
                disabled={isRank1}
                onClick={() => patch({ iv: { a: table.best.a, d: table.best.d, s: table.best.s } })}
                title={
                  isRank1
                    ? 'Already the rank-1 spread for this league'
                    : `Jump to rank 1 — ${table.best.a}/${table.best.d}/${table.best.s}`
                }
              >
                {isRank1 ? '✓ rank 1' : `max → ${table.best.a}/${table.best.d}/${table.best.s}`}
              </button>
            </div>
            <IVAdjuster iv={iv} onBump={bumpIv} />
          </div>

          <div className="side-block rs-leagues">
            <div className="hud-label mb-[7px]">Every league</div>
            <LeagueVerdicts rows={verdicts} current={league} onPick={(id) => patch(leaguePatch(id, null))} />
          </div>

          <EvolutionLine
            species={species}
            iv={iv}
            bestBuddy={bestBuddy}
            onPick={(id, shown) => patch({ species: id, moveIdx: 0, chargeIds: [], iv: shown })}
          />

          {/* The rank frame that stood here is gone too: the hero's vitals
              already print this spread's rank beside its CP and level, and the
              heatmap below plots where it sits among the 4096. */}

          {uncapped && (
            <div className="panel rs-uncapped">
              <div className="panel-title">Master League</div>
              With no CP cap there is no trade-off to solve — nothing is gained by
              a lower attack IV, so stat product rises with every point and rank 1
              is always 15/15/15. Sub-perfect spreads aren't a choice, just a worse
              Pokémon, so matchup analysis here only probes rolls of 13+ in every stat.
            </div>
          )}

          {/* No "Battle stats" strip here: attack, defence and HP are already
              in the hero's meters, to the same precision and from the same
              fields, and the meters say more by showing each against the
              league best. Two copies of one number invite the reading that
              they differ — which is exactly what the Shadow multipliers used
              to make people look for. */}

          {/* Nor a "This spread" list: the rank frame above already carries
              this spread's standing, and the rank-1 spread is on the button
              that jumps to it. */}

          {/* Sits with the other numbers rather than beside the toggle: the
              control belongs at the top, but this is a readout of its effect. */}
          {shadowCompare && (
            <div className="side-block">
              <div className="hud-label rs-label">
                <span>Shadow damage</span>
              </div>
              <div className="table-scroll">
                <table className="table numeric text-sm rs-shadow-table">
                  <thead>
                    <tr>
                      <th className="text-left">vs {opp.name}</th>
                      <th className="text-right">Normal</th>
                      <th className="text-right">Shadow</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{mv.name} dealt</td>
                      <td className="text-right">{shadowCompare.dealtN}</td>
                      <td style={{ textAlign: 'right', color: shadowCompare.dealtS > shadowCompare.dealtN ? 'var(--color-accent-700)' : undefined }}>
                        {shadowCompare.dealtS}
                        {shadowCompare.dealtS > shadowCompare.dealtN ? ` (+${shadowCompare.dealtS - shadowCompare.dealtN})` : ''}
                      </td>
                    </tr>
                    <tr>
                      <td>{opp.fastMove.name} taken</td>
                      <td className="text-right">{shadowCompare.takenN}</td>
                      <td style={{ textAlign: 'right', color: shadowCompare.takenS > shadowCompare.takenN ? 'var(--color-accent-700)' : undefined }}>
                        {shadowCompare.takenS}
                        {shadowCompare.takenS > shadowCompare.takenN ? ` (+${shadowCompare.takenS - shadowCompare.takenN})` : ''}
                      </td>
                    </tr>
                    <tr>
                      <td className="text-muted">PvPoke rank</td>
                      <td className="text-right">{shadowCompare.rankN ?? '—'}</td>
                      <td className="text-right">{shadowCompare.rankS ?? '—'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
          </div>
          {/* The ranking window reads the roll, so it lives on the Report page
              with it — shown whatever the visualisation, which is on the other
              page now. */}
          <HeatmapKey
            colorBy={colorBy}
            onPickSpread={(a, d, s) => patch({ iv: { a, d, s } })}
            table={table}
            iv={iv}
            floor={state.statFloor}
            onFloor={(f) => set('statFloor', f)}
          />
          {state.statFloor && (
            <FloorThresholds subject={ref} league={league} moveIdx={moveIdx} bestBuddy={bestBuddy} floor={state.statFloor} roll={{ atk: entry.statAtk, def: entry.statDef }} palette={palette} />
          )}
        </div>
        ) : (
        <div className="rs-analysis">
          {hero}
          <Board
            // Remounts on reset so the board re-reads the cleared storage.
            key={boardNonce}
            storageKey={REPORT_BOARD}
            editing={editing}
            className="rs-analysis-board"
            blocks={[
              {
                id: 'moves',
                label: 'Loadout',
                node: (
                  <MovesPanel
                    species={species}
                    moveIdx={moveIdx}
                    onMoveIdx={(i) => set('moveIdx', i)}
                    chargeIds={chargeIds}
                    onChargeIds={(ids) => set('chargeIds', ids)}
                  />
                ),
              },
              {
                id: 'metric',
                label: 'Metric',
                node: <MetricTabs value={colorBy} onChange={(c) => set('colorBy', c)} />,
              },
              {
                id: 'opponents',
                label: 'Opponents',
                node: (
                  <>
                    <OpponentGrid
                      items={visible}
                      scanning={scanning}
                      page={page}
                      pageCount={pageCount}
                      total={sorted.length}
                      activeId={effectiveOppId}
                      sortLabel={metricSortLabel(colorBy)}
                      sortDesc={sortDesc}
                      onSort={setSortDesc}
                      onPage={setPage}
                      pageSize={pageSize}
                      onPageSize={(n) => { setPageSize(n); setPage(0); }}
                      onSelect={(id) => set('oppId', id)}
                      onBattle={(id) => openBattle(id)}
                    />
                  </>
                ),
              },
              {
                id: 'viz',
                label: 'Visualisation',
                // Tabs travel with the view they switch: separated, the cause
                // and its effect were never on screen together.
                node: (
                  <div className="flex flex-col gap-3.5">
                    <VizTabs value={viz} onChange={(v) => set('viz', v)} />
                    {viz === 'heat' && (
                      <HeatmapView
                        cells={heatCells}
                        colorBy={colorBy}
                        colorByLabel={colorByLabel}
                        onPick={(a, d) => patch({ iv: { ...iv, a, d } })}
                        ivS={iv.s}
                        onIvS={(v) => patch({ iv: { ...iv, s: v } })}
                        palette={palette}
                      />
                    )}
                    {viz === 'ruler' && <RulerView rulers={rulers} />}
                    {viz === 'table' && <ThresholdTable rows={bpRows} />}
                    {viz === 'flip' && grid && (
                      <FlipView
                        ivA={iv.a}
                        ivD={iv.d}
                        shieldsMine={state.shields}
                        shieldsTheirs={state.shieldsOpp}
                        scenarios={scenarios}
                        onShields={(mine, theirs) => patch({ shields: mine, shieldsOpp: theirs })}
                        grid={grid}
                        ivS={iv.s}
                        onIvS={(v) => patch({ iv: { ...iv, s: v } })}
                        onPick={(a, d) => patch({ iv: { ...iv, a, d } })}
                        rows={flipRows}
                        activeOppIdx={activeOppIdx}
                        onSelectOpponent={(idx) => set('oppId', visible[idx].info.id)}
                        now={grid.results.find((o) => o.entry.a === iv.a && o.entry.d === iv.d)?.result ?? { win: false, margin: 0 }}
                        // Priority compares the Attack *stat*: `atk` carries Shadow's damage
                        // multiplier, so this read a CMP difference between a Shadow and
                        // its base form that never happens.
                        cmpWin={entry.statAtk >= grid.opponentMon.cmpAtk}
                      />
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
        )}
      </div>
      <p className="text-muted rs-foot-note">
        {footnote}
      </p>
      </div>
    </>
  );
}

/**
 * The Report. A showcase-only species (Shedinja, which GO bars from Trainer Battles) gets a card and a notice
 * instead: it has no league, so ranks, matchups and breakpoints would describe battles it cannot be in. Keyed on the
 * species so switching between the two remounts rather than changing which hooks run.
 */
export function ReportScreen() {
  const { state } = useAppState();
  const showcase = !!SPECIES_BY_ID.get(state.species)?.showcaseOnly;
  return showcase ? <ShowcaseReport key={state.species} /> : <FullReport key="full" />;
}

function ShowcaseReport() {
  const { state, patch } = useAppState();
  const species = SPECIES_BY_ID.get(state.species)!;
  const pick = (id: string) => patch({ species: id, moveIdx: 0, chargeIds: [] });
  const search = (id: string) => (
    <SpeciesSearch id={id} value={species.id} includeShowcase onChange={pick} placeholder="Search a Pokémon…" className="report-search" />
  );
  return (
    <div
      className="report-frame"
      style={{
        ['--t1' as string]: `var(--type-${species.types[0]})`,
        ['--t2' as string]: `var(--type-${species.types[1] ?? species.types[0]})`,
      }}
    >
      <span className="report-wash" aria-hidden="true" />
      <div className="report-search-bar">{search('report-species-pinned')}</div>
      <section className="panel showcase-report" aria-label={species.name}>
        <div className="showcase-report-search">{search('report-species')}</div>
        <div className="showcase-report-id">
          <Sprite sprite={species.sprite} dex={species.dex} size={120} />
          <div>
            <h2 className="hero-name">{species.name}</h2>
            <div className="hero-types">{species.types.map((t) => <TypeBadge key={t} type={t} />)}</div>
            <p className="numeric text-muted">
              #{species.dex} · Atk {species.atk} · Def {species.def} · HP {species.hp}
            </p>
          </div>
        </div>
        <p className="showcase-report-notice" role="note">
          {species.name} can&apos;t be used in Trainer Battles or GO Battle League right now, so there are no league
          ranks or matchups for it.
        </p>
        <div className="hud-label">Moves</div>
        <ul className="showcase-report-moves">
          {[...species.fastMoves, ...species.chargeMoves].map((m) => (
            <li key={m.id}><TypeBadge type={m.type} /> <span>{m.name}</span></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
