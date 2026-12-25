import { memo, type CSSProperties, type ReactNode } from 'react';
import { typeIconUrl, type PokemonType } from '../../lib/pokemonTypes';

/**
 * The place a Pokémon stands, drawn from its typing: flames for Fire, leaves
 * for Grass, telekinetic rings for Psychic.
 *
 * Every type is two drawings on a 400 × 300 stage. `ground` is the landscape,
 * weighted to the edges and the foot so the sprite keeps the middle. `mote` is
 * one small thing adrift in the air, drawn around 0,0 at about 24px across.
 * Over the ground goes `DETAIL`, the third pass: hairlines, specks and hatching
 * that give each surface its own texture up close. Each is one or two long
 * paths rather than hundreds of elements, so fifty cards stay cheap.
 * A dual type shows both: the first type's ground fades out to the right as
 * the second's fades in, and motes of each share the sky.
 *
 * Colour comes from the type palette through --c (see .ts-* in meta.css); only
 * colours the palette has no say in, such as the yellow heart of a flame, are
 * literals. Nothing here moves by itself: the motes shift with the pointer.
 */

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Closed outline through points at a radius that varies with the angle. */
function ring(cx: number, cy: number, steps: number, radius: (i: number, a: number) => number, squash = 1): string {
  const pts = Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    const r = radius(i, a);
    return `${r1(cx + Math.cos(a) * r)} ${r1(cy + Math.sin(a) * r * squash)}`;
  });
  return `M${pts.join('L')}Z`;
}
const star = (cx: number, cy: number, n: number, out: number, inn: number) => ring(cx, cy, n * 2, (i) => (i % 2 ? inn : out));
const hex = (cx: number, cy: number, r: number) => ring(cx, cy, 6, () => r);
const gear = (cx: number, cy: number, teeth: number, r: number) => ring(cx, cy, teeth * 4, (i) => (i % 4 < 2 ? r : r * 0.8));

const flame = (x: number, h: number, w: number) =>
  `M${x - w} 300C${x - w} ${300 - h * 0.45} ${x - w * 0.1} ${300 - h * 0.55} ${x + w * 0.15} ${300 - h}C${x + w * 0.2} ${300 - h * 0.62} ${x + w * 1.1} ${300 - h * 0.45} ${x + w} 300Z`;
const flames = (xs: number[][]) => xs.map(([x, h, w]) => flame(x, h, w)).join('');
const wave = (y: number, amp: number, len: number, off = 0) =>
  `M${-len + off} ${y}q${len / 4} ${-amp} ${len / 2} 0${`t${len / 2} 0`.repeat(Math.ceil(800 / len) + 2)}`;
const sea = (y: number, amp: number, len: number, off = 0) => `${wave(y, amp, len, off)}V300H${-len + off}Z`;
const cloud = (x: number, y: number, s: number) =>
  `M${x - 60 * s} ${y}a${22 * s} ${22 * s} 0 0 1 ${20 * s} ${-26 * s}a${30 * s} ${30 * s} 0 0 1 ${54 * s} ${-8 * s}a${24 * s} ${24 * s} 0 0 1 ${36 * s} ${34 * s}Z`;

const LEAF = 'M0 0C14-30 48-40 78-26C64 4 30 18 0 0Z';
const LEAF_VEIN = 'M4-1C26-8 48-16 70-23M24-8 30-22M40-13 48-27M28-9 42 0M44-14 58-8';
const LEAF_FINE = 'M16-5 20-15M32-10 39-25M49-16 57-28M57-19 64-27M18-5 29 1M36-12 50-4M52-17 63-13M27-15 24-19M44-20 41-26M35-5 38-1';
const Leaf = ({ x, y, s = 1, r = 0, c = 'ts-m' }: { x: number; y: number; s?: number; r?: number; c?: string }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <path className={c} d={LEAF} />
    <path className="ts-line-d" d={LEAF_VEIN} />
    <path className="ts-line-d" d={LEAF_FINE} style={{ strokeWidth: 0.7 }} opacity="0.7" />
  </g>
);
const BOLT = 'M10-34-14 6H0L-10 36 18-8H4L16-34Z';
const Bolt = ({ x, y, s, r = 0 }: { x: number; y: number; s: number; r?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <path className="ts-glow" d={BOLT} />
    <path className="ts-l" d={BOLT} />
  </g>
);
/** A crystal standing on its foot, split down the middle into a lit and a shaded face. */
const Shard = ({ x, y = 300, h, w, r = 0 }: { x: number; y?: number; h: number; w: number; r?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${r})`}>
    <path className="ts-l" d={`M0 0H${-w}V${-h * 0.72}L0 ${-h}Z`} />
    <path className="ts-m" d={`M0 0H${w}V${-h * 0.66}L0 ${-h}Z`} />
    <path className="ts-line-w" d={`M0 0V${-h}`} />
  </g>
);
const Boulder = ({ x, w, h }: { x: number; w: number; h: number }) => (
  <g transform={`translate(${x} 300)`}>
    <path className="ts-d" d={`M${-w} 0 ${-w * 0.8} ${-h * 0.6} ${-w * 0.2} ${-h} ${w * 0.5} ${-h * 0.84} ${w} ${-h * 0.3} ${w} 0Z`} />
    <path className="ts-m" d={`M${-w} 0 ${-w * 0.8} ${-h * 0.6} ${-w * 0.2} ${-h} ${w * 0.05} ${-h * 0.5} ${-w * 0.3} 0Z`} />
    <path className="ts-l" d={`M${-w * 0.8} ${-h * 0.6} ${-w * 0.2} ${-h} ${w * 0.5} ${-h * 0.84} ${w * 0.05} ${-h * 0.5}Z`} />
  </g>
);
const HEART = 'M0 9C-16-3-10-13-4-12Q-1-11 0-7Q1-11 4-12C10-13 16-3 0 9Z';
const SPARK = 'M0-13Q1.5-1.5 13 0Q1.5 1.5 0 13Q-1.5 1.5-13 0Q-1.5-1.5 0-13Z';

/** The same scatter every render: a hash of the index, not a random draw. */
const spray = (n: number, seed: number, draw: (a: number, b: number, c: number, i: number) => string) =>
  Array.from({ length: n }, (_, i) => {
    const h = (k: number) => { const v = Math.sin((i + 1) * k + seed) * 43758.5453; return v - Math.floor(v); };
    return draw(h(12.9898), h(78.233), h(37.719), i);
  }).join('');
const dot = (x: number, y: number, rad: number) => `M${r1(x - rad)} ${r1(y)}a${r1(rad)} ${r1(rad)} 0 1 0 ${r1(rad * 2)} 0a${r1(rad)} ${r1(rad)} 0 1 0 ${r1(-rad * 2)} 0`;
/** Specks over a band of the stage, thinned out where the sprite stands. */
const specks = (n: number, seed: number, y0: number, y1: number, size = 1.6) =>
  spray(n, seed, (a, b, c) => {
    const x = a * 400;
    const y = y0 + b * (y1 - y0);
    return Math.hypot((x - 200) / 84, (y - 165) / 84) < 1 ? '' : dot(x, y, 0.7 + c * size);
  });
/** Short strokes over a band: blades, hatching, ripples, depending on the slope and bow. */
const strokes = (n: number, seed: number, y0: number, y1: number, dx: number, dy: number, bow = 0) =>
  spray(n, seed, (a, b, c) => `M${r1(a * 400)} ${r1(y0 + b * (y1 - y0))}q${r1(dx / 2 + bow)} ${r1(dy / 2 - Math.abs(bow))} ${r1(dx * (0.6 + c * 0.8))} ${r1(dy * (0.6 + c * 0.8))}`);
/** Rays between two radii about a point. */
const rays = (cx: number, cy: number, n: number, from: number, to: number, seed = 1) =>
  spray(n, seed, (_a, b, c, i) => {
    const t = (i / n) * Math.PI * 2;
    const f = from + b * 18;
    const e = to - c * 34;
    return `M${r1(cx + Math.cos(t) * f)} ${r1(cy + Math.sin(t) * f)}L${r1(cx + Math.cos(t) * e)} ${r1(cy + Math.sin(t) * e)}`;
  });
/** A thin forked filament of lightning. */
const filament = (x: number, y: number, seed: number, down = 1) => {
  let px = x;
  let py = y;
  return `M${x} ${y}${spray(7, seed, (a, b, c, i) => {
    px += (a - 0.5) * 34;
    py += down * (10 + b * 14);
    const fork = i % 2 ? `l${r1((c - 0.5) * 34)} ${r1(down * 12)}M${r1(px)} ${r1(py)}` : '';
    return `L${r1(px)} ${r1(py)}${fork}`;
  })}`;
};

const Fine = ({ d, dark, w = 1.3, o = 0.7, dash }: { d: string; dark?: boolean; w?: number; o?: number; dash?: string }) => (
  <path className={`ts-fine${dark ? ' is-dark' : ''}`} d={d} strokeWidth={w} opacity={o} strokeDasharray={dash} />
);
const Specks = ({ d, o = 0.75, fill }: { d: string; o?: number; fill?: string }) => <path className="ts-specks" d={d} opacity={o} style={fill ? { fill } : undefined} />;

type Scene = { ground: ReactNode; mote: ReactNode };

const SCENES: Record<PokemonType, Scene> = {
  fire: {
    ground: (
      <>
        <path className="ts-m" d={flames([[10, 250, 52], [70, 170, 44], [135, 105, 40], [205, 80, 40], [270, 110, 42], [335, 180, 46], [392, 260, 50]])} />
        <path fill="#ff8f2e" d={flames([[24, 170, 38], [86, 112, 32], [150, 70, 30], [222, 56, 30], [286, 78, 32], [348, 124, 34], [396, 176, 36]])} />
        <path fill="#ffd95a" d={flames([[16, 96, 24], [70, 62, 22], [128, 40, 20], [190, 32, 22], [250, 36, 22], [312, 60, 24], [380, 100, 26]])} />
      </>
    ),
    mote: <path fill="#ffb347" d="M0 10C-9 6-7-3 1-12C1-5 8-3 7 4Q6 10 0 10Z" />,
  },
  water: {
    ground: (
      <>
        <path className="ts-d" d={sea(170, 34, 190, 20)} />
        <path className="ts-m" d={sea(214, 30, 160, -30)} />
        <path className="ts-line-w" d={wave(214, 30, 160, -30)} />
        <path className="ts-l" d={sea(258, 24, 130, 10)} />
        <path className="ts-line-w" d={wave(258, 24, 130, 10)} />
      </>
    ),
    mote: (
      <>
        <circle className="ts-l" r="10" opacity="0.55" />
        <circle className="ts-ring" r="10" />
        <path className="ts-line-w" d="M-5-3Q-4-6-1-7" />
      </>
    ),
  },
  grass: {
    ground: (
      <>
        <path className="ts-d" d="M0 300V236Q100 206 200 232T400 224V300Z" />
        <Leaf x={-14} y={250} s={2.1} r={-34} c="ts-m" />
        <Leaf x={-20} y={170} s={1.7} r={-8} c="ts-d" />
        <Leaf x={-10} y={300} s={1.8} r={-6} c="ts-l" />
        <g transform="translate(400 0) scale(-1 1)">
          <Leaf x={-14} y={240} s={2.1} r={-40} c="ts-m" />
          <Leaf x={-20} y={150} s={1.6} r={-4} c="ts-d" />
          <Leaf x={-10} y={302} s={1.9} r={-10} c="ts-l" />
        </g>
        <path className="ts-m" d="M110 300Q116 262 104 240Q128 262 126 300ZM140 300Q150 270 146 254Q162 274 156 300ZM232 300Q230 268 242 250Q246 276 248 300ZM264 300Q268 262 284 244Q282 272 280 300Z" />
      </>
    ),
    mote: (
      <g transform="translate(-10 4) scale(0.3)">
        <path className="ts-l" d={LEAF} />
        <path className="ts-line-d" d="M4-1C26-8 48-16 70-23" />
      </g>
    ),
  },
  electric: {
    ground: (
      <>
        <path className="ts-ink" d={`${cloud(60, 52, 1.5)}${cloud(210, 34, 1.4)}${cloud(350, 54, 1.6)}M0 0H400V30H0Z`} />
        <Bolt x={52} y={150} s={2.7} r={10} />
        <Bolt x={350} y={156} s={2.9} r={-8} />
        <Bolt x={126} y={96} s={1.2} r={16} />
        <Bolt x={284} y={92} s={1.1} r={-14} />
        <path className="ts-line-w" d="M52 246 38 268 56 274 44 300M350 258 366 276 346 282 358 300" />
        <path className="ts-m" opacity="0.5" d="M0 300V284Q100 272 200 284T400 282V300Z" />
      </>
    ),
    mote: <path className="ts-l" transform="scale(0.36)" d={BOLT} />,
  },
  psychic: {
    ground: (
      <>
        {[42, 74, 108, 144, 184, 226].map((rad, i) => (
          <path
            key={rad}
            className={i % 2 ? 'ts-ring-l' : 'ts-ring'}
            strokeWidth={7 - i * 0.8}
            opacity={1 - i * 0.12}
            d={ring(200, 160, 96, (_, a) => rad + Math.sin(a * (5 + i) + i) * (4 + i * 1.6), 0.8)}
          />
        ))}
        <path className="ts-m" opacity="0.55" d="M0 300V262Q50 236 92 268T200 276T308 268T400 258V300Z" />
      </>
    ),
    mote: (
      <>
        <path className="ts-l" d="M-13 0Q0-12 13 0Q0 12-13 0Z" />
        <circle className="ts-d" r="4.6" />
        <circle fill="#fff" cx="1.4" cy="-1.4" r="1.4" />
      </>
    ),
  },
  ice: {
    ground: (
      <>
        <Shard x={20} h={210} w={24} r={-6} />
        <Shard x={72} h={140} w={20} r={8} />
        <Shard x={330} h={150} w={20} r={-10} />
        <Shard x={382} h={220} w={26} r={5} />
        <Shard x={116} h={74} w={14} r={14} />
        <Shard x={288} h={80} w={14} r={-16} />
        <path fill="#fff" opacity="0.75" d="M0 300V282Q70 262 140 280T280 280T400 274V300Z" />
      </>
    ),
    mote: <path className="ts-line-w" strokeWidth="2" d="M0-12V12M-10.4-6 10.4 6M-10.4 6 10.4-6M-3-10 0-7 3-10M-3 10 0 7 3 10M-10-2-7-4-8-8M10-2 7-4 8-8M-10 2-7 4-8 8M10 2 7 4 8 8" />,
  },
  fighting: {
    ground: (
      <>
        <path className="ts-d" d={star(200, 155, 18, 330, 130)} />
        <path className="ts-m" d={star(200, 155, 14, 176, 104)} />
        <path className="ts-l" opacity="0.75" d={star(200, 155, 12, 116, 78)} />
        <path className="ts-line-w" strokeWidth="4" d="M14 40 74 82M4 150H62M20 262 78 226M386 40 326 82M396 150H338M380 262 322 226" />
      </>
    ),
    mote: <path fill="#ffe08a" d={star(0, 0, 7, 13, 6)} />,
  },
  poison: {
    ground: (
      <>
        <path className="ts-m" d="M0 0H400V34Q392 56 382 36V92Q372 112 362 92V40Q348 26 334 44V70Q326 84 318 70V32Q290 18 262 30T200 24T132 30V58Q124 74 116 58V36Q98 26 84 42V112Q72 134 60 112V44Q48 30 36 46V70Q26 86 18 68V34H0Z" />
        <path className="ts-d" d="M0 300V250Q60 226 120 252T250 250T400 240V300Z" />
        <path className="ts-m" d="M0 300V276Q80 258 150 276T300 274T400 268V300Z" />
        <g className="ts-l">
          <circle cx="46" cy="246" r="15" /><circle cx="84" cy="262" r="8" /><circle cx="340" cy="240" r="18" /><circle cx="300" cy="260" r="9" /><circle cx="376" cy="262" r="10" />
        </g>
        <path className="ts-line-w" d="M36 242Q38 235 45 235M328 235Q331 227 339 226" />
      </>
    ),
    mote: (
      <>
        <circle className="ts-l" r="10" opacity="0.7" /><circle className="ts-m" cx="9" cy="-10" r="4" /><path className="ts-line-w" d="M-5-2Q-4-6 0-6" />
      </>
    ),
  },
  ground: {
    ground: (
      <>
        <path className="ts-d" d="M0 300V150L22 132H88L112 168V206H280V178L302 148H372L400 170V300Z" />
        <path className="ts-m" d="M0 300V214Q90 184 190 222T400 206V300Z" />
        <path className="ts-l" d="M0 300V258Q120 226 230 262T400 250V300Z" />
        <path className="ts-line-d" strokeWidth="3" d="M60 300 74 276 62 262 82 246M74 276 98 270M310 300 298 278 318 264 306 252M298 278 274 272M4 176H100M290 176H396" />
      </>
    ),
    mote: <path className="ts-l" d="M-9 4-5-7 5-8 10 1 3 8Z" />,
  },
  flying: {
    ground: (
      <>
        <g fill="#fff">
          <path opacity="0.45" d={`${cloud(60, 110, 1)}${cloud(338, 84, 1.1)}`} />
          <path opacity="0.7" d={`${cloud(30, 236, 1.5)}${cloud(372, 226, 1.6)}`} />
          <path opacity="0.9" d={`${cloud(110, 304, 1.5)}${cloud(230, 312, 1.4)}${cloud(330, 306, 1.6)}${cloud(10, 310, 1.4)}`} />
        </g>
        <path className="ts-line-w" strokeWidth="3" d="M20 60H128Q150 60 150 44T132 30T120 42M390 150H292Q272 150 272 134T288 122M0 166H84Q104 166 104 182T90 194" />
      </>
    ),
    mote: (
      <g transform="rotate(-30)">
        <path fill="#fff" opacity="0.92" d="M-13 0Q-4-8 13-3Q4 6-13 0Z" /><path className="ts-line-d" d="M-16 1 8-2" />
      </g>
    ),
  },
  bug: {
    ground: (
      <>
        {[[24, 40], [24, 98], [74, 69], [74, 11], [24, 156], [376, 300], [376, 242], [326, 271], [376, 184], [326, 213], [276, 300], [24, 300], [74, 271], [24, 242], [124, 300], [376, 40], [326, 11]].map(([x, y], i) => (
          <path key={i} className={['ts-m', 'ts-d', 'ts-l'][i % 3]} opacity={0.9 - (i % 4) * 0.13} d={hex(x, y, 31)} />
        ))}
        <path className="ts-line-w" opacity="0.6" d="M400 0 270 70M400 0 330 124M400 0 300 20M300 20Q306 52 270 70M352 12Q354 34 336 38Q344 60 362 66M330 124Q318 88 270 70" />
      </>
    ),
    mote: (
      <>
        <path className="ts-l" opacity="0.85" d="M0 0C-16-16-18 4 0 2C18 4 16-16 0 0ZM0 2C-12 4-10 14 0 5C10 14 12 4 0 2Z" /><path className="ts-line-d" strokeWidth="2" d="M0-6V9M0-6-4-11M0-6 4-11" />
      </>
    ),
  },
  rock: {
    ground: (
      <>
        <path className="ts-d" opacity="0.7" d="M0 300V160L50 96 96 150 150 122 196 190 250 130 306 158 352 88 400 140V300Z" />
        <Boulder x={36} w={70} h={132} /><Boulder x={364} w={74} h={146} /><Boulder x={132} w={50} h={62} /><Boulder x={268} w={52} h={70} /><Boulder x={200} w={40} h={36} />
      </>
    ),
    mote: (
      <>
        <path className="ts-m" d="M-11 3-6-9 6-10 11-1 4 9-6 9Z" /><path className="ts-l" d="M-6-9 6-10 1-1-11 3Z" />
      </>
    ),
  },
  ghost: {
    ground: (
      <>
        <circle className="ts-l" cx="316" cy="70" r="42" opacity="0.4" />
        <path className="ts-ink" d="M22 300V196Q22 162 52 162T82 196V300ZM318 300V210Q318 180 344 180T370 210V300ZM100 300V240H92V226H100V212H114V226H122V240H114V300Z" />
        <path className="ts-line-l" strokeWidth="3" d="M40 200H64M40 214H64M333 214H355M333 228H355" />
        <path className="ts-m" opacity="0.8" d="M0 300V252C40 220 78 276 122 250S190 226 226 256S300 280 332 248S384 236 400 250V300Z" />
        <path className="ts-l" opacity="0.5" d="M0 300V278C50 256 96 296 150 274S250 262 296 284S372 270 400 274V300Z" />
        <path className="ts-ring-l" opacity="0.7" strokeWidth="4" d="M0 120C50 90 84 140 60 160S24 140 48 128M400 150C352 120 316 160 338 182S374 170 358 152" />
      </>
    ),
    mote: (
      <>
        <path fill="#e2d0f7" d="M0 11C-13 11-12-3-3-7Q2-10 1-16C10-9 13 11 0 11Z" /><circle className="ts-ink" cx="-3.4" cy="3" r="2" /><circle className="ts-ink" cx="3.6" cy="3" r="2" />
      </>
    ),
  },
  dragon: {
    ground: (
      <>
        {[0, 1, 2, 3].map((row) => (
          <g key={row} className={row % 2 ? 'ts-m' : 'ts-d'}>
            {Array.from({ length: 10 }, (_, i) => {
              const x = i * 46 - (row % 2) * 23;
              // The scales climb at the edges, leaving the middle clear.
              const y = 312 - (3 - row) * 27 - Math.abs(x - 200) * 0.3;
              return <path key={i} className="ts-scale" d={`M${x - 24} ${r1(y + 130)}V${r1(y + 6)}Q${x - 22} ${r1(y - 20)} ${x} ${r1(y - 40)}Q${x + 22} ${r1(y - 20)} ${x + 24} ${r1(y + 6)}V${r1(y + 130)}Z`} />;
            })}
          </g>
        ))}
        <g className="ts-l">
          <path d="M262-10Q316 48 330 140Q302 60 262-10ZM300-10Q354 48 366 148Q340 60 300-10ZM338-10Q388 44 398 140Q374 56 338-10Z" />
          <path opacity="0.7" d="M20 6Q54 56 58 128Q40 62 20 6ZM52 0Q84 48 86 110Q70 52 52 0Z" />
        </g>
      </>
    ),
    mote: (
      <>
        <path className="ts-l" d="M0 12C-11 8-9-2-2-6Q2-9 0-15C10-10 13 8 0 12Z" /><path fill="#fff" opacity="0.7" d="M0 9C-5 6-3 1 1-3C5 1 5 7 0 9Z" />
      </>
    ),
  },
  dark: {
    ground: (
      <>
        <path fill="#c9b8e8" opacity="0.9" d="M346 24A48 48 0 1 0 376 108A40 40 0 1 1 346 24Z" />
        <path className="ts-m" d="M0 300V190L18 120 34 186 52 146 74 214 98 178 122 244 160 226 200 254 246 228 282 240 300 176 324 220 346 140 366 200 384 128 400 180V300Z" />
        <path className="ts-ink" d="M0 300V240L24 196 44 246 70 214 96 266 140 250 200 276 262 252 304 264 330 214 356 252 380 200 400 240V300Z" />
        <path fill="#ff5a5a" d="M40 268 54 272 44 278ZM74 268 60 272 70 278ZM330 262 342 266 333 271ZM360 262 348 266 357 271Z" />
      </>
    ),
    mote: <path fill="#d9ccf2" transform="scale(0.8)" d={SPARK} />,
  },
  steel: {
    ground: (
      <>
        <g fillRule="evenodd">
          <path className="ts-m" d={`${gear(34, 86, 12, 74)}${ring(34, 86, 32, () => 30)}`} />
          <path className="ts-d" d={`${gear(372, 74, 10, 60)}${ring(372, 74, 32, () => 24)}`} />
          <path className="ts-d" d={`${gear(116, 24, 9, 40)}${ring(116, 24, 24, () => 15)}`} />
          <path className="ts-l" d={`${gear(372, 206, 12, 58)}${ring(372, 206, 32, () => 24)}`} />
        </g>
        <path className="ts-d" d="M0 300V232H120L144 256H256L280 232H400V300Z" />
        <path className="ts-m" d="M0 300V244H114L138 268H262L286 244H400V300Z" />
        <path className="ts-line-w" d="M0 244H114L138 268H262L286 244H400" />
        <g className="ts-l"><circle cx="20" cy="272" r="6" /><circle cx="62" cy="272" r="6" /><circle cx="104" cy="272" r="6" /><circle cx="296" cy="272" r="6" /><circle cx="338" cy="272" r="6" /><circle cx="380" cy="272" r="6" /></g>
      </>
    ),
    mote: <path className="ts-l" fillRule="evenodd" d={`${hex(0, 0, 11)}${ring(0, 0, 16, () => 5)}`} />,
  },
  fairy: {
    ground: (
      <>
        <g fill="none" strokeWidth="13" opacity="0.7">
          <path stroke="#ffb3c7" d="M-10 260A210 210 0 0 1 410 260" /><path stroke="#ffe39a" d="M4 260A196 196 0 0 1 396 260" /><path stroke="#a8e6cf" d="M18 260A182 182 0 0 1 382 260" /><path stroke="#a9cdfb" d="M32 260A168 168 0 0 1 368 260" />
        </g>
        <path className="ts-m" d="M0 300V230Q80 196 170 246T400 220V300Z" />
        <path className="ts-l" d="M0 300V266Q110 236 210 272T400 256V300Z" />
        <g fill="#fff"><path transform="translate(40 252) scale(1.5)" d={HEART} /><path transform="translate(92 276)" d={HEART} /><path transform="translate(356 246) scale(1.6)" d={HEART} /><path transform="translate(306 276)" d={HEART} /></g>
      </>
    ),
    mote: <path fill="#fff" opacity="0.95" d={SPARK} />,
  },
  normal: {
    ground: (
      <>
        <path className="ts-m" opacity="0.5" d={star(200, 150, 16, 330, 60)} />
        <circle className="ts-l" cx="200" cy="150" r="96" opacity="0.35" />
        <path className="ts-d" d="M0 300V226Q90 188 190 232T400 214V300Z" />
        <path className="ts-m" d="M0 300V262Q110 232 220 266T400 252V300Z" />
      </>
    ),
    mote: (
      <g className="ts-l">
        <ellipse cy="4" rx="7" ry="6" /><circle cx="-9" cy="-3" r="3" /><circle cx="-3.4" cy="-8" r="3" /><circle cx="3.4" cy="-8" r="3" /><circle cx="9" cy="-3" r="3" />
      </g>
    ),
  },
};

/** Third pass, drawn over the ground in the same colours. */
const DETAIL: Record<PokemonType, ReactNode> = {
  fire: (
    <>
      {/* Heat haze above, and a vein up the heart of each tongue. */}
      <Fine o={0.3} d={[30, 74, 118, 282, 326, 370].map((x) => `M${x} 128q9-12 0-24t0-24t0-24t0-24`).join('')} />
      <Fine o={0.75} d={[[20, 110], [66, 74], [130, 48], [250, 46], [312, 70], [384, 118]].map(([x, h]) => `M${x} 296q-9 ${-h * 0.4} 3 ${-h * 0.8}M${x + 9} 296q-2 ${-h * 0.3} 4 ${-h * 0.5}M${x - 9} 296q-6 ${-h * 0.25} -1 ${-h * 0.42}`).join('')} />
      <Fine dark o={0.35} d={[[8, 214], [66, 146], [334, 156], [390, 222]].map(([x, h]) => `M${x - 14} ${300 - h * 0.45}q2 ${-h * 0.2} 14 ${-h * 0.36}M${x + 16} ${300 - h * 0.4}q4 ${-h * 0.14} -4 ${-h * 0.26}`).join('')} />
      <Specks fill="#ffd95a" d={specks(46, 3, 20, 240, 1.7)} />
    </>
  ),
  water: (
    <>
      <Fine o={0.55} d={strokes(26, 5, 226, 292, 22, 0, 0).replace(/q[^M]+/g, 'q5-4 10 0t10 0')} />
      <Fine o={0.35} d={`${wave(190, 26, 190, 26)}${wave(204, 20, 190, 34)}${wave(238, 22, 160, -22)}`} />
      <Fine o={0.4} d="M20 0Q42 60 10 128M58 0Q76 44 56 96M350 0Q328 52 356 118M386 0Q370 40 388 84" dash="14 7" />
      <Specks d={specks(48, 8, 40, 200, 1.5)} />
    </>
  ),
  grass: (
    <>
      <Fine o={0.6} d={strokes(54, 2, 268, 300, 5, -24, 2)} />
      <Fine dark o={0.5} d={strokes(30, 9, 246, 292, -5, -18, 2)} />
      <Fine o={0.55} d="M0 96Q40 92 46 66T72 52Q84 54 78 64T66 62M400 88Q362 86 356 60T328 48Q316 50 322 60T334 58M14 210Q48 204 62 180M386 202Q352 198 338 172" />
      <Fine o={0.35} d="M0 236Q60 216 120 222M280 222Q340 212 400 232M0 250Q60 230 130 236M270 236Q340 226 400 246" />
      <Specks d={specks(40, 4, 20, 290, 1.5)} />
    </>
  ),
  electric: (
    <>
      <Fine w={1.5} o={0.85} d={`${filament(18, 60, 2)}${filament(96, 58, 7)}${filament(300, 56, 4)}${filament(392, 60, 9)}`} />
      <Fine o={0.4} d="M10 40q12-14 28-6q10-16 30-4M150 30q14-14 30-4q14-12 30 0M300 40q12-14 28-6q12-14 30-2" />
      <Fine o={0.5} d={spray(26, 6, (a, b, c) => { const x = a < 0.5 ? a * 230 : 170 + a * 230; const y = 110 + b * 180; const k = 3 + c * 3; return `M${r1(x - k)} ${r1(y)}h${r1(k * 2)}M${r1(x)} ${r1(y - k)}v${r1(k * 2)}`; })} />
      <Specks fill="#fff6c2" d={specks(38, 11, 70, 290, 1.6)} />
    </>
  ),
  psychic: (
    <>
      {[58, 91, 126, 164, 205].map((rad, i) => <Fine key={rad} o={0.6} dash={i % 2 ? '2 7' : '16 6'} d={ring(200, 160, 72, (_, a) => rad + Math.sin(a * (5 + i) + i) * (4 + i * 1.4), 0.8)} />)}
      <Fine o={0.4} d={rays(200, 160, 40, 176, 262, 3)} />
      <Fine o={0.5} d="M34 214a10 10 0 1 1 10 10a16 16 0 1 1 -16 -16M356 220a10 10 0 1 0 -10 10a16 16 0 1 0 16-16" />
      <Specks d={specks(44, 6, 10, 290, 1.6)} />
    </>
  ),
  ice: (
    <>
      {/* Facet lines down the crystals, frost ferns creeping in from the corners. */}
      <Fine o={0.75} d="M8 286 2 150M30 288 26 124M12 230 26 214M64 292 74 196M80 292 92 190M66 240 84 226M320 292 312 180M338 292 326 176M316 236 336 222M372 288 386 120M394 288 398 130M376 220 394 204" />
      <Fine o={0.5} d={[[0, 0, 1], [400, 0, -1]].map(([x, y, k]) => [0, 1, 2, 3, 4, 5].map((i) => `M${x + k * i * 13} ${y + i * 9}l${k * 4} 17M${x + k * i * 13} ${y + i * 9}l${k * 20} ${-2}`).join('') + `M${x} ${y}l${k * 84} 58`).join('')} />
      <Fine dark o={0.25} d={strokes(20, 7, 280, 298, 22, -2, 0)} />
      <Specks d={specks(70, 5, 10, 292, 1.8)} o={0.85} />
    </>
  ),
  fighting: (
    <>
      <Fine o={0.5} d={rays(200, 155, 64, 186, 300, 5)} />
      <Fine dark o={0.4} d={rays(200, 155, 42, 112, 176, 8)} />
      {/* Halftone, fading in from the corners the way a comic panel shades. */}
      <path className="ts-ink" opacity="0.4" d={[[0, 0, 1, 1], [400, 0, -1, 1], [0, 300, 1, -1], [400, 300, -1, -1]].map(([x, y, kx, ky]) => Array.from({ length: 36 }, (_, i) => { const c = i % 6; const q = Math.floor(i / 6); const size = 3.6 - (c + q) * 0.42; return size > 0.4 ? dot(x + kx * (5 + c * 11 + (q % 2) * 5), y + ky * (5 + q * 10), size) : ''; }).join('')).join('')} />
      <Specks fill="#fff0b8" d={specks(26, 2, 20, 280, 1.6)} />
    </>
  ),
  poison: (
    <>
      <Fine o={0.7} d="M54 60V104M78 40V52M122 38V54M24 44V64M322 40V62M352 42V88M388 40V48M200 14V22" />
      <Fine o={0.5} d="M20 280q14-9 28 0t28 0M150 288q14-8 28 0t28 0M246 284q14-9 28 0t28 0M330 286q12-8 24 0t24 0" />
      <Fine o={0.4} d="M8 236q-8-14 4-26t0-28M392 226q8-14-4-26t0-28M112 236q-6-10 3-19t0-20" />
      <Fine o={0.65} w={1.1} d={spray(26, 3, (a, b, c) => { const x = a < 0.5 ? a * 220 : 180 + a * 220; return dot(x, 120 + b * 140, 2 + c * 4); })} />
      <Specks d={specks(36, 9, 60, 292, 1.5)} />
    </>
  ),
  ground: (
    <>
      <Fine dark o={0.55} d="M4 158H104M2 190H112M290 160H396M286 190H398M16 144H92M300 156H380" dash="26 5 9 4" />
      <Fine o={0.45} d={[222, 232, 243].map((y, i) => `M0 ${y - 2}Q90 ${y - 32 + i * 3} 190 ${y + 8}T400 ${y - 8}`).join('')} dash="44 8" />
      <Fine dark o={0.4} d={strokes(34, 6, 264, 296, 15, -1, 1)} />
      <Fine o={0.45} d="M26 128v-13m0 6q-7 0-7-6m7 9q6 0 6-7M352 144v-13m0 6q-7 0-7-6m7 9q6 0 6-7" w={2} />
      <Specks d={specks(64, 4, 206, 296, 1.7)} o={0.6} />
    </>
  ),
  flying: (
    <>
      <Fine o={0.8} d="M6 222q8-14 22-8M34 206q12-14 26-2M346 216q8-14 22-8M374 198q12-12 24 0M44 100q8-10 18-3M326 72q10-12 22-3" />
      <Fine dark o={0.28} d="M84 292q8-13 22-7q8-12 24-3M208 296q8-12 22-6q8-12 22-3M308 290q8-13 22-7q8-12 24-3" />
      <Fine o={0.45} d="M0 30H70M90 30H110M300 24H382M150 18H230M0 196H44M356 176H400M330 190H346" />
      <Fine w={2} o={0.8} d="M128 74q6-7 11 0q5-7 11 0M154 90q5-5 8 0q4-5 8 0M262 62q6-7 11 0q5-7 11 0" />
      <Specks d={specks(30, 3, 10, 260, 1.3)} />
    </>
  ),
  bug: (
    <>
      <Fine o={0.6} d={[[24, 40], [74, 69], [24, 98], [376, 242], [326, 271], [376, 184], [24, 300], [74, 271]].map(([x, y]) => hex(x, y, 23) + hex(x, y, 14)).join('')} />
      <Fine o={0.55} w={1} d="M400 0 288 12M400 0 312 56M400 0 352 92M318 16Q326 40 300 56M336 14Q342 36 322 48Q334 66 344 78M372 8Q372 24 356 28Q360 42 374 46M384 6Q386 16 374 18" />
      <Fine o={0.6} dash="1.5 6" w={2} d="M96 118q26-26 44 0t44-8M250 98q22 26 44 4t30 18" />
      <Fine dark o={0.45} d={strokes(26, 5, 280, 300, 4, -20, 2)} />
      <Specks d={specks(34, 8, 20, 280, 1.5)} />
    </>
  ),
  rock: (
    <>
      <Fine dark o={0.6} d="M20 176 34 206 24 226 40 252M34 206 52 214M352 162 340 196 356 220 344 250M340 196 322 206M120 246 128 268 118 284M276 238 268 262 280 280M196 270 202 286" />
      <Fine dark o={0.35} d="M70 238l14-10M74 248l16-12M78 258l16-12M404 232l-16-10M400 246l-18-12M398 260l-18-12M160 268l10-8M162 278l12-9M300 262l10-8M304 274l12-9" />
      <Fine o={0.45} d="M50 96 58 124 48 140M250 130 258 150M352 88 344 112 354 132M306 158 312 176M150 122 146 144" />
      <Specks d={specks(58, 7, 150, 296, 1.7)} o={0.55} />
    </>
  ),
  ghost: (
    <>
      <Fine o={0.6} d="M44 178q8-6 16 0M46 226h12M44 240l6-6 6 6M336 196q8-6 16 0M338 242h12M30 262l4-14 4 14M346 268l4-12 4 12M104 232h14" />
      <Fine o={0.5} d="M306 58a7 7 0 1 0 1 0M330 78a5 5 0 1 0 1 0M322 50a3 3 0 1 0 1 0" />
      <Fine o={0.5} d="M8 262q18-16 34 0t30-4q10-8 4-14t-10 2M150 262q18-14 34 0t28-4M326 262q-18-16-34 0t-30-4q-10-8-4-14t10 2" />
      <Fine o={0.28} d={[18, 40, 360, 384].map((x) => `M${x} 0q8 24 0 48t0 48t0 40`).join('')} dash="9 9" />
      <Fine dark o={0.6} d={strokes(30, 5, 286, 300, 3, -15, 2)} />
      <Specks d={specks(46, 2, 8, 230, 1.4)} />
    </>
  ),
  dragon: (
    <>
      {/* A ridge up every scale, and coils of loose energy above them. */}
      <Fine o={0.5} d={[0, 1, 2, 3].map((row) => Array.from({ length: 10 }, (_, i) => { const x = i * 46 - (row % 2) * 23; const y = 312 - (3 - row) * 27 - Math.abs(x - 200) * 0.3; return `M${x} ${r1(y - 28)}V${r1(y - 4)}M${x - 8} ${r1(y - 18)}l3 11M${x + 8} ${r1(y - 18)}l-3 11`; }).join('')).join('')} />
      <Fine o={0.5} d="M284 4Q328 62 336 128M322 2Q366 62 374 136M360 2Q396 48 400 100M34 10Q60 56 66 114M66 4Q88 50 92 96" />
      <Fine o={0.45} d="M96 60q18-22 38-6t-4 30q-18 6-16-12M250 40q-18-20-34-4t6 26q16 4 13-11" dash="22 5" />
      <Specks d={specks(44, 6, 10, 200, 1.6)} />
    </>
  ),
  dark: (
    <>
      <Fine o={0.35} d="M338 40a6 6 0 1 0 1 0M330 68a4 4 0 1 0 1 0M346 96a5 5 0 1 0 1 0" />
      {/* Bare branches on the near ridge, contour hatching on the far one. */}
      <Fine dark w={2} o={0.95} d="M24 200V160M24 184l-11-13M24 176l11-14M13 171l-6-1M35 162l5-7M380 204V162M380 186l-11-12M380 178l12-15M369 174l-6-2M70 218V188M70 206l-9-9M70 200l8-9M330 218V190M330 207l-8-8M330 201l9-9" />
      <Fine o={0.28} d="M8 176l8-40M18 200l6-46M84 214l12-24M352 214l-4-46M392 192l-6-46M304 214l-4-24M52 184v-22" />
      <Fine o={0.3} d="M0 60q50-12 90 2t80-4M230 26q36-10 70 0M0 74q34-8 62 0" />
      <Specks d={specks(90, 3, 6, 200, 1.3)} o={0.8} />
    </>
  ),
  steel: (
    <>
      <Fine o={0.6} d={`${ring(34, 86, 48, () => 46)}${ring(34, 86, 48, () => 53)}${ring(372, 206, 40, () => 37)}${ring(372, 206, 40, () => 43)}${ring(372, 74, 40, () => 38)}${ring(116, 24, 32, () => 24)}`} />
      <Fine dark o={0.55} d={`${rays(34, 86, 8, 22, 58, 1)}${rays(372, 206, 8, 18, 52, 2)}M16 272h8M58 268v8M100 272h8M292 272h8M338 268v8M376 272h8`} w={1.6} />
      <Fine o={0.35} d={strokes(44, 8, 250, 298, 34, 0, 0)} />
      <Fine dark o={0.5} d="M84 244V300M316 244V300M200 268V300M0 288H400" />
      <Fine o={0.35} d="M170 0V34H210V52M250 0V26H286V60M150 96H132V120" />
      <Specks d={specks(30, 4, 10, 240, 1.2)} />
    </>
  ),
  fairy: (
    <>
      <Fine o={0.85} dash="1.5 8" w={2.4} d="M-24 260A224 224 0 0 1 424 260M46 260A154 154 0 0 1 354 260" />
      <Fine o={0.5} d="M4 238q12-13 24-1t-6 13t-5-10M376 230q-12-13-24-1t6 13t5-10M150 262q9-10 18-1t-5 9t-3-7" />
      <Fine o={0.45} d="M0 246Q80 212 170 262M240 252Q320 232 400 236M0 282Q110 252 210 288T400 272" dash="30 6" />
      {/* Flowers in the grass: five petals and an eye. */}
      <path fill="#fff" opacity="0.8" d={[[18, 284], [64, 246], [128, 286], [276, 288], [334, 268], [384, 286]].map(([x, y]) => [0, 1, 2, 3, 4].map((i) => dot(x + Math.cos(i * 1.257) * 4, y + Math.sin(i * 1.257) * 4, 2.2)).join('')).join('')} />
      <Specks d={specks(60, 5, 8, 230, 1.7)} o={0.85} />
    </>
  ),
  normal: (
    <>
      <Fine o={0.55} dash="3 8" d={ring(200, 150, 80, () => 108)} />
      <Fine o={0.35} dash="18 7" d={ring(200, 150, 80, () => 126)} />
      <Fine o={0.3} d={rays(200, 150, 48, 140, 240, 4)} />
      <Fine o={0.45} d={strokes(48, 3, 250, 298, 4, -13, 2)} />
      <Fine dark o={0.4} d="M0 240Q90 202 190 246M0 274Q110 244 220 278T400 264" dash="34 6" />
      <Specks d={specks(38, 6, 10, 290, 1.5)} />
    </>
  ),
};

/** Where motes hang: x, y, scale, turn. Clear of the middle, where the sprite is. */
const SPOTS_A = [[96, 62, 1.4, -14], [52, 128, 1, 20], [150, 30, 0.9, 8], [306, 128, 1.1, -8], [246, 34, 1, 24]] as const;
const SPOTS_B = [[318, 52, 1.5, 12], [362, 116, 1.1, -18], [276, 84, 0.9, 6], [118, 112, 1, -10]] as const;

const tint = (t: PokemonType) => ({ ['--c' as string]: `var(--type-${t})` }) as CSSProperties;
const motes = (t: PokemonType, spots: typeof SPOTS_A | typeof SPOTS_B) => (
  <g style={tint(t)}>
    {spots.map(([x, y, s, r]) => <g key={x} transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>{SCENES[t].mote}</g>)}
  </g>
);

/**
 * The same scenes as a frieze, for rows far wider than they are tall.
 *
 * Each type's scene is laid beside its mirror image, so it repeats without a
 * seam at any width. They are patterns, drawn once per page here and referred
 * to by every row, which costs a row three elements rather than two hundred.
 * The motes repeat on their own, shorter period, so the eye finds no tile.
 */
export function WideSceneDefs({ types }: { types: readonly string[] }) {
  return (
    <svg className="ts ws-defs" width="0" height="0" aria-hidden="true" focusable="false">
      {(types as PokemonType[]).map((t) => (
        <g key={t} style={tint(t)}>
          <pattern id={`ws-${t}`} patternUnits="userSpaceOnUse" width="800" height="300">
            {['', 'translate(800 0) scale(-1 1)'].map((flip) => (
              <g key={flip} transform={flip || undefined}><svg width="400" height="300" viewBox="0 0 400 300">{SCENES[t].ground}{DETAIL[t]}</svg></g>
            ))}
          </pattern>
          <pattern id={`ws-air-${t}`} patternUnits="userSpaceOnUse" width="530" height="300">
            {([[60, 130, 1.1, -14], [168, 84, 0.8, 20], [262, 150, 0.9, 8], [350, 92, 1.2, -8], [468, 128, 0.7, 24]] as const).map(([x, y, s, r]) => (
              <g key={x} transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>{SCENES[t].mote}</g>
            ))}
          </pattern>
        </g>
      ))}
    </svg>
  );
}

/** One row's strip of the frieze; needs `WideSceneDefs` on the page for its types. */
export const WideScene = memo(function WideScene({ types }: { types: readonly string[] }) {
  return (
    <span className={`ts ws${types[1] ? ' is-dual' : ''}`} data-scene={types.join('/')} aria-hidden="true">
      {types.map((t, i) => (
        // From y 50: the sky above that is empty, and a row is short.
        <svg key={t} className={`ts-ground${i ? ' is-second' : ''}`} viewBox="0 50 4800 250" preserveAspectRatio="xMinYMax slice" focusable="false">
          <rect width="4800" height="300" fill={`url(#ws-${t})`} />
          <rect width="4800" height="300" fill={`url(#ws-air-${t})`} />
        </svg>
      ))}
      <span className="ws-mark">{types.map((t) => <img key={t} src={typeIconUrl(t)} alt="" loading="lazy" />)}</span>
    </span>
  );
});

export const TypeScene = memo(function TypeScene({ types }: { types: readonly string[] }) {
  const [t1, t2] = types as PokemonType[];
  const svg = { viewBox: '0 0 400 300', preserveAspectRatio: 'xMidYMax slice', focusable: false };
  return (
    <span className={`ts${t2 ? ' is-dual' : ''}`} data-scene={types.join('/')} aria-hidden="true">
      <svg {...svg} className="ts-ground" style={tint(t1)}>{SCENES[t1].ground}{DETAIL[t1]}</svg>
      {t2 && <svg {...svg} className="ts-ground is-second" style={tint(t2)}>{SCENES[t2].ground}{DETAIL[t2]}</svg>}
      <svg {...svg} className="ts-air">
        {motes(t1, SPOTS_A)}
        {motes(t2 ?? t1, SPOTS_B)}
      </svg>
    </span>
  );
});
