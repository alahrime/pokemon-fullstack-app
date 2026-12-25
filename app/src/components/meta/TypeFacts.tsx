import { typeEffectiveness } from '../../lib/typeChart';
import { POKEMON_TYPES, typeIconUrl } from '../../lib/pokemonTypes';

type Mult = { type: string; mult: number };
const times = (m: number) => `×${+m.toFixed(2)}`;

/** What hits this typing hard and what it shrugs off, hardest first. */
export function defenceOf(types: readonly string[]): { weak: Mult[]; resist: Mult[] } {
  const all = POKEMON_TYPES.map((type) => ({ type, mult: typeEffectiveness(type, types) }));
  return {
    weak: all.filter((x) => x.mult > 1).sort((a, b) => b.mult - a.mult),
    resist: all.filter((x) => x.mult < 1).sort((a, b) => a.mult - b.mult),
  };
}
/** Single types an attack of this type is super effective against. */
export const strongAgainst = (type: string): Mult[] =>
  POKEMON_TYPES.map((t) => ({ type: t, mult: typeEffectiveness(type, [t]) })).filter((x) => x.mult > 1);

export function TypeChips({ label, list, tone }: { label: string; list: Mult[]; tone: 'good' | 'bad' }) {
  return (
    <div className={`tf-row is-${tone}`}>
      <span className="tf-label">{label}</span>
      <ul className="tf-chips" aria-label={label}>
        {list.map((x) => (
          <li key={x.type} className="tf-chip" style={{ ['--type' as string]: `var(--type-${x.type})` }}>
            <img src={typeIconUrl(x.type)} alt="" />
            {x.type}
            <b className="numeric">{times(x.mult)}</b>
          </li>
        ))}
        {!list.length && <li className="text-faint">Nothing</li>}
      </ul>
    </div>
  );
}
