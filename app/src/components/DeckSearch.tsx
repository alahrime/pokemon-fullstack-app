import { useState } from 'react';
import { useAppState } from '../state/AppState';
import { SearchField } from './SearchField';
import { SearchHelp } from './SearchHelp';

/**
 * The home page's search, in the nav: what is typed filters the cards below.
 *
 * No dropdown, because the cards are the results. The text lives in AppState
 * since the nav and the board are siblings; the board does the matching.
 */
export function DeckSearch() {
  const { state, set } = useAppState();
  const [help, setHelp] = useState(false);
  return (
    <div className="nav-search" role="search">
      <SearchField
        className="flex-1"
        value={state.deckQuery}
        onValueChange={(q) => {
          set('deckQuery', q);
          // The bar is sticky, so this can be typed from far down the deck, where the matches would be out of sight above.
          if (window.scrollY > 0) window.scrollTo({ top: 0 });
        }}
        // The cards are already filtered; Enter puts a phone's keyboard away so they can be seen.
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur(); }}
        placeholder="Search any Pokémon…"
        aria-label="Filter the cards"
        enterKeyHint="search"
        autoComplete="off"
        spellCheck={false}
      />
      <button type="button" className="search-help-btn" aria-label="Search syntax" aria-expanded={help} title="Search syntax" onClick={() => setHelp((v) => !v)}>
        ?
      </button>
      <SearchHelp open={help} onClose={() => setHelp(false)} />
    </div>
  );
}
