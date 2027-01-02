import { useAppState } from '../state/AppState';

/** The wordmark, and the way home. The sidebar carries it when wide, the top bar otherwise. */
export function Brand({ className = '' }: { className?: string }) {
  const { patch } = useAppState();
  return (
    <button
      type="button"
      className={`nav-brand ${className}`}
      onClick={() => patch({ screen: 'landing', deckQuery: '' })}
      title="Live rankings — the start"
      aria-label="Paragon/IV home"
    >
      <span className="nav-brand-mark" aria-hidden="true" />
      <span className="nav-brand-text">PARAGON<span className="text-(--color-accent)">/</span>IV</span>
    </button>
  );
}
