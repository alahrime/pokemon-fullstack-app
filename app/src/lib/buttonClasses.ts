import { useState, type AnimationEvent } from 'react';

/**
 * The commit family: every button that puts a Pokémon somewhere.
 *
 * A typed class map in the shape of `cva`, without the dependency. Three
 * intents share one anatomy so they read as one family wherever a pick is
 * committed — the add-Pokémon modal's foot, the roster form's CP step, the
 * empty slots on Team builder, a challenge team, a tournament roster, the
 * matrix's "+":
 *
 * - `commit`    — the primary act. `.btn-primary` fill, HUD chrome over it.
 * - `secondary` — its partner (Cancel). Same box model, so the two sit on one
 *                 baseline at one height; a hairline instead of a fill.
 * - `dock`      — an empty slot waiting for a Pokémon. Dashed frame, a plus
 *                 tile that turns a quarter and locks on approach.
 *
 * Paint that needs gradients or pseudo-elements (`.btn-commit`, `.btn-dock`,
 * `.btn-fx`) lives in components.css; this file wires *state* with utilities,
 * which sit in a later layer and so win over the component defaults.
 *
 * Every class here is a whole string literal. Tailwind's scanner reads the
 * source as text, so a class assembled by interpolation — or glued directly to an interpolation
 * — is never generated.
 */

export type ButtonIntent = 'commit' | 'secondary' | 'dock';
export type ButtonSize = 'sm' | 'md' | 'icon' | 'slot' | 'bay';

/**
 * Shared by every intent. `group/btn` lets the chrome inside (`.btn-fx`, the
 * dock's mark) answer the button's hover, focus, disabled and armed states.
 */
const BASE =
  'btn group/btn relative isolate select-none ' +
  'transition-[background-color,background-position,color,border-color,box-shadow,outline-color,translate,scale,filter] duration-(--dur-2) ease-out ' +
  // Pressed: crisp and fast going down, the longer ease coming back. v4's
  // translate/scale are their own properties, so `.btn:active`'s transform is
  // switched off here or the two would stack into a double dip.
  'enabled:active:transform-none enabled:active:translate-y-px enabled:active:scale-[0.97] enabled:active:brightness-95 enabled:active:duration-[40ms] ' +
  // The outline is drawn inside: clip-path clips anything painted outside the
  // box, which is why a ring at the default +2px offset never showed on a
  // chamfered button. 4px in also lands its corners inside the 9px cut, so the
  // ring reads as part of the chamfer rather than a rectangle over it.
  'focus-visible:outline-2 focus-visible:-outline-offset-4 ' +
  'motion-reduce:transition-none';

const INTENT = {
  commit:
    'btn-primary btn-commit uppercase tracking-[0.06em] ' +
    // On the accent fill the ring is the fill's own text colour, so its
    // contrast against the fill is the label's — AA by the theme generator.
    // The ring replaces the plate's shadow on the filled intents only.
    'focus-visible:shadow-none focus-visible:outline-(--color-on-accent) ' +
    // Disabled is a hatched, outlined plate rather than a 40% ghost: the label
    // stays legible (muted text, not faded text) and the hatch says "offline".
    'disabled:opacity-100 disabled:cursor-not-allowed disabled:text-(--text-muted) ' +
    'disabled:bg-[repeating-linear-gradient(135deg,color-mix(in_srgb,var(--color-text)_7%,transparent)_0_5px,transparent_5px_10px)] ' +
    'disabled:[box-shadow:inset_0_0_0_1px_var(--rule-strong)] ' +
    'aria-disabled:cursor-not-allowed aria-disabled:text-(--text-muted) ' +
    'aria-disabled:bg-[repeating-linear-gradient(135deg,color-mix(in_srgb,var(--color-text)_7%,transparent)_0_5px,transparent_5px_10px)] ' +
    // Armed: one pulse the moment it becomes available. Never idles.
    'data-armed:animate-[commit-arm_var(--dur-5)_var(--ease-out)_1]',
  secondary:
    'btn-secondary btn-commit-alt uppercase tracking-[0.06em] ' +
    // This intent's hairline *is* an inset shadow. Focus used to replace it
    // (a reset here, and futuristic.css's global .btn:focus-visible glow,
    // which the chamfer clips to nothing), so the button read as shrinking
    // into its ring. Re-stated as a utility, which outranks both layers.
    'focus-visible:shadow-[inset_0_0_0_1px_var(--rule-strong)] focus-visible:outline-(--focus-ring) ' +
    'enabled:hover:text-(--color-accent) ' +
    'disabled:opacity-60 disabled:cursor-not-allowed',
  dock:
    'btn-dock ' +
    'focus-visible:shadow-none focus-visible:outline-(--focus-ring) ' +
    'enabled:hover:text-(--color-accent) focus-visible:text-(--color-accent) ' +
    'disabled:opacity-60 disabled:cursor-not-allowed',
} as const satisfies Record<ButtonIntent, string>;

const SIZE = {
  // 34px: the add modal's foot is budgeted at 51px (MODAL_LIST_H depends on
  // it), which is 8 + 34 + 8 and its 1px rule.
  sm: 'min-h-[34px] px-4 py-0 text-xs shrink-0 whitespace-nowrap',
  md: 'min-h-10 px-5 py-0 text-sm',
  icon: 'size-8 min-w-8 p-0 text-base [--chamfer:6px]',
  // Fills its slot: the slot is the target.
  slot: 'w-full min-h-[46px] px-3 py-2 text-sm',
  // Is the slot: the slot's own rule (`.team-slot.is-empty`) sizes it, so no
  // box utilities here to outrank it.
  bay: 'w-full',
} as const satisfies Record<ButtonSize, string>;

export interface ButtonClassOptions {
  intent?: ButtonIntent;
  size?: ButtonSize;
  /** Stretch to the container's width. */
  block?: boolean;
  /** The 9px corner cut (the `chamfer` utility). Off for a button that fills a
      container which is already cut, where a second clip would only eat its frame. */
  chamfer?: boolean;
  className?: string;
}

/** Class string for a button in the commit family. */
export function buttonClasses({ intent = 'commit', size = 'md', block = false, chamfer = true, className }: ButtonClassOptions = {}): string {
  return [BASE, chamfer ? 'chamfer' : '', INTENT[intent], SIZE[size], block ? 'w-full' : '', className ?? ''].filter(Boolean).join(' ');
}

/**
 * The plus tile inside a dock. On approach or focus it spins a quarter turn on
 * a spring and its frame locks solid. A plus is symmetric under a quarter turn,
 * so the turn is visible only *while* it moves and the tile comes to rest as
 * the same plus, locked — under reduced motion (durations collapse to 1ms in
 * tokens.css) that is exactly what is left: the lock, and no spin.
 */
export const DOCK_MARK =
  'dock-mark grid place-items-center chamfer [--chamfer:6px] leading-none ' +
  'transition-[rotate,background-color,box-shadow,color] duration-(--dur-4) ease-spring ' +
  'group-enabled/btn:group-hover/btn:rotate-90 group-focus-visible/btn:rotate-90 ' +
  'motion-reduce:transition-none';

/**
 * The reticle and rail layer inside a commit button. The paint is in
 * components.css; the state is two custom properties set here, which the
 * component rule turns into an inset and an opacity it transitions:
 * `--rk` is how far the corner brackets sit in from the edge, `--rail` how
 * much of the foot rail is lit.
 */
export const BTN_FX =
  'btn-fx [--rk:7px] [--ro:0] [--rail:0.25] ' +
  'group-enabled/btn:group-hover/btn:[--rk:3px] group-enabled/btn:group-hover/btn:[--ro:1] group-enabled/btn:group-hover/btn:[--rail:1] ' +
  'group-focus-visible/btn:[--rk:3px] group-focus-visible/btn:[--ro:1] group-focus-visible/btn:[--rail:1] ' +
  'group-disabled/btn:[--rail:0] ' +
  'group-data-armed/btn:animate-[commit-lock_var(--dur-5)_var(--ease-out)_1]';

/**
 * True for one pulse after `ready` turns true — the moment a commit button
 * becomes available — and false otherwise. Not on mount: a button that opens
 * enabled has nothing to announce.
 *
 * Derived during render (the "adjust state when a prop changes" pattern), not
 * in an effect, so the attribute lands in the same commit as the enable and
 * the pulse starts on the frame the button lights. It clears on the
 * button's own `animationend`; reduced motion shortens the animation to 1ms
 * (tokens.css) rather than removing it, so that still fires.
 */
export function useArmed(ready: boolean): {
  'data-armed': '' | undefined;
  onAnimationEnd: (e: AnimationEvent<HTMLElement>) => void;
} {
  const [prev, setPrev] = useState(ready);
  const [armed, setArmed] = useState(false);
  if (ready !== prev) {
    setPrev(ready);
    setArmed(ready);
  }
  return {
    'data-armed': armed ? '' : undefined,
    onAnimationEnd: (e) => {
      // The chrome inside runs its own animation; only the button's ends the pulse.
      if (e.target === e.currentTarget) setArmed(false);
    },
  };
}
