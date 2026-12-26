// Responsive zero-dependency SVG cricket analytics charts.

export function RunWormChart({ series1 = [], series2 = [], labelA = 'Team A', labelB = 'Team B' }) {
  const width = 560; const height = 220; const pad = 34;
  const maxOver = Math.max(
    1,
    series1.at(-1)?.over || 0,
    series2.at(-1)?.over || 0
  );
  const maxRuns = Math.max(
    20,
    ...series1.map(p => p.runs || 0),
    ...series2.map(p => p.runs || 0)
  );
  const x = ov => pad + (ov / maxOver) * (width - pad * 2);
  const y = r => height - pad - (r / maxRuns) * (height - pad * 2);
  const path = arr => arr.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.over).toFixed(1)},${y(p.runs).toFixed(1)}`).join(' ');

  if (!series1.length && !series2.length) {
    return <p style={{ color: 'var(--muted)', fontSize: 12 }}>No over progression data recorded yet.</p>;
  }

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label="Run progression chart">
        {[0, 0.25, 0.5, 0.75, 1].map(f => {
          const val = Math.round(maxRuns * f);
          const py = y(val);
          return (
            <g key={f}>
              <line x1={pad} y1={py} x2={width - pad} y2={py} stroke="var(--border)" strokeDasharray="3 4" />
              <text x={pad - 6} y={py + 4} textAnchor="end" fontSize="10" fill="var(--muted)">{val}</text>
            </g>
          );
        })}
        {series1.length > 0 && <path d={path(series1)} fill="none" stroke="#34d399" strokeWidth="2.8" strokeLinejoin="round" />}
        {series2.length > 0 && <path d={path(series2)} fill="none" stroke="#38bdf8" strokeWidth="2.8" strokeLinejoin="round" />}
        {series1.map(p => p.wickets > (series1[p.over - 2]?.wickets || 0) && (
          <circle key={`w1-${p.over}`} cx={x(p.over)} cy={y(p.runs)} r="4" fill="#f43f5e" stroke="#060d1a" strokeWidth="1.2" />
        ))}
        {series2.map(p => p.wickets > (series2[p.over - 2]?.wickets || 0) && (
          <circle key={`w2-${p.over}`} cx={x(p.over)} cy={y(p.runs)} r="4" fill="#f59e0b" stroke="#060d1a" strokeWidth="1.2" />
        ))}
        <text x={width / 2} y={height - 6} textAnchor="middle" fontSize="10" fill="var(--muted)">Overs (1–{maxOver})</text>
      </svg>
      <div className="chart-legend">
        <span><i style={{ background: '#34d399' }} />{labelA}</span>
        {series2.length > 0 && <span><i style={{ background: '#38bdf8' }} />{labelB}</span>}
        <span><i style={{ background: '#f43f5e', borderRadius: '50%' }} />Wicket</span>
      </div>
    </div>
  );
}

export function OverManhattanChart({ overComparison = [], labelA = 'Team A', labelB = 'Team B' }) {
  const width = 560; const height = 210; const pad = 32;
  if (!overComparison.length) {
    return <p style={{ color: 'var(--muted)', fontSize: 12 }}>No over-by-over comparison data yet.</p>;
  }
  const maxVal = Math.max(6, ...overComparison.flatMap(o => [o.teamARuns || 0, o.teamBRuns || 0]));
  const slotW = (width - pad * 2) / overComparison.length;
  const barW = Math.max(4, Math.min(14, slotW * 0.38));

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label="Over by over comparison chart">
        {[0, 0.5, 1].map(f => {
          const val = Math.round(maxVal * f);
          const py = height - pad - f * (height - pad * 2);
          return (
            <g key={f}>
              <line x1={pad} y1={py} x2={width - pad} y2={py} stroke="var(--border)" strokeDasharray="3 4" />
              <text x={pad - 6} y={py + 4} textAnchor="end" fontSize="10" fill="var(--muted)">{val}</text>
            </g>
          );
        })}
        {overComparison.map((o, idx) => {
          const cx = pad + idx * slotW + slotW / 2;
          const hA = ((o.teamARuns || 0) / maxVal) * (height - pad * 2);
          const hB = ((o.teamBRuns || 0) / maxVal) * (height - pad * 2);
          return (
            <g key={o.over}>
              {o.teamARuns !== null && <rect x={cx - barW - 1} y={height - pad - hA} width={barW} height={Math.max(2, hA)} rx="2" fill="#34d399" />}
              {o.teamBRuns !== null && <rect x={cx + 1} y={height - pad - hB} width={barW} height={Math.max(2, hB)} rx="2" fill="#38bdf8" />}
              <text x={cx} y={height - 12} textAnchor="middle" fontSize="9" fill="var(--muted)">{o.over}</text>
            </g>
          );
        })}
      </svg>
      <div className="chart-legend">
        <span><i style={{ background: '#34d399' }} />{labelA}</span>
        <span><i style={{ background: '#38bdf8' }} />{labelB}</span>
      </div>
    </div>
  );
}

export function WicketProgressionChart({ wk1 = [], wk2 = [], labelA = 'Team A', labelB = 'Team B' }) {
  const width = 560; const height = 190; const pad = 32;
  const maxOver = Math.max(20, ...wk1.map(w => w.displayOver || 0), ...wk2.map(w => w.displayOver || 0));
  const x = ov => pad + (ov / maxOver) * (width - pad * 2);
  const y = w => height - pad - (w / 10) * (height - pad * 2);

  const stepPath = arr => {
    if (!arr.length) return '';
    let d = `M${x(0)},${y(0)}`;
    arr.forEach(p => { d += ` L${x(p.over)},${y(p.wickets - 1)} L${x(p.over)},${y(p.wickets)}`; });
    return d;
  };

  if (!wk1.length && !wk2.length) {
    return <p style={{ color: 'var(--muted)', fontSize: 12 }}>No wickets fallen yet.</p>;
  }

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label="Wicket progression chart">
        {[0, 2, 4, 6, 8, 10].map(w => (
          <g key={w}>
            <line x1={pad} y1={y(w)} x2={width - pad} y2={y(w)} stroke="var(--border)" strokeDasharray="3 4" />
            <text x={pad - 6} y={y(w) + 4} textAnchor="end" fontSize="10" fill="var(--muted)">{w}</text>
          </g>
        ))}
        {wk1.length > 0 && <path d={stepPath(wk1)} fill="none" stroke="#f43f5e" strokeWidth="2.5" />}
        {wk2.length > 0 && <path d={stepPath(wk2)} fill="none" stroke="#f59e0b" strokeWidth="2.5" />}
        {wk1.map((p, i) => <circle key={`a-${i}`} cx={x(p.over)} cy={y(p.wickets)} r="3.5" fill="#f43f5e" />)}
        {wk2.map((p, i) => <circle key={`b-${i}`} cx={x(p.over)} cy={y(p.wickets)} r="3.5" fill="#f59e0b" />)}
      </svg>
      <div className="chart-legend">
        <span><i style={{ background: '#f43f5e' }} />{labelA} Wickets</span>
        {wk2.length > 0 && <span><i style={{ background: '#f59e0b' }} />{labelB} Wickets</span>}
      </div>
    </div>
  );
}

export function HorizontalBarList({ items = [], color = '#34d399', valueFormatter = v => v, emptyText = 'No data available yet.' }) {
  if (!items.length) return <p style={{ color: 'var(--muted)', fontSize: 12 }}>{emptyText}</p>;
  const max = Math.max(1, ...items.map(i => Number(i.value) || 0));
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {items.map((item, idx) => (
        <div key={item.label + idx}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
            <span style={{ fontWeight: 700 }}>{item.label} <small style={{ color: 'var(--muted)', fontWeight: 500 }}>{item.meta || ''}</small></span>
            <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{valueFormatter(item.value)}</strong>
          </div>
          <div style={{ height: 8, background: 'var(--surface-3)', borderRadius: 999, overflow: 'hidden' }}>
            <div style={{ width: `${Math.min(100, (Number(item.value || 0) / max) * 100)}%`, height: '100%', background: color, borderRadius: 999, transition: 'width 0.4s ease' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function WinProbabilityCard({ winProbability }) {
  if (!winProbability) return null;
  const { teamA, teamB, label, note } = winProbability;
  return (
    <div className="panel">
      <div className="panel-header">
        <div className="panel-title">
          <h3>Win Probability</h3>
          <small>{note}</small>
        </div>
        <span className="badge estimated">{label || 'Estimated'}</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 14 }}>
        <span style={{ color: '#34d399' }}>{teamA.name}: {teamA.probability}%</span>
        <span style={{ color: '#38bdf8' }}>{teamB.name}: {teamB.probability}%</span>
      </div>
      <div className="prob-bar">
        <div className="prob-a" style={{ width: `${teamA.probability}%` }} />
        <div className="prob-b" style={{ width: `${teamB.probability}%` }} />
      </div>
    </div>
  );
}
