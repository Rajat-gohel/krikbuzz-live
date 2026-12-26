import { useEffect, useState } from 'react';
import { BarChart3, Flame, GitCompare, TrendingUp, Users } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import {
  RunWormChart,
  OverManhattanChart,
  WicketProgressionChart,
  HorizontalBarList,
  WinProbabilityCard
} from '../components/Charts.jsx';
import { EmptyState, ErrorState, SkeletonGrid } from '../components/UI.jsx';

export default function AnalyticsPage({ match, matches = [], onSelectMatch }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Player comparison state
  const [players, setPlayers] = useState([]);
  const [playerA, setPlayerA] = useState('ind-1');
  const [playerB, setPlayerB] = useState('aus-1');
  const [comparison, setComparison] = useState(null);

  const loadAnalytics = async () => {
    if (!match?.id) return;
    setLoading(true); setError('');
    try {
      const res = await apiFetch(`/api/matches/${match.id}/analytics`);
      setData(res);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadAnalytics(); }, [match?.id]);

  useEffect(() => {
    apiFetch('/api/players').then(r => setPlayers(r.players || [])).catch(() => {});
  }, []);

  const comparePlayers = async () => {
    if (!playerA || !playerB) return;
    try {
      const res = await apiFetch(`/api/players/compare?playerA=${encodeURIComponent(playerA)}&playerB=${encodeURIComponent(playerB)}`);
      setComparison(res);
    } catch { setComparison(null); }
  };

  useEffect(() => {
    if (playerA && playerB && players.length) comparePlayers();
  }, [playerA, playerB, players.length]);

  if (!match) return <EmptyState icon={BarChart3} title="Select a match for analytics" subtitle="Pick any live or completed match." />;

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="section-kicker">Advanced Analytics</div>
          <h1>Numbers behind <em>the game.</em></h1>
          <p>Computed directly from stored PostgreSQL deliveries. Model estimates are clearly labeled.</p>
        </div>
        <select className="select" style={{ width: 'auto', minWidth: 220 }} value={match.id} onChange={e => {
          const found = matches.find(m => m.id === e.target.value);
          if (found) onSelectMatch(found);
        }}>
          {matches.map(m => <option key={m.id} value={m.id}>{m.teamA} vs {m.teamB} ({m.format})</option>)}
        </select>
      </div>

      {loading && !data ? <SkeletonGrid count={4} /> : error ? <ErrorState message={error} onRetry={loadAnalytics} /> : data && (
        <div style={{ display: 'grid', gap: 16 }}>
          <WinProbabilityCard winProbability={data.winProbability} />

          {/* Graphs Row */}
          <div className="grid-2">
            <div className="panel">
              <div className="panel-header"><div className="panel-title"><div className="panel-icon"><TrendingUp size={16} /></div><div><h3>Run Progression (Worm)</h3><small>Cumulative runs per over</small></div></div></div>
              <RunWormChart series1={data.runProgression1} series2={data.runProgression2} labelA={data.match.teamA} labelB={data.match.teamB} />
            </div>
            <div className="panel">
              <div className="panel-header"><div className="panel-title"><div className="panel-icon blue"><BarChart3 size={16} /></div><div><h3>Over-by-Over Comparison</h3><small>Runs scored each over (Manhattan)</small></div></div></div>
              <OverManhattanChart overComparison={data.overComparison} labelA={data.match.teamA} labelB={data.match.teamB} />
            </div>
          </div>

          <div className="grid-2">
            <div className="panel">
              <div className="panel-header"><div className="panel-title"><div className="panel-icon danger"><Flame size={16} /></div><div><h3>Wicket Progression</h3><small>Fall of wickets across overs</small></div></div></div>
              <WicketProgressionChart wk1={data.wicketProgression1} wk2={data.wicketProgression2} labelA={data.match.teamA} labelB={data.match.teamB} />
            </div>

            {/* Powerplay & Death Overs */}
            <div className="panel">
              <div className="panel-header"><div className="panel-title"><div className="panel-icon gold"><Flame size={16} /></div><div><h3>Powerplay &amp; Death Overs</h3><small>Key phase scoring efficiency</small></div></div></div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Phase</th>
                      <th className="num">{data.match.teamA}</th>
                      <th className="num">{data.match.teamB}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {['powerplay', 'middle', 'death'].map(ph => (
                      <tr key={ph}>
                        <td style={{ textTransform: 'capitalize', fontWeight: 700 }}>{ph}</td>
                        <td className="num">
                          {data.phases.teamA?.[ph]?.runs ?? 0}/{data.phases.teamA?.[ph]?.wickets ?? 0}
                          <small style={{ display: 'block', color: 'var(--muted)' }}>RR {data.phases.teamA?.[ph]?.runRate ?? 0}</small>
                        </td>
                        <td className="num">
                          {data.phases.teamB ? `${data.phases.teamB[ph]?.runs ?? 0}/${data.phases.teamB[ph]?.wickets ?? 0}` : '—'}
                          {data.phases.teamB && <small style={{ display: 'block', color: 'var(--muted)' }}>RR {data.phases.teamB[ph]?.runRate ?? 0}</small>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Batting SR & Bowling Economy */}
          <div className="grid-2">
            <div className="panel">
              <div className="panel-header"><h3>Batting Strike-Rate Analysis</h3><span className="badge live">Top 8</span></div>
              <HorizontalBarList
                color="#34d399"
                items={data.battingAnalysis.slice(0, 8).map(b => ({ label: b.name, meta: `${b.runs}(${b.balls})`, value: b.strikeRate }))}
                valueFormatter={v => `SR ${v}`}
                emptyText="No batter deliveries recorded for this match."
              />
            </div>
            <div className="panel">
              <div className="panel-header"><h3>Bowling Economy Analysis</h3><span className="badge upcoming">Top 8</span></div>
              <HorizontalBarList
                color="#38bdf8"
                items={data.bowlingAnalysis.slice(0, 8).map(b => ({ label: b.name, meta: `${b.wickets}/${b.runs} (${b.overs})`, value: b.economy }))}
                valueFormatter={v => `${v} RPO`}
                emptyText="No bowler deliveries recorded for this match."
              />
            </div>
          </div>

          {/* Team Comparison */}
          <div className="panel">
            <div className="panel-header"><div className="panel-title"><div className="panel-icon"><Users size={16} /></div><div><h3>Team Comparison</h3><small>Head-to-head match totals</small></div></div></div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr><th>Metric</th><th className="num">{data.teamComparison.teamA.name}</th><th className="num">{data.teamComparison.teamB?.name || data.match.teamB}</th></tr>
                </thead>
                <tbody>
                  {[
                    ['Score', `${data.teamComparison.teamA.runs}/${data.teamComparison.teamA.wickets}`, data.teamComparison.teamB ? `${data.teamComparison.teamB.runs}/${data.teamComparison.teamB.wickets}` : '—'],
                    ['Overs', data.teamComparison.teamA.overs, data.teamComparison.teamB?.overs ?? '—'],
                    ['Run Rate', data.teamComparison.teamA.runRate, data.teamComparison.teamB?.runRate ?? '—'],
                    ['Fours / Sixes', `${data.teamComparison.teamA.fours} / ${data.teamComparison.teamA.sixes}`, data.teamComparison.teamB ? `${data.teamComparison.teamB.fours} / ${data.teamComparison.teamB.sixes}` : '—'],
                    ['Extras Conceded', data.teamComparison.teamA.extras, data.teamComparison.teamB?.extras ?? '—'],
                    ['Powerplay Runs', data.teamComparison.teamA.powerplayRuns, data.teamComparison.teamB?.powerplayRuns ?? '—'],
                    ['Death-Over Runs', data.teamComparison.teamA.deathRuns, data.teamComparison.teamB?.deathRuns ?? '—']
                  ].map(([k, a, b]) => (
                    <tr key={k}><td><strong>{k}</strong></td><td className="num">{a}</td><td className="num">{b}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Player Comparison */}
          <div className="panel">
            <div className="panel-header">
              <div className="panel-title"><div className="panel-icon purple"><GitCompare size={16} /></div><div><h3>Player Performance Comparison</h3><small>Real stats computed across stored PostgreSQL matches</small></div></div>
            </div>
            <div className="grid-2" style={{ marginBottom: 14 }}>
              <select className="select" value={playerA} onChange={e => setPlayerA(e.target.value)}>
                {players.map(p => <option key={p.id} value={p.id}>{p.name} ({p.teamName})</option>)}
              </select>
              <select className="select" value={playerB} onChange={e => setPlayerB(e.target.value)}>
                {players.map(p => <option key={p.id} value={p.id}>{p.name} ({p.teamName})</option>)}
              </select>
            </div>
            {comparison && (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr><th>Stat</th><th className="num">{comparison.playerA.name}</th><th className="num">{comparison.playerB.name}</th></tr>
                  </thead>
                  <tbody>
                    {[
                      ['Matches (DB)', comparison.playerA.stats.matches, comparison.playerB.stats.matches],
                      ['Runs', comparison.playerA.stats.batting.runs, comparison.playerB.stats.batting.runs],
                      ['Strike Rate', comparison.playerA.stats.batting.strikeRate, comparison.playerB.stats.batting.strikeRate],
                      ['Highest Score', comparison.playerA.stats.batting.highestScore, comparison.playerB.stats.batting.highestScore],
                      ['4s / 6s', `${comparison.playerA.stats.batting.fours} / ${comparison.playerA.stats.batting.sixes}`, `${comparison.playerB.stats.batting.fours} / ${comparison.playerB.stats.batting.sixes}`],
                      ['Wickets', comparison.playerA.stats.bowling.wickets, comparison.playerB.stats.bowling.wickets],
                      ['Bowling Econ', comparison.playerA.stats.bowling.economy, comparison.playerB.stats.bowling.economy]
                    ].map(([label, vA, vB]) => (
                      <tr key={label}><td><strong>{label}</strong></td><td className="num">{vA}</td><td className="num">{vB}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
