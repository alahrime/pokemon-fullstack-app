import { CATEGORY_BY_ID } from '../../lib/scenarios';
import { ROLE_IDS, type RoleScore } from '../../lib/meta';
import type { CategoryId } from '../../lib/scenarios';

/**
 * The six role scores as a hexagon, PvPoke's performance chart.
 *
 * Plotted on a floor of 50 rather than 0: every head-of-meta Pokémon scores
 * above 70 in most roles, and on a 0-based axis they all draw the same
 * near-full hexagon. From 50 up the shapes actually differ.
 */
const FLOOR = 50;

export function RoleRadar({ profile, size = 240 }: { profile: Record<CategoryId, RoleScore>; size?: number }) {
  const c = size / 2;
  const R = size * 0.3;
  const pt = (i: number, f: number) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / ROLE_IDS.length;
    return [c + Math.cos(a) * R * f, c + Math.sin(a) * R * f] as const;
  };
  const frac = (v: number) => Math.max(0.04, Math.min(1, (v - FLOOR) / (100 - FLOOR)));
  const poly = ROLE_IDS.map((id, i) => pt(i, frac(profile[id].score)).join(',')).join(' ');
  return (
    <svg className="role-radar" viewBox={`${-size * 0.19} 0 ${size * 1.38} ${size}`} width={size * 1.38} height={size} role="img" aria-label="Role scores">
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <polygon key={f} className="role-radar-ring" points={ROLE_IDS.map((_, i) => pt(i, f).join(',')).join(' ')} />
      ))}
      {ROLE_IDS.map((_, i) => {
        const [x, y] = pt(i, 1);
        return <line key={i} className="role-radar-spoke" x1={c} y1={c} x2={x} y2={y} />;
      })}
      <polygon className="role-radar-shape" points={poly} />
      {ROLE_IDS.map((id, i) => {
        const [x, y] = pt(i, frac(profile[id].score));
        return <circle key={id} className="role-radar-dot" cx={x} cy={y} r={3} />;
      })}
      {ROLE_IDS.map((id, i) => {
        // Side labels run outward from their corner; centred ones sat on top of the shape.
        const side = Math.sign(Math.round(pt(i, 1)[0] - c));
        const [x, y] = pt(i, side ? 1.14 : 1.32);
        return (
          <text key={id} x={x} y={y} className="role-radar-label" textAnchor={side > 0 ? 'start' : side < 0 ? 'end' : 'middle'} dominantBaseline="middle">
            <tspan x={x} dy="-0.5em" className="role-radar-value">{profile[id].score}</tspan>
            <tspan x={x} dy="1.15em">{CATEGORY_BY_ID.get(id)!.label} #{profile[id].rank}</tspan>
          </text>
        );
      })}
    </svg>
  );
}
