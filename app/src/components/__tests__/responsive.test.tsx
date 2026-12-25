import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * The rules that keep the app inside the window at every width.
 *
 * Every screen overflowed horizontally on a phone, and each cause was a fixed
 * length a narrow container could not honour. jsdom cannot lay any of that out
 * — the widths were measured in the browser, screen by screen, at 320, 375,
 * 768, 1280 and 1920 — but the *shape* of each fix is a text property of the
 * stylesheet, and that is what stops one being undone by hand later.
 *
 * The rule in every case: a length that is a floor must be `min(Npx, 100%)`,
 * so it stops being a floor once the container is narrower than it.
 */

const components = readFileSync('src/styles/components.css', 'utf8');
const leagues = readFileSync('src/styles/leagues.css', 'utf8');

/**
 * The stylesheet with every comment removed.
 *
 * For assertions that a declaration is *absent*. This file explains its fixes
 * by quoting what was wrong, so the note describing a dead rule contains that
 * dead rule — and a search of the raw text finds it. Twice now.
 */
const declarations = components.replace(/\/\*[\s\S]*?\*\//g, '');

/**
 * A top-level rule's declarations, with comments removed.
 *
 * Stripping matters: these rules are heavily commented, and a comment
 * explaining *why* `flex: none` was wrong contains the string `flex: none`.
 * An assertion that the declaration is absent would then fail on the note
 * saying so — which is exactly what happened writing this file.
 */
function ruleBody(css: string, selector: string): string {
  const i = css.search(new RegExp(`^\\${selector}\\s*\\{`, 'm'));
  expect(i, `${selector} not found at the top level`).toBeGreaterThan(-1);
  return css.slice(i, css.indexOf('}', i)).replace(/\/\*[\s\S]*?\*\//g, '');
}

describe('no fixed length can outgrow its container', () => {
  it('every auto-fit/auto-fill grid track can shrink below its ideal', () => {
    // `minmax(360px, 1fr)` is 360px wide in a 327px column, which is how the
    // diagnostics split hung off a 375px screen.
    const tracks = components.match(/repeat\(auto-(?:fit|fill),\s*minmax\([^)]*\)[^)]*\)/g) ?? [];
    expect(tracks.length).toBeGreaterThan(5);
    for (const t of tracks) expect(t, t).toMatch(/minmax\(min\(\d+px,\s*100%\)/);
  });

  it('nothing declares a min-width it is also forbidden to shrink to', () => {
    // `.bt-verdict` had `flex: none` above `min-width: min(280px, 100%)`, and
    // flex-shrink: 0 makes that min-width unreachable — the block sized to its
    // content instead, 629px of verdict in a 327px column. A floor only works
    // if the box is allowed to descend to it.
    // Its floor is now 0 (a grid item beside the matrix); either form is one it can reach.
    const rule = ruleBody(components, '.bt-verdict');
    expect(rule).toMatch(/min-width:\s*(0|min\()/);
    expect(rule, 'flex: none would pin it to its content width').not.toMatch(/flex:\s*none/);
  });

  it('floors a popover against the viewport, not its trigger', () => {
    // `min(268px, 100%)` is the shrinkable-floor idiom used all over this
    // file, and on an absolutely positioned element it is a trap: the
    // percentage resolves against the containing block, which here is the
    // 54px theme button. The floor evaluated to 54px, so the panel was purely
    // content-sized — 96px, with the custom editor's colour chips collapsed to
    // 3.98px tracks inside it.
    const rule = ruleBody(components, '.theme-menu-panel');
    expect(rule).toMatch(/min-width:\s*min\(/);
    expect(rule, 'a percentage floor here measures the trigger, not the screen')
      .not.toMatch(/min-width:\s*min\([^)]*100%/);
    expect(rule).toMatch(/min-width:\s*min\([^;]*100vw/);
  });

  it('keeps the theme swatch grid on tracks that have an intrinsic floor', () => {
    // `repeat(4, 1fr)` is `minmax(auto, 1fr)` — floored at min-content. The
    // Tailwind utility `grid-cols-4` emits `minmax(0, 1fr)`, which has no
    // floor; inside a content-sized popover the swatches collapsed to 9.96px.
    const rule = ruleBody(components, '.theme-swatches');
    expect(rule).toMatch(/grid-template-columns:\s*repeat\(4,\s*1fr\)/);
    expect(rule, 'minmax(0, 1fr) removes the floor this grid depends on')
      .not.toMatch(/minmax\(\s*0/);
  });

  it('does not set flex properties on the children of a grid', () => {
    // `.bt-members-3 > *, .bt-members-6 > * { flex: 1 1 100% }` stood in the
    // 860px query for a long time doing nothing at all: those containers are
    // grids, and flex properties on a grid item are inert. Six members stayed
    // packed into one row at 79px each, which is narrower than a move name.
    const grids = ['.bt-members-3', '.bt-members-6', '.team-slots', '.meta-grid', '.meta-podium'];
    for (const g of grids) {
      const child = new RegExp(`\\${g}\\s*>\\s*\\*\\s*\\{[^}]*flex:`, 'm');
      expect(declarations, `${g} children given flex properties`).not.toMatch(child);
    }
  });

  it('no min-width large enough to overflow is stated as a bare length', () => {
    // 280px floors on the battle verdict and the heatmap legend put both over
    // the edge at 320px. Small ones are left alone deliberately: the narrowest
    // content column this app produces is ~272px, so a 110px or 140px floor on
    // a numeric cell is a floor it can always honour, and wrapping those in a
    // `min()` would be noise claiming to be a fix.
    // A query condition is not a declaration: `@media (min-width: 1700px)` and
    // `@container (min-width: 420px)` are breakpoints, not floors on a box.
    // Both produced a false positive here the moment they were added, so both
    // at-rules are stripped rather than just the one that bit first.
    const withoutQueries = declarations.replace(/@(?:media|container)[^{]*/g, '');
    const bare = (withoutQueries.match(/min-width:\s*(\d+)px/g) ?? [])
      .filter((d) => Number(d.match(/(\d+)px/)![1]) >= 200);
    expect(bare).toEqual([]);
  });

  it('the same holds for the Tailwind utilities in the markup', () => {
    // `min-w-[280px]` is the same mistake spelled differently, and greping only
    // the stylesheet missed it.
    const tsx = [
      'src/screens/detail/HeatmapView.tsx',
      'src/screens/ReportScreen.tsx',
      'src/screens/LandingScreen.tsx',
      'src/components/ScreenHeader.tsx',
    ].map((f) => readFileSync(f, 'utf8')).join('\n');
    const bare = tsx.match(/min-w-\[\d+px\]/g) ?? [];
    expect(bare).toEqual([]);
  });
});

describe('the layouts that have to stack', () => {
  it('the nav row wraps instead of running off the side', () => {
    // 410px of league tabs and theme button on a 375px phone, on every screen.
    const rule = ruleBody(components, '.nav-right');
    expect(rule).toMatch(/flex-wrap:\s*wrap/);
    expect(rule).toMatch(/min-width:\s*0/);
  });

  it('the league tabs shed their padding, then the CP line', () => {
    // The order matters: the emblem and the name are what tell the three
    // leagues apart, so they are the last things to go.
    expect(leagues).toMatch(/@media \(max-width: 560px\)/);
    expect(leagues).toMatch(/@media \(max-width: 420px\)/);
    const narrow = leagues.slice(leagues.indexOf('@media (max-width: 420px)'));
    expect(narrow).toMatch(/\.league-tab-cap\s*\{\s*display:\s*none/);
    expect(narrow).not.toMatch(/\.league-tab-name\s*\{\s*display:\s*none/);
  });

  it('the head-to-head pair stacks, and the rule between it turns with it', () => {
    // A stacked pair with a leftover vertical rule reads as one column with a
    // stray edge down its side.
    const at = components.indexOf('@media (max-width: 680px)');
    expect(at).toBeGreaterThan(-1);
    const q = components.slice(at, at + 400);
    expect(q).toMatch(/\.bt-pair\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
    expect(q).toMatch(/border-bottom/);
  });

  it('the report\'s two columns dissolve into one before their contents overflow', () => {
    const at = components.indexOf('.rs-col { display: contents; }');
    expect(at).toBeGreaterThan(components.lastIndexOf('@media (max-width: 820px)', at));
    expect(components.lastIndexOf('@media (max-width: 820px)', at)).toBeGreaterThan(-1);
  });

  it('carries no rules for the detail row, which no screen renders any more', () => {
    // It was the report's "This spread" list and nothing else. Removed with it,
    // narrow-width rules included — a stylesheet that still dressed it would
    // read as a component someone could reach for.
    expect(components).not.toMatch(/\.detail-(list|row|label|value)\b/);
  });
});

describe('a team is laid out in whole rows', () => {
  it('states its column counts rather than packing with auto-fit', () => {
    // `auto-fit` took four columns of the 984px block at 1280, so a six read
    // as 4 + 2 — a leftover row that is a fragment of a team. Every count
    // declared for these grids has to divide both a three and a six.
    const decls = declarations.match(/\.bt-members-[36][^{]*\{[^}]*grid-template-columns:[^;]+;/g) ?? [];
    expect(decls.length, 'no column rules found for the member grids').toBeGreaterThan(2);
    for (const d of decls) {
      expect(d, `auto-fit leaves a ragged row: ${d}`).not.toMatch(/auto-fit|auto-fill/);
      const n = d.match(/repeat\((\d+)/);
      const cols = n ? Number(n[1]) : 1;
      expect([1, 3, 6], `${cols} columns leaves a partial row`).toContain(cols);
    }
  });

  it('only widens to six where six columns are not slivers', () => {
    // 6 across is 157px at 1280 and 184px once the shell stops growing; a
    // member needs ~165px for a move name beside its count run.
    const at = declarations.indexOf('@media (min-width: 1700px)');
    expect(at, 'the one-row-of-six rule should be behind a wide breakpoint').toBeGreaterThan(-1);
    expect(declarations.slice(at, at + 160)).toMatch(/\.bt-members-6[^}]*repeat\(6/);
  });
});

describe('one team is told from the next', () => {
  it('divides them with the strong rule, not a hairline', () => {
    // These rows are tall — six cards in two banks, each with its moves and
    // their count runs — so a hairline was doing nothing at that scale and two
    // teams ran together.
    const rule = ruleBody(components, '.bt-row');
    expect(rule).toMatch(/border-bottom:\s*var\(--border-strong\)\s+solid\s+var\(--rule-strong\)/);
    expect(rule).not.toMatch(/--border-hairline/);
  });

  it('declares the row once, so an edit cannot land on the losing copy', () => {
    // It was two rules — a border and `--space-2` in one, `--space-3` in the
    // other — which is the `.team-slots` trap the suite already guards.
    expect(components.match(/^\.bt-row\s*\{/gm) ?? []).toHaveLength(1);
  });
});

describe('what scrolls instead of stacking', () => {
  it('a segmented control scrolls sideways, because it reads as one switch', () => {
    const rule = ruleBody(components, '.seg-group');
    expect(rule).toMatch(/overflow-x:\s*auto/);
    expect(rule).toMatch(/max-width:\s*100%/);
    // And its own row must be allowed to shrink, or there is nothing to scroll.
    expect(components).toMatch(/\*:has\(>\s*\.seg-group\)\s*\{\s*min-width:\s*0/);
  });

  it('every wide table is inside a scroller, and keeps its natural width there', () => {
    const rule = ruleBody(components, '.table-scroll');
    expect(rule).toMatch(/overflow-x:\s*auto/);
    expect(rule).toMatch(/max-width:\s*100%/);
    expect(components).toMatch(/\.table-scroll\s*>\s*\.table\s*\{\s*min-width:\s*max-content/);
  });

  it('no table is left outside one', () => {
    // A table cannot scroll itself, so this is the only thing standing between
    // a 545px rankings table and a page that scrolls sideways on a phone.
    const files = [
      'src/screens/RankingsScreen.tsx',
      'src/screens/BattleScreen.tsx',
      'src/screens/ReportScreen.tsx',
      'src/screens/detail/HeatmapView.tsx',
      'src/screens/detail/FlipView.tsx',
      'src/screens/detail/ThresholdTable.tsx',
    ];
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      const tables = src.match(/<table[\s>]/g) ?? [];
      const wrapped = src.match(/table-scroll/g) ?? [];
      expect(wrapped.length, `${f}: ${tables.length} tables, ${wrapped.length} scrollers`)
        .toBe(tables.length);
    }
  });
});

describe('overlays scroll as one piece on a phone', () => {
  // A fixed overlay that only scrolled an inner box let phone swipes scroll the page behind it instead, so the
  // bottom of the challenge team picker (and Accept) could not be reached.
  const block = (sel: string) => components.slice(components.indexOf(`${sel} {`), components.indexOf('}', components.indexOf(`${sel} {`)));
  it('the sheet backdrop is the scroll container, the sheet is not', () => {
    expect(block('.challenge-sheet-backdrop')).toMatch(/overflow-y:\s*auto/);
    expect(block('.challenge-sheet-backdrop')).toMatch(/overscroll-behavior:\s*contain/);
    expect(block('.challenge-sheet')).not.toMatch(/overflow-y|max-height/);
  });
  it('locks the page behind an open sheet or modal', () => {
    expect(components).toMatch(/:root:has\(\.challenge-sheet-backdrop, \.modal-scrim\) \{ overflow: hidden; \}/);
  });
});
