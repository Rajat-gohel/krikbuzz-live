import { useEffect, useState } from 'react';
import { Target, Trophy, Zap, HelpCircle, CheckCircle2, Flame, Lock } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { EmptyState, TeamMark } from '../components/UI.jsx';

export default function PredictionsPage({ match, matches = [], onSelectMatch, token, notify, onRequireAuth }) {
  const [tab, setTab] = useState('predict'); // 'predict' | 'challenges' | 'quiz' | 'leaderboard'
  const [overBucket, setOverBucket] = useState('6-10');
  const [predInfo, setPredInfo] = useState(null);
  const [playerPick, setPlayerPick] = useState('');
  const [pool, setPool] = useState([]);
  const [challenges, setChallenges] = useState([]);
  const [quiz, setQuiz] = useState([]);
  const [predLB, setPredLB] = useState([]);
  const [quizLB, setQuizLB] = useState([]);

  const loadAll = async () => {
    if (match?.id) {
      apiFetch(`/api/matches/${match.id}/match-predictions`, {}, token).then(setPredInfo).catch(() => {});
      apiFetch(`/api/matches/${match.id}/fantasy`, {}, token).then(r => {
        setPool(r.pool || []);
        if (!playerPick && r.pool?.[0]) setPlayerPick(r.pool[0].name);
      }).catch(() => {});
    }
    apiFetch('/api/challenges', {}, token).then(r => setChallenges(r.challenges || [])).catch(() => {});
    apiFetch('/api/quiz', {}, token).then(r => setQuiz(r.questions || [])).catch(() => {});
    apiFetch('/api/predictions/leaderboard').then(r => setPredLB(r.leaderboard || [])).catch(() => {});
    apiFetch('/api/quiz/leaderboard').then(r => setQuizLB(r.leaderboard || [])).catch(() => {});
  };

  useEffect(() => { loadAll(); }, [match?.id, token]);

  const requireAuth = () => {
    if (!token) { notify('Please sign in first.', 'error'); onRequireAuth?.(); return false; }
    return true;
  };

  const submitOverPrediction = async () => {
    if (!requireAuth() || !match) return;
    try {
      const nextOver = Math.floor((match.score?.legalBalls || 0) / 6) + 1;
      await apiFetch(`/api/matches/${match.id}/predictions`, {
        method: 'POST',
        body: JSON.stringify({ innings: match.currentInnings || 1, over: nextOver, bucket: overBucket })
      }, token);
      notify(`Over ${nextOver + 1} prediction (${overBucket} runs) locked in!`, 'success');
      loadAll();
    } catch (e) { notify(e.message, 'error'); }
  };

  const submitMatchPred = async (type, selection) => {
    if (!requireAuth() || !match) return;
    try {
      await apiFetch(`/api/matches/${match.id}/match-predictions`, {
        method: 'POST',
        body: JSON.stringify({ type, selection })
      }, token);
      notify(`${type.toUpperCase()} prediction saved: ${selection}`, 'success');
      loadAll();
    } catch (e) { notify(e.message, 'error'); }
  };

  const claimChallenge = async (id) => {
    if (!requireAuth()) return;
    try {
      await apiFetch(`/api/challenges/${id}/claim`, { method: 'POST' }, token);
      notify('Challenge reward claimed!', 'success');
      loadAll();
    } catch (e) { notify(e.message, 'error'); }
  };

  const answerQuiz = async (questionId, selectedOption) => {
    if (!requireAuth()) return;
    try {
      const res = await apiFetch('/api/quiz/answer', {
        method: 'POST',
        body: JSON.stringify({ questionId, selectedOption })
      }, token);
      notify(res.attempt.isCorrect ? `Correct! +${res.attempt.pointsEarned} pts` : 'Not quite right — check the explanation!', res.attempt.isCorrect ? 'success' : 'info');
      loadAll();
    } catch (e) { notify(e.message, 'error'); }
  };

  const myPred = (type) => predInfo?.myPredictions?.find(p => p.type === type);

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="section-kicker">Predictions &amp; Gaming</div>
          <h1>Call the <em>moment.</em></h1>
          <p>Server-validated deadlines, duplicate prevention, daily challenges, cricket quiz, and live leaderboards.</p>
        </div>
        {match && (
          <select className="select" style={{ width: 'auto', minWidth: 220 }} value={match.id} onChange={e => {
            const m = matches.find(x => x.id === e.target.value);
            if (m) onSelectMatch(m);
          }}>
            {matches.map(m => <option key={m.id} value={m.id}>{m.teamA} vs {m.teamB} ({m.status})</option>)}
          </select>
        )}
      </div>

      <nav className="subtabs">
        {[
          { id: 'predict', label: 'Match Predictions' },
          { id: 'challenges', label: `Daily Challenges (${challenges.length})` },
          { id: 'quiz', label: `Cricket Quiz (${quiz.length})` },
          { id: 'leaderboard', label: 'Leaderboards' }
        ].map(t => (
          <button key={t.id} className={`subtab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </nav>

      {tab === 'predict' && match && (
        <div className="grid-2">
          {/* Over Runs Prediction */}
          <div className="panel">
            <div className="panel-header">
              <div className="panel-title"><div className="panel-icon"><Target size={16} /></div><div><h3>Next Over Runs</h3><small>10 pts exact · 3 pts adjacent bucket</small></div></div>
              <span className="badge live">Inn {match.currentInnings || 1}</span>
            </div>
            <div className="grid-3" style={{ marginBottom: 14 }}>
              {['0-5', '6-10', '11+'].map(b => (
                <button key={b} className={`btn ${overBucket === b ? 'active-pill' : ''}`} style={{ padding: '16px 8px', flexDirection: 'column' }} onClick={() => setOverBucket(b)}>
                  <strong style={{ fontSize: 18 }}>{b}</strong>
                  <small style={{ fontSize: 10 }}>RUNS</small>
                </button>
              ))}
            </div>
            <button className="btn btn-primary" style={{ width: '100%' }} onClick={submitOverPrediction} disabled={match.status === 'completed'}>
              <Zap size={15} /> Submit Over Prediction
            </button>
          </div>

          {/* Match Winner Prediction */}
          <div className="panel">
            <div className="panel-header">
              <div className="panel-title"><div className="panel-icon gold"><Trophy size={16} /></div><div><h3>Match Winner</h3><small>30 points · Locks after Innings 1</small></div></div>
              {!predInfo?.deadlines?.winnerOpen && <span className="badge danger"><Lock size={11} /> Locked</span>}
            </div>
            <div className="grid-2" style={{ marginBottom: 10 }}>
              {[match.teamA, match.teamB].map(team => {
                const picked = myPred('winner')?.selection === team;
                const votes = predInfo?.tally?.winner?.[team] || 0;
                return (
                  <button key={team} className={`btn ${picked ? 'active-pill' : ''}`} style={{ padding: 14, flexDirection: 'column' }} disabled={!predInfo?.deadlines?.winnerOpen || Boolean(myPred('winner'))} onClick={() => submitMatchPred('winner', team)}>
                    <strong>{team}</strong>
                    <small style={{ color: 'var(--muted)' }}>{votes} vote(s)</small>
                  </button>
                );
              })}
            </div>
            {myPred('winner') && <small style={{ color: 'var(--green-bright)' }}>Your pick: <strong>{myPred('winner').selection}</strong></small>}
          </div>

          {/* Toss Prediction */}
          <div className="panel">
            <div className="panel-header">
              <div className="panel-title"><div className="panel-icon blue"><Flame size={16} /></div><div><h3>Toss Winner</h3><small>15 points · Locks before first ball</small></div></div>
              {!predInfo?.deadlines?.tossOpen && <span className="badge danger"><Lock size={11} /> Locked</span>}
            </div>
            <div className="grid-2">
              {[match.teamA, match.teamB].map(team => {
                const picked = myPred('toss')?.selection === team;
                return (
                  <button key={team} className={`btn ${picked ? 'active-pill' : ''}`} style={{ padding: 14 }} disabled={!predInfo?.deadlines?.tossOpen || Boolean(myPred('toss'))} onClick={() => submitMatchPred('toss', team)}>
                    {team}
                  </button>
                );
              })}
            </div>
            {myPred('toss') && <small style={{ display: 'block', marginTop: 8, color: 'var(--green-bright)' }}>Your pick: <strong>{myPred('toss').selection}</strong></small>}
          </div>

          {/* Player Performance Prediction */}
          <div className="panel">
            <div className="panel-header">
              <div className="panel-title"><div className="panel-icon purple"><Zap size={16} /></div><div><h3>Top Performer</h3><small>25 points · Top batter or bowler</small></div></div>
              {!predInfo?.deadlines?.playerOpen && <span className="badge danger"><Lock size={11} /> Locked</span>}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <select className="select" value={playerPick} onChange={e => setPlayerPick(e.target.value)} disabled={!predInfo?.deadlines?.playerOpen || Boolean(myPred('player'))}>
                {pool.map(p => <option key={p.id} value={p.name}>{p.name} ({p.role})</option>)}
              </select>
              <button className="btn btn-primary" disabled={!playerPick || !predInfo?.deadlines?.playerOpen || Boolean(myPred('player'))} onClick={() => submitMatchPred('player', playerPick)}>Lock In</button>
            </div>
            {myPred('player') && <small style={{ display: 'block', marginTop: 8, color: 'var(--green-bright)' }}>Your pick: <strong>{myPred('player').selection}</strong></small>}
          </div>
        </div>
      )}

      {tab === 'challenges' && (
        <div className="grid-2">
          {challenges.map(c => (
            <div key={c.id} className="panel" style={{ display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0 }}>{c.title}</h3>
                <span className="badge estimated">+{c.points} pts</span>
              </div>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>{c.description}</p>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <small>Progress: <strong>{c.currentProgress}/{c.targetCount}</strong></small>
                {c.completed ? (
                  <span className="badge live"><CheckCircle2 size={12} /> Claimed</span>
                ) : (
                  <button className="btn btn-sm btn-primary" disabled={!c.canClaim} onClick={() => claimChallenge(c.id)}>
                    {c.canClaim ? 'Claim Reward' : 'In Progress'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'quiz' && (
        <div style={{ display: 'grid', gap: 14 }}>
          {quiz.map((q, idx) => (
            <div key={q.id} className="panel">
              <div className="panel-header">
                <div className="panel-title"><div className="panel-icon purple"><HelpCircle size={16} /></div><div><h3>Q{idx + 1}. {q.question}</h3><small>{q.category} · {q.difficulty}</small></div></div>
                <span className="badge estimated">{q.points} pts</span>
              </div>
              <div className="grid-2">
                {(q.options || []).map((opt, optIdx) => {
                  const chosen = q.selectedOption === optIdx;
                  const isCorrect = q.attempted && q.correctOption === optIdx;
                  return (
                    <button
                      key={optIdx}
                      className={`btn ${isCorrect ? 'active-pill' : ''}`}
                      style={{
                        justifyContent: 'flex-start',
                        borderColor: q.attempted && chosen && !q.isCorrect ? '#f43f5e' : undefined
                      }}
                      disabled={q.attempted}
                      onClick={() => answerQuiz(q.id, optIdx)}
                    >
                      {opt} {isCorrect ? '✓' : chosen && q.attempted && !q.isCorrect ? '✗' : ''}
                    </button>
                  );
                })}
              </div>
              {q.attempted && q.explanation && (
                <div style={{ marginTop: 10, fontSize: 12, color: 'var(--text-secondary)', background: 'var(--surface-2)', padding: '9px 12px', borderRadius: 9 }}>
                  {q.explanation}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'leaderboard' && (
        <div className="grid-2">
          <div className="panel">
            <div className="panel-header"><h3>Prediction Leaderboard</h3><span className="badge live">Global</span></div>
            {predLB.length ? predLB.map(r => (
              <div key={r.user?.id || r.rank} style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                <strong style={{ width: 24, color: r.rank <= 3 ? '#f59e0b' : 'var(--muted)' }}>#{r.rank}</strong>
                <TeamMark name={r.user?.name} />
                <div style={{ flex: 1 }}>
                  <strong>{r.user?.name}</strong>
                  <small style={{ display: 'block', color: 'var(--muted)' }}>{r.predictions} prediction(s)</small>
                </div>
                <strong style={{ color: 'var(--green-bright)' }}>{r.points} pts</strong>
              </div>
            )) : <EmptyState icon={Trophy} title="No predictions scored yet" subtitle="Be the first fan on the board!" />}
          </div>

          <div className="panel">
            <div className="panel-header"><h3>Quiz Leaderboard</h3><span className="badge ai">Trivia</span></div>
            {quizLB.length ? quizLB.map(r => (
              <div key={r.user?.id || r.rank} style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                <strong style={{ width: 24, color: r.rank <= 3 ? '#f59e0b' : 'var(--muted)' }}>#{r.rank}</strong>
                <TeamMark name={r.user?.name} tone="blue" />
                <div style={{ flex: 1 }}>
                  <strong>{r.user?.name}</strong>
                  <small style={{ display: 'block', color: 'var(--muted)' }}>{r.correct}/{r.attempted} correct</small>
                </div>
                <strong style={{ color: 'var(--purple)' }}>{r.points} pts</strong>
              </div>
            )) : <EmptyState icon={HelpCircle} title="No quiz scores yet" subtitle="Answer questions in the Cricket Quiz tab!" />}
          </div>
        </div>
      )}
    </div>
  );
}
