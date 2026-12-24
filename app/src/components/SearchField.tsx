import { useRef, type ButtonHTMLAttributes, type ChangeEvent, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';

/* ── SearchField: the powered-up field, for every plain search ─────────────
   SpeciesSearch's field locks on when it is entered — reticle brackets close
   on the two square corners, a rail draws along the foot, one scan pass — and
   the app's other free-text filters (moves, trainers, players, conversations,
   cores) were plain `.input`s beside it. This is that field as a primitive.

   It reuses, rather than restates, the species field's parts: `.search-fx`
   owns the rail/reticle/scan drawing and the `search-scan` keyframes, and
   `.nav-search-glyph` the glyph's placement off `--field-h` / `--field-pad`.
   Only the *states* are new, written as `group-focus-within/sf:` utilities
   here so the species rules in components.css are untouched.

   Shape: the outline is a box around a borderless input, not the input
   itself, so a trailing count, clear button and flush action can sit inside
   one machined part. The box lights through `has-[input:focus-visible]:`
   — the focus ring moves to the box, inset because the chamfer clips anything
   drawn outside it. Sizes are the species field's own (40px, 34px inset), so
   the two read as one control at one height. */

export interface SearchFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'className' | 'size'> {
  value: string;
  /** Called with the new text on every edit, on Escape and on the clear button. */
  onValueChange: (value: string) => void;
  /** Show a clear button while there is text. Default true. */
  clearable?: boolean;
  /** Accessible name of the clear button. */
  clearLabel?: string;
  /** A short readout sitting inside the field's right edge, e.g. a match count. Announced politely. */
  count?: ReactNode;
  /** A control that sits flush against the field's right edge — see SearchSubmit. */
  action?: ReactNode;
  /** Classes for the outer wrapper (layout: width, flex). */
  className?: string;
}

const WRAP = [
  'search-field group/sf relative isolate flex min-w-0 items-stretch',
  // The species field's geometry, so both measure the same.
  '[--field-h:40px] [--field-pad:34px] [--field-glyph:13px]',
  // --fx is the field's colour (the complement spot where a screen sets one),
  // --fx-ink the same hue pulled toward the text colour so it holds AA as text.
  '[--fx:var(--spot,var(--color-accent))] [--fx-ink:color-mix(in_oklab,var(--fx)_40%,var(--color-text))]',
].join(' ');

/* `.search-fx` draws in the resting state; these are its lit states. */
const FX = [
  'search-fx',
  'group-focus-within/sf:[background-size:100%_2px]',
  'group-focus-within/sf:before:inset-[-4px] group-focus-within/sf:before:opacity-100',
  'group-focus-within/sf:after:animate-[search-scan_var(--dur-5)_var(--ease-out)_1]',
  'motion-reduce:after:hidden',
].join(' ');

const GLYPH = 'nav-search-glyph z-[1] group-focus-within/sf:text-(--fx)';

const BOX = [
  'chamfer relative flex h-(--field-h) min-w-0 flex-1 items-center gap-1 pr-1',
  'border border-(--rule-strong) bg-[color-mix(in_srgb,var(--color-text)_4%,var(--surface-2))]',
  'transition-[border-color,background-color,box-shadow] duration-(--dur-2) ease-(--ease-out)',
  // Hairline brightens on approach, then locks on.
  'hover:border-[color-mix(in_srgb,var(--fx)_50%,var(--rule-strong))]',
  'has-[input:focus-visible]:border-(--fx)',
  'has-[input:focus-visible]:bg-[color-mix(in_srgb,var(--fx)_7%,var(--surface-2))]',
  'has-[input:focus-visible]:shadow-[inset_0_0_0_1px_var(--fx),inset_0_0_18px_-8px_color-mix(in_srgb,var(--fx)_60%,transparent)]',
  // With a flush action the box gives up its bottom-right cut to the button.
  'group-has-[[data-sf-action]]/sf:[--chamfer-br:0px] group-has-[[data-sf-action]]/sf:border-r-0',
].join(' ');

const INPUT = [
  'peer h-full min-w-0 flex-1 bg-transparent pl-(--field-pad) pr-2',
  'font-[inherit] text-md text-ink caret-(--fx) placeholder:text-(--text-faint)',
  // The box carries the focus ring; a second outline inside it would double up.
  'outline-none focus-visible:outline-none focus-visible:shadow-none',
  // type="search" draws its own clear cross in WebKit; ours replaces it.
  '[&::-webkit-search-cancel-button]:appearance-none',
].join(' ');

const COUNT = [
  'shrink-0 px-1 font-mono text-2xs uppercase tracking-[0.12em] tabular-nums text-(--text-faint)',
  'transition-colors duration-(--dur-2) group-focus-within/sf:text-(--fx-ink)',
].join(' ');

const CLEAR = [
  'grid size-7 shrink-0 cursor-pointer place-items-center chamfer [--chamfer:5px]',
  'font-mono text-sm leading-none text-(--text-faint)',
  'transition-[opacity,scale,color,background-color] duration-(--dur-2) ease-(--ease-out)',
  'starting:scale-50 starting:opacity-0',
  'hover:bg-[color-mix(in_srgb,var(--fx)_16%,transparent)] hover:text-(--fx-ink)',
  'focus-visible:bg-[color-mix(in_srgb,var(--fx)_16%,transparent)] focus-visible:text-(--fx-ink) focus-visible:outline-none',
  'active:scale-90 motion-reduce:transition-none',
].join(' ');

export function SearchField({
  value,
  onValueChange,
  onChange,
  onKeyDown,
  clearable = true,
  clearLabel = 'Clear search',
  count,
  action,
  className,
  ...input
}: SearchFieldProps) {
  const ref = useRef<HTMLInputElement>(null);
  const clear = () => {
    onValueChange('');
    ref.current?.focus();
  };
  return (
    <div className={WRAP + (className ? ' ' + className : '')}>
      <span className={FX} aria-hidden="true" />
      <span className={GLYPH} aria-hidden="true">
        ⌕
      </span>
      <div className={BOX}>
        <input
          ref={ref}
          {...input}
          className={INPUT}
          value={value}
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            onChange?.(e);
            onValueChange(e.target.value);
          }}
          onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
            onKeyDown?.(e);
            // Escape empties the field first; only an already-empty field lets
            // it through, so clearing a filter inside a dialog does not close it.
            // Not mid-composition: there Escape cancels the IME candidate.
            if (!e.defaultPrevented && !e.nativeEvent.isComposing && e.key === 'Escape' && value) {
              e.preventDefault();
              e.stopPropagation();
              onValueChange('');
            }
          }}
        />
        {/* Mounted whenever the caller uses a count at all, empty until it
            has one. A live region that mounts already holding its text is
            skipped by most screen readers, so the first count went unsaid. */}
        {count !== undefined && (
          <span className={COUNT + ' empty:px-0'} aria-live="polite">
            {count}
          </span>
        )}
        {clearable && value && (
          <button type="button" className={CLEAR} aria-label={clearLabel} onClick={clear}>
            <span aria-hidden="true">✕</span>
          </button>
        )}
      </div>
      {action}
    </div>
  );
}

/* The flush submit. Shares the field's outline (it takes the bottom-right
   cut the box gave up), lights with the field, and while `busy` runs a sweep
   across itself — the only motion here that repeats, and only for as long as
   the work it reports. Busy wins over disabled: a running search is disabled
   too, but should read as working, not as unavailable. */
const SUBMIT = [
  'relative isolate inline-flex h-(--field-h) shrink-0 cursor-pointer items-center justify-center overflow-hidden',
  'chamfer [--chamfer-tl:0px] px-4',
  'border border-(--rule-strong) bg-[color-mix(in_srgb,var(--fx)_10%,var(--surface-2))]',
  'font-head text-sm uppercase tracking-[0.08em] text-ink',
  'transition-[background-color,border-color,color,box-shadow,scale] duration-(--dur-2) ease-(--ease-out)',
  'group-focus-within/sf:border-(--fx)',
  'enabled:hover:border-(--fx) enabled:hover:bg-[color-mix(in_srgb,var(--fx)_22%,var(--surface-2))] enabled:hover:text-(--fx-ink)',
  'enabled:hover:shadow-[inset_0_-2px_0_var(--fx),inset_0_0_16px_-6px_var(--fx)]',
  'focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_1px_var(--fx),inset_0_-2px_0_var(--fx)] focus-visible:text-(--fx-ink)',
  'enabled:active:scale-[0.98]',
  // Unavailable: dimmed and hatched, so it does not read as merely quiet.
  'not-data-busy:disabled:cursor-not-allowed not-data-busy:disabled:text-(--text-faint)',
  'not-data-busy:disabled:bg-[repeating-linear-gradient(135deg,transparent_0_5px,color-mix(in_srgb,var(--color-text)_6%,transparent)_5px_6px)]',
  // Working: a band of --fx sweeps across, only while busy.
  'data-busy:cursor-progress data-busy:text-(--fx-ink)',
  "before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:-z-10 before:w-1/2 before:opacity-0 before:content-['']",
  'before:bg-[linear-gradient(90deg,transparent,color-mix(in_srgb,var(--fx)_35%,transparent),transparent)]',
  'data-busy:before:opacity-100 data-busy:before:animate-[search-busy_1.1s_var(--ease-in-out)_infinite]',
  'motion-reduce:data-busy:before:animate-none motion-reduce:data-busy:before:w-full',
].join(' ');

export function SearchSubmit({
  busy = false,
  children,
  type = 'submit',
  className,
  ...button
}: ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) {
  // Busy is styled from data-busy and announced by a status region, not by
  // aria-busy on the button: that tells assistive tech to hold off reading
  // the element, which could swallow the very "Searching…" it should say.
  return (
    <>
      <button
        {...button}
        type={type}
        className={className ? `${SUBMIT} ${className}` : SUBMIT}
        data-sf-action=""
        data-busy={busy || undefined}
      >
        {children}
      </button>
      <span role="status" className="sr-only">
        {busy ? children : ''}
      </span>
    </>
  );
}
