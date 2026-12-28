import { useState } from 'react';
import { useAppState } from '../state/AppState';
import { MegaIcon } from './MegaIcon';

/**
 * Whether Megas and Primals are ranked with everything else. One setting,
 * shared by the landing board and Rankings.
 *
 * The thumb is the Mega Stone itself: dormant and grey when they are left out,
 * rolled across and lit when they are in. `compact` is for a toolbar.
 */
export function MegaToggle({ compact = false }: { compact?: boolean }) {
  const { state, set } = useAppState();
  const on = state.megas;
  // Counts throws, so the discharge plays when the switch is thrown on and not when a page opens with it on.
  const [throws, setThrows] = useState(0);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Include Megas"
      title={on ? 'Megas and Primals are ranked with everything else' : 'Megas and Primals are left out, as GO Battle League usually does'}
      className={`mega-toggle${compact ? ' is-compact' : ''}${on ? ' is-on' : ''}`}
      onClick={() => {
        set('megas', !on);
        setThrows((n) => n + 1);
      }}
    >
      <span className="mega-housing" aria-hidden="true">
        <span className="mega-channel">
          <span className="mega-prism" />
          <span className="mega-read is-off">{compact ? 'Off' : 'Excluded'}</span>
          <span className="mega-read is-on">{compact ? 'On' : 'Included'}</span>
          {on && throws > 0 && <span className="mega-sweep" key={throws} />}
        </span>
      </span>
      <span className="mega-orb" aria-hidden="true">
        {on && throws > 0 && <span className="mega-shock" key={throws} />}
        <MegaIcon size="100%" className="mega-stone" />
      </span>
    </button>
  );
}
