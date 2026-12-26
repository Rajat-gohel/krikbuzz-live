import { useState } from 'react';
import {
  Activity, ArrowLeft, Bookmark, Bell, MapPin, CalendarDays, Users,
  Sparkles, BarChart3, Clock, Target, Shield, Zap, Flame
} from 'lucide-react';
import { TeamMark, StatTile, BallPill, EmptyState, SkeletonGrid } from '../components/UI.jsx';
import { RunWormChart, OverManhattanChart, WinProbabilityCard } from '../components/Charts.jsx';
import { formatDateTime } from '../lib/api.js';

function ScorecardTable({ inningsData, teamName, bowlingTeamName }) {
  if (!inningsData) return <EmptyState icon={Activity} title="Innings not started yet" subtitle="Scorecard updates automatically once the first ball is bowled." />;
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="panel">
        <div className="panel-header">
          <div className="panel-title">
            <h3>{teamName} Batting</h3>
            <small>{inningsData.runs}/{inningsData.wickets} ({inningsData.overs} ov) · RR {inningsData.runRate}</small>
          </div>
          <span className="badge live">Extras {inningsData.extras.total} (wd {inningsData.extras.wides}, nb {inningsData.extras.noBalls}, b {inningsData.extras.byes}, lb {inningsData.extras.legByes})</span>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Batter</th>
                <th>Dismissal</th>
                <th className="num">R</th>
                <th className="num">B</th>
                <th className="num">4s</th>
                <th className="num">6s</th>
                <th className="num">SR</th>
              </tr>
            </thead>
            <tbody>
              {inningsData.batting.length ? inningsData.batting.map(b => (
                <tr key={b.name}>
                  <td><strong>{b.name}{!b.isOut ? ' *' : ''}</strong></td>
                  <td style={{ color: b.isOut ? 'var(--muted)' : 'var(--green-bright)', fontSize: 12 }}>{b.dismissal}</td>
                  <td className="num"><strong>{b.runs}</strong></td>
                  <td className="num">{b.balls}</td>
                  <td className="num">{b.fours}</td>
                  <td className="num">{b.sixes}</td>
                  <td className="num">{b.strikeRate}</td>
                </tr>
              )) : (
                <tr><td colSpan="7" style={{ textAlign: 'center', color: 'var(--muted)' }}>No batter deliveries tracked yet (legacy balls lack player names).</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div className="panel-title">
            <h3>{bowlingTeamName} Bowling</h3>
            <small>Overs, maidens, runs, wickets &amp; economy</small>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Bowler</th>
                <th className="num">O</th>
                <th className="num">M</th>
                <th className="num">R</th>
                <th className="num">W</th>
                <th className="num">Econ</th>
                <th className="num">WD</th>
                <th className="num">NB</th>
              </tr>
            </thead>
            <tbody>
              {inningsData.bowling.length ? inningsData.bowling.map(b => (
                <tr key={b.name}>
                  <td><strong>{b.name}</strong></td>
                  <td className="num">{b.overs}</td>
                  <td className="num">{b.maidens}</td>
                  <td className="num">{b.runs}</td>
                  <td className="num"><strong style={{ color: b.wickets > 0 ? 'var(--green-bright)' : 'inherit' }}>{b.wickets}</strong></td>
                  <td className="num">{b.economy}</td>
                  <td className="num">{b.wides}</td>
                  <td className="num">{b.noBalls}</td>
                </tr>
              )) : (
                <tr><td colSpan="8" style={{ textAlign: 'center', color: 'var(--muted)' }}>No bowler deliveries tracked yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid-2">
        <div className="panel">
          <div className="panel-header"><h3>Fall of Wickets</h3></div>
          {inningsData.fallOfWickets.length ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {inningsData.fallOfWickets.map(f => (
                <span key={f.wicketNo} className="badge danger" style={{ padding: '6px 10px', textTransform: 'none' }}>
                  {f.runs}/{f.wicketNo} ({f.batter}, {f.overs} ov)
                </span>
              ))}
            </div>
          ) : <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>No wickets fallen.</p>}
        </div>

        <div className="panel">
          <div className="panel-header"><h3>Partnerships</h3></div>
          <div style={{ display: 'grid', gap: 8 }}>
            {inningsData.partnerships.length ? inningsData.partnerships.map(p => (
              <div key={p.wicketNo} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, paddingBottom: 6, borderBottom: '1px solid var(--border)' }}>
                <span>
                  <strong>{p.batterA}</strong> &amp; <strong>{p.batterB}</strong>
                  {p.active && <span className="badge live" style={{ marginLeft: 6 }}>active</span>}
                </span>
                <strong>{p.runs} ({p.balls}b)</strong>
              </div>
            )) : <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>No partnerships recorded yet.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LiveMatchPage({
  match,
  fullData,
  balls = [],
  loading,
  connectedStatus,
  staleInfo,
  bookmarked,
  reminded,
  onBack,
  onToggleBookmark,
  onToggleReminder,
  onNavigate,
  onOpenPlayer
}) {
  const [subTab, setSubTab] = useState('overview');
  const [scInnings, setScInnings] = useState(2);

  if (!match) return <EmptyState icon={Activity} title="Select a match" subtitle="Open any match from Match Center to view live scoring." action={<button className="btn btn-primary btn-sm" onClick={onBack}>Go to Match Center</button>} />;
  if (loading && !fullData) return <SkeletonGrid count={3} />;

  const inn1 = fullData?.innings1;
  const inn2 = fullData?.innings2;
  const activeInn = inn2 || inn1;
  const score = fullData?.score || {
    runs: balls.reduce((s, b) => s + Number(b.runs || 0), 0),
    wickets: balls.filter(b => b.isWicket).length,
    overs: '0.0',
    runRate: 0
  };
  const recentBalls = [...balls].slice(-12).reverse();
  const displayInnings = scInnings === 2 && inn2 ? 2 : 1;

  const overComparison = [];
  if (inn1) {
    const maxOv = Math.max(inn1.overSummaries?.length || 0, inn2?.overSummaries?.length || 0);
    for (let i = 0; i < maxOv; i++) {
      const o1 = inn1.overSummaries?.find(o => o.over === i);
      const o2 = inn2?.overSummaries?.find(o => o.over === i);
      overComparison.push({ over: i + 1, teamARuns: o1?.runs ?? null, teamBRuns: o2?.runs ?? null });
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <button className="btn btn-sm" onClick={onBack}><ArrowLeft size={14} /> All Matches</button>
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
          <button className={`btn btn-sm ${bookmarked ? 'active-pill' : ''}`} onClick={() => onToggleBookmark?.(match.id)}>
            <Bookmark size={14} fill={bookmarked ? 'currentColor' : 'none'} /> {bookmarked ? 'Bookmarked' : 'Bookmark'}
          </button>
          {match.status !== 'completed' && (
            <button className={`btn btn-sm ${reminded ? 'active-pill' : ''}`} onClick={() => onToggleReminder?.(match.id)}>
              <Bell size={14} fill={reminded ? 'currentColor' : 'none'} /> {reminded ? 'Reminder On' : 'Remind Me'}
            </button>
          )}
          <button className="btn btn-sm" onClick={() => onNavigate('ai')}><Sparkles size={14} /> Ask AI</button>
          <button className="btn btn-sm" onClick={() => onNavigate('predict')}><Target size={14} /> Predict</button>
        </div>
      </div>

      {staleInfo && (
        <div className="stale-banner">
          <Clock size={15} /> Offline / Cached view — showing last synced score from {formatDateTime(staleInfo)}. Live updates will resume when reconnected.
        </div>
      )}

      {/* Hero Live Scoreboard */}
      <section className="hero-board">
        <div className="hero-top">
          <div style={{ display: 'flex', gap: 7, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className={`badge ${match.status}`}>
              {match.status === 'live' && <span className="live-dot pulse" />} {match.status}
            </span>
            <span className="badge">{match.format}</span>
            <span className="badge">{match.category}</span>
          </div>
          <div className="hero-meta">
            <span>{match.seriesName || 'Krikbuzz Match'}</span>
            {match.venue && <><span>·</span><span><MapPin size={12} style={{ verticalAlign: 'middle' }} /> {match.venue}</span></>}
          </div>
        </div>

        <div className="hero-main">
          <div className="hero-team">
            <TeamMark name={match.teamA} logo={match.teamALogo} large />
            <div>
              <strong>{match.teamA}</strong>
              <small>{inn1 ? `${inn1.runs}/${inn1.wickets} (${inn1.overs} ov)` : 'Yet to bat'}</small>
            </div>
          </div>

          <div className="hero-score">
            <div className="big">{score.runs}<span>/{score.wickets}</span></div>
            <div className="sub">{score.overs} OVERS · INNINGS {fullData?.currentInnings || 1}</div>
          </div>

          <div className="hero-team away">
            <div>
              <strong>{match.teamB}</strong>
              <small>{inn2 ? `${inn2.runs}/${inn2.wickets} (${inn2.overs} ov)` : 'Yet to bat'}</small>
            </div>
            <TeamMark name={match.teamB} logo={match.teamBLogo} tone="blue" large />
          </div>
        </div>

        <div className="hero-status">
          {match.resultText
            ? `🏆 ${match.resultText}`
            : fullData?.target
              ? `${match.teamB} need ${fullData.remainingRuns} runs from ${fullData.remainingBalls} balls (Target ${fullData.target})`
              : match.tossWinner
                ? `${match.tossWinner} won the toss and elected to ${match.tossDecision || 'bat'}`
                : `${connectedStatus === 'online' ? 'Streaming live ball-by-ball updates' : 'Waiting for live updates'}`}
        </div>

        <div className="hero-stats">
          <div className="hero-stat"><span>CRR</span><strong>{score.runRate ?? 0}</strong></div>
          <div className="hero-stat"><span>RRR</span><strong>{fullData?.requiredRunRate ? fullData.requiredRunRate : '—'}</strong></div>
          <div className="hero-stat"><span>TARGET</span><strong>{fullData?.target || '—'}</strong></div>
          <div className="hero-stat"><span>PROJ. SCORE (EST.)</span><strong>{activeInn?.projectedScore?.currentRate ?? '—'}</strong></div>
          <div className="hero-stat"><span>PARTNERSHIP</span><strong>{activeInn?.currentPartnership ? `${activeInn.currentPartnership.runs} (${activeInn.currentPartnership.balls}b)` : '—'}</strong></div>
          <div className="hero-stat"><span>EXTRAS</span><strong>{activeInn?.extras?.total ?? 0}</strong></div>
        </div>
      </section>

      {/* Current Crease + Recent Balls */}
      <div className="grid-2" style={{ marginBottom: 16 }}>
        <div className="panel">
          <div className="panel-header">
            <div className="panel-title"><h3>At the Crease</h3><small>Live striker, non-striker &amp; current bowler</small></div>
            <span className="badge live">Innings {fullData?.currentInnings || 1}</span>
          </div>
          <div className="grid-3">
            <div className="stat-tile">
              <span>STRIKER ★</span>
              <strong style={{ fontSize: 15 }}>{activeInn?.striker?.name || '—'}</strong>
              <small>{activeInn?.striker ? `${activeInn.striker.runs} (${activeInn.striker.balls}b) · SR ${activeInn.striker.strikeRate}` : 'Awaiting data'}</small>
            </div>
            <div className="stat-tile">
              <span>NON-STRIKER</span>
              <strong style={{ fontSize: 15 }}>{activeInn?.nonStriker?.name || '—'}</strong>
              <small>{activeInn?.nonStriker ? `${activeInn.nonStriker.runs} (${activeInn.nonStriker.balls}b) · SR ${activeInn.nonStriker.strikeRate}` : 'Awaiting data'}</small>
            </div>
            <div className="stat-tile">
              <span>BOWLER</span>
              <strong style={{ fontSize: 15 }}>{activeInn?.currentBowler?.name || '—'}</strong>
              <small>{activeInn?.currentBowler ? `${activeInn.currentBowler.wickets}/${activeInn.currentBowler.runs} (${activeInn.currentBowler.overs} ov)` : 'Awaiting data'}</small>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div className="panel-title"><h3>Recent Deliveries</h3><small>Latest ball outcomes (newest first)</small></div>
            <span className="badge">#{balls.at(-1)?.seq || 0}</span>
          </div>
          <div className="balls-strip">
            {recentBalls.length ? recentBalls.map(b => (
              <BallPill key={b.seq} tag={b.eventTag} isWicket={b.isWicket} extraType={b.extraType} runs={b.runs} />
            )) : <span style={{ color: 'var(--muted)', fontSize: 12 }}>No deliveries bowled yet.</span>}
          </div>
          {activeInn?.projectedScore && (
            <div style={{ marginTop: 12, fontSize: 11.5, color: 'var(--muted)' }}>
              Projected (est.): <strong>@{activeInn.runRate} RPO: {activeInn.projectedScore.currentRate}</strong> · @8 RPO: {activeInn.projectedScore.atEight} · @10 RPO: {activeInn.projectedScore.atTen}
            </div>
          )}
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <nav className="subtabs" aria-label="Match sections">
        {[
          { id: 'overview', label: 'Commentary' },
          { id: 'scorecard', label: 'Scorecard' },
          { id: 'overs', label: 'Over Summary' },
          { id: 'squads', label: 'Squads & Venue' },
          { id: 'timeline', label: 'Timeline' },
          { id: 'analytics', label: 'Analytics' }
        ].map(t => (
          <button key={t.id} className={`subtab ${subTab === t.id ? 'active' : ''}`} onClick={() => setSubTab(t.id)}>{t.label}</button>
        ))}
      </nav>

      {subTab === 'overview' && (
        <div className="grid-main">
          <div className="panel">
            <div className="panel-header">
              <div className="panel-title"><div className="panel-icon"><Activity size={16} /></div><div><h3>Ball-by-Ball Commentary</h3><small>Live feed with AI-assisted commentary</small></div></div>
              <span className="badge live">{balls.length} balls</span>
            </div>
            <div className="feed-list">
              {recentBalls.length ? [...balls].slice(-30).reverse().map(b => (
                <article key={b.seq} className="feed-item">
                  <BallPill tag={b.eventTag} isWicket={b.isWicket} extraType={b.extraType} runs={b.runs} />
                  <div className="feed-copy">
                    <strong>{b.commentary || (b.isWicket ? 'Wicket!' : `${b.runs} run(s) off the delivery`)}</strong>
                    <small>
                      Inn {b.innings} · Over {Number(b.over || 0) + 1}.{b.ball}
                      {b.strikerName ? ` · ${b.strikerName}` : ''}
                      {b.bowlerName ? ` vs ${b.bowlerName}` : ''}
                      {b.extraType ? ` · ${b.extraType}` : ''}
                    </small>
                  </div>
                </article>
              )) : <EmptyState icon={Activity} title="Waiting for first ball" subtitle="Live commentary will stream in here." />}
            </div>
          </div>

          <div style={{ display: 'grid', gap: 14 }}>
            <WinProbabilityCard winProbability={fullData?.winProbability} />
            <div className="panel">
              <div className="panel-header">
                <div className="panel-title"><div className="panel-icon purple"><Flame size={16} /></div><div><h3>Phase Breakdown</h3><small>Powerplay, Middle &amp; Death overs</small></div></div>
              </div>
              {activeInn?.phases ? (
                <div className="grid-3">
                  <StatTile label="POWERPLAY" value={`${activeInn.phases.powerplay.runs}/${activeInn.phases.powerplay.wickets}`} hint={`RR ${activeInn.phases.powerplay.runRate}`} />
                  <StatTile label="MIDDLE" value={`${activeInn.phases.middle.runs}/${activeInn.phases.middle.wickets}`} hint={`RR ${activeInn.phases.middle.runRate}`} />
                  <StatTile label="DEATH" value={`${activeInn.phases.death.runs}/${activeInn.phases.death.wickets}`} hint={`RR ${activeInn.phases.death.runRate}`} />
                </div>
              ) : <p style={{ fontSize: 12, color: 'var(--muted)' }}>No phase data yet.</p>}
            </div>
          </div>
        </div>
      )}

      {subTab === 'scorecard' && (
        <div>
          <div className="filter-group" style={{ marginBottom: 14 }}>
            <button className={`btn btn-sm ${displayInnings === 1 ? 'active-pill' : ''}`} style={{ border: 0 }} onClick={() => setScInnings(1)}>
              {match.teamA} Innings {inn1 ? `(${inn1.runs}/${inn1.wickets})` : ''}
            </button>
            <button className={`btn btn-sm ${displayInnings === 2 ? 'active-pill' : ''}`} style={{ border: 0 }} onClick={() => setScInnings(2)} disabled={!inn2}>
              {match.teamB} Innings {inn2 ? `(${inn2.runs}/${inn2.wickets})` : '(Yet to bat)'}
            </button>
          </div>
          {displayInnings === 1
            ? <ScorecardTable inningsData={inn1} teamName={match.teamA} bowlingTeamName={match.teamB} />
            : <ScorecardTable inningsData={inn2} teamName={match.teamB} bowlingTeamName={match.teamA} />}
        </div>
      )}

      {subTab === 'overs' && (
        <div className="grid-2">
          {[{ label: match.teamA, data: inn1 }, { label: match.teamB, data: inn2 }].map(side => (
            <div key={side.label} className="panel">
              <div className="panel-header"><h3>{side.label} Over-by-Over</h3></div>
              {side.data?.overSummaries?.length ? (
                <div style={{ display: 'grid', gap: 10, maxHeight: 500, overflowY: 'auto' }}>
                  {[...side.data.overSummaries].reverse().map(ov => (
                    <div key={ov.over} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingBottom: 10, borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
                      <div>
                        <strong>Over {ov.displayOver}</strong>
                        <small style={{ display: 'block', color: 'var(--muted)', fontSize: 11 }}>{ov.bowlerName || 'Bowler'} · Total: {ov.cumulativeRuns}/{ov.cumulativeWickets}</small>
                      </div>
                      <div className="balls-strip">
                        {ov.balls.map(b => <BallPill key={b.seq} tag={b.tag} isWicket={b.isWicket} extraType={b.extraType} runs={b.runs} />)}
                      </div>
                      <span className="badge">{ov.runs} runs</span>
                    </div>
                  ))}
                </div>
              ) : <p style={{ fontSize: 12, color: 'var(--muted)' }}>No overs completed yet.</p>}
            </div>
          ))}
        </div>
      )}

      {subTab === 'squads' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="panel">
            <div className="panel-header"><div className="panel-title"><div className="panel-icon blue"><MapPin size={16} /></div><div><h3>Venue &amp; Match Info</h3></div></div></div>
            <div className="grid-4">
              <StatTile label="VENUE" value={match.venue || 'TBD'} />
              <StatTile label="FORMAT" value={`${match.format} (${match.maxOvers || 20} ov)`} />
              <StatTile label="SERIES" value={match.seriesName || 'Bilateral Series'} />
              <StatTile label="SCHEDULED" value={formatDateTime(match.scheduledAt)} />
            </div>
          </div>

          <div className="grid-2">
            {[{ team: fullData?.squads?.teamA, fallbackName: match.teamA }, { team: fullData?.squads?.teamB, fallbackName: match.teamB }].map(({ team, fallbackName }, idx) => (
              <div key={idx} className="panel">
                <div className="panel-header">
                  <div className="panel-title"><TeamMark name={team?.name || fallbackName} tone={idx === 1 ? 'blue' : 'green'} /><div><h3>{team?.name || fallbackName} Squad</h3><small>{team?.coach ? `Coach: ${team.coach}` : 'Playing Squad'}</small></div></div>
                </div>
                {team?.players?.length ? (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {team.players.map(p => (
                      <button
                        key={p.id}
                        className="btn"
                        style={{ justifyContent: 'space-between', width: '100%' }}
                        onClick={() => onOpenPlayer?.(p.id)}
                      >
                        <span style={{ textAlign: 'left' }}>
                          <strong>{p.name}{p.isCaptain ? ' (C)' : ''}</strong>
                          <small style={{ display: 'block', color: 'var(--muted)', fontSize: 10.5 }}>{p.role} · {p.battingStyle}</small>
                        </span>
                        <span className="badge">#{p.jerseyNo || '-'}</span>
                      </button>
                    ))}
                  </div>
                ) : <EmptyState icon={Users} title="Squad not linked yet" subtitle="Admin can associate teams with squads in PostgreSQL." />}
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'timeline' && (
        <div className="panel">
          <div className="panel-header">
            <div className="panel-title"><div className="panel-icon gold"><Zap size={16} /></div><div><h3>Match Timeline</h3><small>Key wickets, boundaries &amp; milestones</small></div></div>
          </div>
          {[...(inn1?.timeline || []), ...(inn2?.timeline || [])].length ? (
            <div className="feed-list">
              {[...(inn1?.timeline || []).map(e => ({ ...e, inn: 1 })), ...(inn2?.timeline || []).map(e => ({ ...e, inn: 2 }))]
                .reverse()
                .slice(0, 40)
                .map((ev, idx) => (
                  <div key={`${ev.inn}-${ev.seq}-${idx}`} className="feed-item">
                    <span className={`badge ${ev.type === 'wicket' ? 'danger' : ev.type === 'milestone' ? 'estimated' : 'live'}`}>
                      Inn {ev.inn} · {ev.over}
                    </span>
                    <div className="feed-copy">
                      <strong>{ev.label}</strong>
                      <small>{ev.detail}</small>
                    </div>
                  </div>
                ))}
            </div>
          ) : <EmptyState icon={CalendarDays} title="No major events yet" subtitle="Wickets, 4s, 6s, and team milestones appear here." />}
        </div>
      )}

      {subTab === 'analytics' && (
        <div className="grid-2">
          <div className="panel">
            <div className="panel-header"><div className="panel-title"><BarChart3 size={16} /><h3>Run Progression (Worm)</h3></div></div>
            <RunWormChart series1={inn1?.runProgression || []} series2={inn2?.runProgression || []} labelA={match.teamA} labelB={match.teamB} />
          </div>
          <div className="panel">
            <div className="panel-header"><div className="panel-title"><Shield size={16} /><h3>Over-by-Over Runs</h3></div></div>
            <OverManhattanChart overComparison={overComparison} labelA={match.teamA} labelB={match.teamB} />
          </div>
        </div>
      )}
    </div>
  );
}
