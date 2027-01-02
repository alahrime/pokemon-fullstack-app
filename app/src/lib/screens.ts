import type { Screen } from '../state/AppState';

/**
 * The screens, and the identity each one carries.
 *
 * One table feeding the sidebar, the phone's bar and menu, and the launcher, so
 * they cannot disagree about what a screen is called or which colour it wears.
 *
 * Hues are type colours, so the palette stays the one the rest of the app
 * already uses rather than a second scheme invented for navigation.
 */
export interface ScreenDef {
  id: Screen;
  label: string;
  /** Category word, scannable before the prose is read. */
  kicker: string;
  blurb: string;
  hue: string;
}

export const SCREEN_DEFS: ScreenDef[] = [
  {
    id: 'report',
    label: 'Report',
    kicker: 'One Pokémon',
    hue: 'var(--type-dragon)',
    blurb: 'Every spread, against the field it actually meets.',
  },
  {
    id: 'battle',
    label: 'Battle',
    kicker: 'Head to head',
    hue: 'var(--type-fighting)',
    blurb: 'Turn by turn, with shields and energy played out.',
  },
  {
    id: 'rankings',
    label: 'Rankings',
    kicker: 'The whole league',
    hue: 'var(--type-psychic)',
    blurb: 'Sorted by role, at every opponent-pool depth.',
  },
  {
    id: 'gbl',
    label: 'GBL Teams',
    kicker: 'Teams of three',
    hue: 'var(--type-water)',
    blurb: 'Simulated as one chain, not three separate matchups.',
  },
  {
    id: 'show6',
    label: 'Show 6',
    kicker: 'Teams of six',
    hue: 'var(--type-grass)',
    blurb: 'Scored as the matrix game a Show 6 really is.',
  },
  {
    id: 'cores',
    label: 'Cores',
    kicker: 'Pairs',
    hue: 'var(--type-fairy)',
    blurb: 'Two that cover each other, and the third that finishes them.',
  },
  {
    id: 'moves',
    label: 'Moves',
    kicker: 'The catalogue',
    hue: 'var(--type-electric)',
    blurb: 'Every fast and charge move, with the figures that rank them.',
  },
  {
    id: 'cpiv',
    label: 'CP → IV',
    kicker: 'Reverse appraisal',
    // Steel: the last type colour no screen carried (screens.test.ts guards distinct hues).
    hue: 'var(--type-steel)',
    blurb: 'The IVs behind a Pokémon, from its starting CP and HP and the CP it reached at full power-up.',
  },
  {
    id: 'formats',
    label: 'Formats',
    kicker: 'Rulesets',
    hue: 'var(--type-dark)',
    blurb: 'Author a format clause by clause, and watch the legal pool move as you type.',
  },
  {
    id: 'matchmaking',
    label: 'Matches',
    kicker: 'Opponents',
    // Not --type-fighting: the Battle screen already carries it, and every
    // screen needs a distinct hue for colour to identify a section (see
    // src/lib/__tests__/screens.test.ts).
    hue: 'var(--type-ghost)',
    blurb: 'Every match you are in, from challenges and tournaments.',
  },
  {
    id: 'match',
    label: 'Match',
    kicker: 'Report',
    // Not --type-fighting: the Battle screen already carries it, and every
    // screen needs a distinct hue (see src/lib/__tests__/screens.test.ts).
    // Ground fits the contrast with Battle deliberately: Battle prices a
    // simulated fight, and this screen is about the real one — grounded in
    // whatever actually happened in Pokémon GO, reported back and settled.
    hue: 'var(--type-ground)',
    blurb: 'Report the rounds you played and see the adjudicated result.',
  },
  {
    id: 'friends',
    label: 'Friends',
    kicker: 'People',
    // Flying fits a flock: every other screen here is about a species, a
    // team, or one opponent, and this is the one place people gather as a
    // group rather than pair off. Every screen needs a distinct hue (see
    // src/lib/__tests__/screens.test.ts), and nothing else has claimed it.
    hue: 'var(--type-flying)',
    blurb: 'Send and accept friend requests, see friend codes, and block people.',
  },
  {
    id: 'chat',
    label: 'Chat',
    kicker: 'Talk',
    // Fire: no other screen carries it (screens.test.ts guards distinct hues).
    hue: 'var(--type-fire)',
    blurb: 'Message opponents and answer their challenges.',
  },
  {
    id: 'tournaments',
    label: 'Tournaments',
    kicker: 'Events',
    // Rock: no other screen carries it (screens.test.ts guards distinct hues).
    hue: 'var(--type-rock)',
    blurb: 'Host a Swiss event or join one, six Pokémon a side.',
  },
  {
    id: 'records',
    label: 'Records',
    kicker: 'History',
    // Poison: no other screen carries it (screens.test.ts guards distinct hues).
    hue: 'var(--type-poison)',
    blurb: 'Your win rate, opponents, calendar and match history.',
  },
  {
    id: 'tracker',
    label: 'Battle Tracker',
    kicker: 'GO Battle League',
    // Bug: the last type colour no screen carries (screens.test.ts guards distinct hues).
    hue: 'var(--type-bug)',
    blurb: 'Log every GBL battle and set, track your Elo all season, and see the live meta and ladder.',
  },
  {
    id: 'player',
    label: 'Player',
    kicker: 'Profile',
    // Ice: freed when the ranked ladder was removed (screens.test.ts guards distinct hues).
    hue: 'var(--type-ice)',
    blurb: 'A player\'s tournament record, and your matches against them.',
  },
  {
    id: 'account',
    label: 'Account',
    kicker: 'You',
    hue: 'var(--type-normal)',
    blurb: 'Sign in, and choose the name the rest of Paragon will know you by.',
  },
];

export const HUE_OF: Record<string, string> = Object.fromEntries(
  SCREEN_DEFS.map((s) => [s.id, s.hue]),
);

export interface SectionDef {
  id: 'analyze' | 'teams' | 'play';
  label: string;
  hue: string;
  screens: Screen[];
}

/**
 * The navigation's three groups, and the screens each one owns.
 *
 * `match` is listed under Play so `sectionOf('match')` resolves, but it is not
 * listed — it is opened from a row, not chosen (see `railScreens`).
 * `landing` and `account` belong to no section on purpose: the first is the
 * map, the second is reached from the top bar's own button.
 */
export const SECTIONS: SectionDef[] = [
  {
    id: 'analyze',
    label: 'Analyze',
    hue: 'var(--type-dragon)',
    screens: ['report', 'battle', 'moves', 'rankings', 'cpiv'],
  },
  {
    id: 'teams',
    label: 'Teams',
    hue: 'var(--type-water)',
    screens: ['gbl', 'show6', 'cores', 'formats'],
  },
  {
    id: 'play',
    label: 'Play',
    hue: 'var(--type-ghost)',
    screens: ['matchmaking', 'match', 'friends', 'chat', 'tournaments', 'records', 'tracker', 'player'],
  },
];

export function sectionOf(screen: Screen): SectionDef | null {
  return SECTIONS.find((s) => s.screens.includes(screen)) ?? null;
}

const DEF_OF = new Map(SCREEN_DEFS.map((d) => [d.id, d]));

/** The section's listed screens: everything but the opened-from `match` and `player`. */
export function railScreens(section: SectionDef): ScreenDef[] {
  return section.screens.filter((id) => id !== 'match' && id !== 'player').map((id) => DEF_OF.get(id)!);
}

/** Which item is lit: an open match keeps Matches lit, an open profile keeps Records lit. */
export function railIdOf(screen: Screen): Screen {
  return screen === 'match' ? 'matchmaking' : screen === 'player' ? 'records' : screen;
}

/** The four screens a phone keeps on its bottom bar; the rest are one tap further, under Menu. */
export const TAB_SCREENS: Screen[] = ['report', 'battle', 'cpiv', 'rankings'];
