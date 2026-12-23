/** Sends at each grade. The number sits on every bar, so nothing relies on hovering. */
export function GradeChart({ byGrade }: { byGrade: number[] }) {
  const most = Math.max(...byGrade);
  return (
    <section>
      <h2>Sends by grade</h2>
      <ol className="chart" style={{ gridTemplateColumns: `repeat(${Math.max(7, byGrade.length)}, minmax(0, 1fr))` }}>
        {byGrade.map((n, g) => (
          <li key={g} className="chart-bar" aria-label={`V${g}: ${n}`}>
            <span>{n || ''}</span><i style={{ height: `${(n / most) * 100}px` }} /><small>V{g}</small>
          </li>
        ))}
      </ol>
    </section>
  );
}
