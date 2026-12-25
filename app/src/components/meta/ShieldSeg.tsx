import { SHIELD_VIEWS, type ShieldView } from '../../lib/meta';
import { ShieldIcon } from '../Icons';
import { SegButton, SegGroup } from '../Seg';

/** As many shields as are up: none is one hollow outline, two overlap. */
export function ShieldPips({ n }: { n: 0 | 1 | 2 }) {
  return <span className={`meta-shields is-${n}`} aria-hidden="true"><ShieldIcon />{n === 2 && <ShieldIcon />}</span>;
}

/** The shield switch, shared by the board and the dossier. `tally` adds a record under each count, so the choice shows what it changes. */
export function ShieldSeg({ value, onChange, tally }: {
  value: ShieldView;
  onChange: (v: ShieldView) => void;
  tally?: (v: ShieldView) => { wins: number; losses: number };
}) {
  return (
    <SegGroup className="seg-lit" label="Shields">
      {SHIELD_VIEWS.map((v) => {
        const t = tally?.(v);
        const spoken = v === 'avg' ? 'All: averaged over 0, 1 and 2 shields' : `${v} shield${v === 1 ? '' : 's'} each`;
        return (
          <SegButton key={String(v)} active={value === v} onClick={() => onChange(v)} title={spoken} label={t ? `${spoken}, ${t.wins} wins, ${t.losses} losses` : spoken}>
            {v === 'avg' ? 'All' : <><ShieldPips n={v} />{v}</>}
            {t && <span className="numeric seg-tally"><b className="is-win">{t.wins}</b>–<b className="is-loss">{t.losses}</b></span>}
          </SegButton>
        );
      })}
    </SegGroup>
  );
}
