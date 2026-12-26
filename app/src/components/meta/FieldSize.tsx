const MIN = 0;
const STEP = 10;

/** How far down the ranking the counter web is filled in; none leaves only what was added by hand. A native range underneath, with a button each side for steps of ten. */
export function FieldSize({ value, max, onChange }: { value: number; max: number; onChange: (n: number) => void }) {
  const set = (n: number) => onChange(Math.min(max, Math.max(MIN, n)));
  return (
    <div className="fz" style={{ ['--p' as string]: (value - MIN) / (max - MIN) }}>
      <span className="hud-label" aria-hidden="true">From the ranking</span>
      <button type="button" className="fz-step numeric" disabled={value <= MIN} onClick={() => set(value - STEP)} aria-label={`Show ${STEP} fewer`}>−{STEP}</button>
      <input
        type="range"
        className="fz-range"
        min={MIN}
        max={max}
        value={value}
        onChange={(e) => set(Number(e.target.value))}
        aria-label="Filled in from the ranking"
        aria-valuetext={value ? `top ${value}` : 'none'}
      />
      <button type="button" className="fz-step numeric" disabled={value >= max} onClick={() => set(value + STEP)} aria-label={`Show ${STEP} more`}>+{STEP}</button>
      <output className="fz-value numeric">{value ? `Top ${value}` : 'None'}</output>
    </div>
  );
}
