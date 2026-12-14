import { useMemo, useState } from 'react';
import { ScreenHeader } from '../components/ScreenHeader';
import { SpeciesSearch } from '../components/SpeciesSearch';
import { SegButton, SegGroup } from '../components/Seg';
import { FancySelect } from '../components/FancySelect';
import { speciesOf } from '../lib/data';
import { IV_FLOORS, MAX_LEVELS, solveCpIv, type MaxLevel, type Stat } from '../lib/cpiv';

const STATS: { id: Stat; label: string }[] = [
  { id: 'a', label: 'Attack' },
  { id: 'd', label: 'Defense' },
  { id: 's', label: 'HP' },
];

/** A blank box is "not given", not zero. */
const num = (v: string): number | null => (v.trim() === '' || !Number.isFinite(+v) ? null : +v);

function NumField({ id, label, value, onChange, hint, step }: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  step?: number;
}) {
  return (
    <label className="cpiv-field" htmlFor={id}>
      <span className="hud-label">{label}</span>
      <input id={id} className="input numeric" type="number" inputMode="decimal" min={1} step={step} value={value} onChange={(e) => onChange(e.target.value)} />
      {hint && <span className="cpiv-hint">{hint}</span>}
    </label>
  );
}

/**
 * CP → IV: the roll behind a Pokémon, from the CP and HP it showed when you
 * got it and the CP it reached at full power-up. The example it opens on is a
 * real one (a Meltan at 42 CP / 22 HP that powered up to 967 at level 40), so
 * the screen shows its answer before anything is typed.
 */
export function CpIvScreen() {
  const [ref, setRef] = useState('meltan');
  const [cp0, setCp0] = useState('42');
  const [hp0, setHp0] = useState('22');
  const [maxLevel, setMaxLevel] = useState<MaxLevel>(40);
  const [cp1, setCp1] = useState('967');
  const [hp1, setHp1] = useState('');
  const [floor, setFloor] = useState(0);
  const [best, setBest] = useState<Stat[]>([]);
  const [startLevel, setStartLevel] = useState('');

  const species = speciesOf(ref);
  const q = { cp0: num(cp0), hp0: num(hp0), cp1: num(cp1) };
  const ready = species && q.cp0 != null && q.hp0 != null && q.cp1 != null;
  const result = useMemo(
    () => (ready ? solveCpIv({ base: species, cp0: q.cp0!, hp0: q.hp0!, maxLevel, cp1: q.cp1!, hp1: num(hp1), floor, best, startLevel: num(startLevel) }) : null),
    [ready, species, q.cp0, q.hp0, q.cp1, maxLevel, hp1, floor, best, startLevel],
  );
  const toggleBest = (s: Stat) => setBest((b) => (b.includes(s) ? b.filter((x) => x !== s) : [...b, s]));

  const m = result?.matches ?? [];
  const pcts = m.map((x) => x.percent);
  const hpSpread = [...new Set(m.map((x) => x.hpAtMax))].sort((a, b) => a - b);

  return (
    <>
      <ScreenHeader
        title="CP → IV"
        blurb="The CP and HP it had when you got it, and the CP it reached at full power-up, give back its IVs."
        info={
          <>
            <p>
              CP = ⌊(base Atk + Atk IV) × √(base Def + Def IV) × √(base HP + HP IV) × CPM² ÷ 10⌋ and
              HP = ⌊(base HP + HP IV) × CPM⌋, both at least 10. Every one of the 4096 rolls is tried at
              every half level up to the ceiling you pick, and kept when it gives both readings.
            </p>
            <p className="mt-2">
              When several rolls are left, the HP at the ceiling, the appraisal&apos;s best stat or the
              starting level usually tells them apart.
            </p>
          </>
        }
      />

      <div className="cpiv">
        <form className="panel hud-frame cpiv-form" onSubmit={(e) => e.preventDefault()} aria-label="Readings">
          <label className="cpiv-field cpiv-wide" htmlFor="cpiv-species">
            <span className="hud-label">Species</span>
            <SpeciesSearch id="cpiv-species" value={ref} onChange={setRef} includeShowcase />
            {species && (
              <span className="cpiv-hint numeric">
                Base {species.atk} / {species.def} / {species.hp}
              </span>
            )}
          </label>
          <NumField id="cpiv-cp0" label="Starting CP" value={cp0} onChange={setCp0} />
          <NumField id="cpiv-hp0" label="Starting HP" value={hp0} onChange={setHp0} />
          <div className="cpiv-field cpiv-wide">
            <span className="hud-label">Powered up to level</span>
            <SegGroup>
              {MAX_LEVELS.map((l) => (
                <SegButton key={l} active={maxLevel === l} onClick={() => setMaxLevel(l)}>
                  {l}
                </SegButton>
              ))}
            </SegGroup>
          </div>
          <NumField id="cpiv-cp1" label={`CP at ${maxLevel}`} value={cp1} onChange={setCp1} />
          <NumField id="cpiv-hp1" label={`HP at ${maxLevel}`} hint="Optional" value={hp1} onChange={setHp1} />
          <div className="cpiv-field cpiv-wide">
            <span className="hud-label">Lowest possible IV</span>
            <FancySelect
              label="Lowest possible IV"
              value={String(floor)}
              onChange={(v) => setFloor(+v)}
              options={IV_FLOORS.map((f) => ({ value: String(f.value), label: f.label, trail: <span className="numeric">{f.value}+</span> }))}
            />
          </div>
          <div className="cpiv-field cpiv-wide">
            <span className="hud-label">Appraisal best stat</span>
            <div className="flex flex-wrap gap-2">
              {STATS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`btn chip-btn${best.includes(s.id) ? ' is-active' : ''}`}
                  aria-pressed={best.includes(s.id)}
                  onClick={() => toggleBest(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <span className="cpiv-hint">Optional: tick every stat the appraisal highlights.</span>
          </div>
          <NumField id="cpiv-lv0" label="Starting level" hint="Optional, if you know it" step={0.5} value={startLevel} onChange={setStartLevel} />
        </form>

        <section className="panel hud-frame cpiv-out" aria-live="polite" aria-label="Matching IVs">
          {!result ? (
            <p className="text-muted">Pick a species and enter the starting CP and HP and the CP at level {maxLevel}.</p>
          ) : m.length === 0 ? (
            <>
              <div className="cpiv-big"><b className="numeric">0</b> rolls fit</div>
              <p className="text-muted">
                {result.startFits
                  ? `${result.startFits} rolls give the starting CP and HP, but none reaches CP ${q.cp1} at level ${maxLevel} with these filters. Check the final CP and the level.`
                  : 'No roll gives that starting CP and HP for this species. Check the species or form, and the numbers.'}
              </p>
            </>
          ) : (
            <>
              {m.length === 1 ? (
                <div className="cpiv-big">
                  <b className="numeric">{m[0].iv.a} / {m[0].iv.d} / {m[0].iv.s}</b>
                  {m[0].percent}% · started at level {m[0].startLevels.join(' or ')}
                </div>
              ) : (
                <div className="cpiv-big">
                  <b className="numeric">{m.length}</b> rolls fit ·{' '}
                  <span className="numeric">{Math.min(...pcts) === Math.max(...pcts) ? pcts[0] : `${Math.min(...pcts)}–${Math.max(...pcts)}`}%</span>
                </div>
              )}
              {m.length > 1 && hpSpread.length > 1 && num(hp1) == null && (
                <p className="text-muted text-sm mb-3">
                  Its HP at level {maxLevel} tells these apart ({hpSpread.join(', ')}): enter it to narrow the list.
                </p>
              )}
              <div className="table-scroll">
                <table className="table text-sm cpiv-table">
                  <thead>
                    <tr>
                      <th>Atk / Def / HP</th>
                      <th>IV</th>
                      <th>Stars</th>
                      <th>Start level</th>
                      <th>HP at {maxLevel}</th>
                      <th>CP 40</th>
                      <th>CP 50</th>
                    </tr>
                  </thead>
                  <tbody>
                    {m.map((x) => (
                      <tr key={`${x.iv.a}-${x.iv.d}-${x.iv.s}`}>
                        <td className="numeric cpiv-iv">{x.iv.a} / {x.iv.d} / {x.iv.s}</td>
                        <td className="numeric">{x.percent}%</td>
                        <td aria-label={`${x.stars} stars`}>{'★'.repeat(x.stars) || '–'}</td>
                        <td className="numeric">{x.startLevels.join(', ')}</td>
                        <td className="numeric">{x.hpAtMax}</td>
                        <td className="numeric">{x.cp40}</td>
                        <td className="numeric">{x.cp50}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}
