import { useState } from 'react';
import { useAppState } from '../state/AppState';
import { SearchField } from './SearchField';
import { SearchHelp } from './SearchHelp';

/**
 * The landing board's filter, in its control row: what is typed narrows the cards below.
 *
 * No dropdown, because the cards are the results; the nav's search is the one
 * that goes to a Pokémon. The text lives in AppState so it survives a trip to a
 * report and back; the board does the matching.
 */
export function DeckSearch() {
  const { state, set } = useAppState();
  const [help, setHelp] = useState(false);
  return (
    <div className="deck-search" role="search">
      <SearchField
        className="flex-1"
        value={state.deckQuery}
        onValueChange={(q) => {
          set('deckQuery', q);
          // The row is sticky, so this can be typed from far down the deck, where the matches would be out of sight above.
          if (window.scrollY > 0) window.scrollTo({ top: 0 });
        }}
        // The cards are already filtered; Enter puts a phone's keyboard away so they can be seen.
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur(); }}
        placeholder="Filter cards…"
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
