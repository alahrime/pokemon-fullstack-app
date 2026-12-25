import { useAppState } from '../state/AppState';
import { SegButton, SegGroup } from './Seg';

/** Whether Megas and Primals are ranked with everything else. One setting, shared by the landing board and Rankings. */
export function MegaSeg({ className }: { className?: string }) {
  const { state, set } = useAppState();
  return (
    <SegGroup className={className} label="Mega Pokémon">
      <SegButton active={!state.megas} onClick={() => set('megas', false)} title="Leave out Megas and Primals, as GO Battle League usually does" label="Exclude Megas">Exclude</SegButton>
      <SegButton active={state.megas} onClick={() => set('megas', true)} title="Rank Megas and Primals with everything else" label="Include Megas">Include</SegButton>
    </SegGroup>
  );
}
