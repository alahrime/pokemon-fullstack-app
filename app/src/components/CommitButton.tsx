import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { BTN_FX, DOCK_MARK, buttonClasses, useArmed, type ButtonIntent, type ButtonSize } from '../lib/buttonClasses';

type Native = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> & { ref?: Ref<HTMLButtonElement> };

/**
 * A button in the commit family (see lib/buttonClasses.ts). Adds the reticle
 * and rail layer, and for `intent="commit"` the one-shot armed pulse when it
 * goes from disabled to enabled.
 *
 * The chrome is an empty, aria-hidden span, so the button's accessible name and
 * text are exactly its children — the tests that find these by name still do.
 */
export function CommitButton({
  intent = 'commit',
  size = 'md',
  block,
  className,
  children,
  disabled,
  onAnimationEnd,
  type = 'button',
  ...rest
}: Native & { intent?: Exclude<ButtonIntent, 'dock'>; size?: ButtonSize; block?: boolean; className?: string; children: ReactNode }) {
  const arm = useArmed(!disabled);
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled}
      className={buttonClasses({ intent, size, block, className })}
      data-armed={intent === 'commit' ? arm['data-armed'] : undefined}
      onAnimationEnd={(e) => { arm.onAnimationEnd(e); onAnimationEnd?.(e); }}
    >
      {children}
      <span className={BTN_FX} aria-hidden="true" />
    </button>
  );
}

/**
 * An empty slot's "add" affordance: a dashed bay with a plus tile that spins a
 * quarter and locks on approach. The plus is aria-hidden, so the name is the
 * label alone — unless `announceMark`, for a caller whose name has always
 * included it ("+ Add Pokémon"); the space keeps that name exact.
 */
export function DockButton({
  size = 'slot',
  label,
  mark = '+',
  announceMark = false,
  chamfer,
  className,
  type = 'button',
  ...rest
}: Native & { size?: ButtonSize; label?: ReactNode; mark?: ReactNode; announceMark?: boolean; chamfer?: boolean; className?: string }) {
  return (
    <button {...rest} type={type} className={buttonClasses({ intent: 'dock', size, chamfer, className })}>
      <span className={DOCK_MARK} aria-hidden={announceMark ? undefined : 'true'}>{mark}</span>
      {announceMark && label != null ? ' ' : null}
      {label != null && <span className="dock-label">{label}</span>}
    </button>
  );
}
