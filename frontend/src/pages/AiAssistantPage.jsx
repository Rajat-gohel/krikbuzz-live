import { useEffect, useState } from 'react';
import { Sparkles, Send, FileText, Users, Lightbulb, HelpCircle, Activity, UserCheck, Award } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { EmptyState } from '../components/UI.jsx';

const MODES = [
  { id: 'ask', label: 'Ask the Match', icon: Sparkles },
  { id: 'summary', label: 'Live Summary', icon: FileText },
  { id: 'commentary', label: 'AI Commentary', icon: Activity },
  { id: 'player', label: 'Player Analysis', icon: UserCheck },
  { id: 'teams', label: 'Team Comparison', icon: Users },
  { id: 'insights', label: 'Match Insights', icon: Lightbulb },
  { id: 'postmatch', label: 'Post-Match', icon: Award },
  { id: 'general', label: 'Cricket Q&A', icon: HelpCircle }
];

export default function AiAssistantPage({ match, matches = [], onSelectMatch, notify }) {
  const [mode, setMode] = useState('ask');
  const [question, setQuestion] = useState('Who has the highest score and what is the required run rate?');
  const [playerName, setPlayerName] = useState('');
  const [pool, setPool] = useState([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!match?.id) return;
    apiFetch(`/api/matches/${match.id}/fantasy`).then(r => {
      setPool(r.pool || []);
      if (r.pool?.[0]) setPlayerName(r.pool[0].name);
    }).catch(() => {});
  }, [match?.id]);

  const runAction = async (overrideMode = mode, overrideQ = question) => {
    setBusy(true);
    try {
      let data;
      if (overrideMode === 'ask') {
        data = await apiFetch(`/api/ai/matches/${match.id}/ask`, { method: 'POST', body: JSON.stringify({ question: overrideQ }) });
        setResult({ title: 'Ask the Match', text: data.answer, source: data.source, aiGenerated: data.aiGenerated });
      } else if (overrideMode === 'summary') {
        data = await apiFetch(`/api/ai/matches/${match.id}/summary`, { method: 'POST', body: JSON.stringify({ postMatch: false }) });
        setResult({ title: 'AI Match Summary', text: data.content, source: data.source, aiGenerated: data.aiGenerated });
      } else if (overrideMode === 'postmatch') {
        data = await apiFetch(`/api/ai/matches/${match.id}/post-match`, { method: 'POST' });
        setResult({ title: 'AI Post-Match Analysis', text: data.content, source: data.source, aiGenerated: data.aiGenerated });
      } else if (overrideMode === 'commentary') {
        data = await apiFetch(`/api/ai/matches/${match.id}/commentary`, { method: 'POST' });
        setResult({ title: 'AI Latest Ball Commentary', text: data.content, source: data.source, aiGenerated: data.aiGenerated });
      } else if (overrideMode === 'player') {
        data = await apiFetch(`/api/ai/matches/${match.id}/player-analysis`, { method: 'POST', body: JSON.stringify({ playerName }) });
        setResult({ title: `Player Analysis: ${playerName}`, text: data.content, source: data.source, aiGenerated: data.aiGenerated });
      } else if (overrideMode === 'teams') {
        data = await apiFetch(`/api/ai/matches/${match.id}/compare-teams`, { method: 'POST' });
        setResult({ title: 'AI Team Comparison', text: data.content, source: data.source, aiGenerated: data.aiGenerated });
      } else if (overrideMode === 'insights') {
        data = await apiFetch(`/api/ai/matches/${match.id}/insights`, { method: 'POST' });
        setResult({ title: 'AI Match Insights', text: data.content, source: data.source, aiGenerated: data.aiGenerated });
      } else if (overrideMode === 'general') {
        data = await apiFetch('/api/ai/question', { method: 'POST', body: JSON.stringify({ question: overrideQ }) });
        setResult({ title: 'Cricket Knowledge Answer', text: data.answer, source: data.source, aiGenerated: data.aiGenerated });
      }
    } catch (e) { notify(e.message, 'error'); }
    finally { setBusy(false); }
  };

  if (!match) return <EmptyState icon={Sparkles} title="Select a match" subtitle="Pick any match to launch the grounded Gemini AI assistant." />;

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="section-kicker">AI Cricket Assistant</div>
          <h1>Grounded <em>Gemini</em> insights.</h1>
          <p>Routed securely through the backend with live PostgreSQL match context. Never exposes API keys or fabricates stats.</p>
        </div>
        <select className="select" style={{ width: 'auto', minWidth: 220 }} value={match.id} onChange={e => {
          const m = matches.find(x => x.id === e.target.value);
          if (m) onSelectMatch(m);
        }}>
          {matches.map(m => <option key={m.id} value={m.id}>{m.teamA} vs {m.teamB}</option>)}
        </select>
      </div>

      <div className="grid-4" style={{ marginBottom: 16 }}>
        {MODES.map(m => {
          const Icon = m.icon;
          return (
            <button
              key={m.id}
              className={`btn ${mode === m.id ? 'active-pill' : ''}`}
              style={{ justifyContent: 'flex-start', padding: '12px 14px' }}
              onClick={() => {
                setMode(m.id);
                if (!['ask', 'general', 'player'].includes(m.id)) runAction(m.id);
              }}
            >
              <Icon size={16} /> {m.label}
            </button>
          );
        })}
      </div>

      <div className="panel" style={{ display: 'grid', gap: 16 }}>
        {(mode === 'ask' || mode === 'general') && (
          <>
            <form onSubmit={e => { e.preventDefault(); runAction(mode, question); }} style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <input
                className="input"
                style={{ flex: 1, minWidth: 220 }}
                value={question}
                onChange={e => setQuestion(e.target.value)}
                placeholder={mode === 'ask' ? 'Ask about score, run rate, batters, bowlers, powerplay...' : 'Ask about cricket rules, strategies, formats...'}
              />
              <button className="btn btn-primary" disabled={busy || question.trim().length < 3}>
                <Send size={15} /> {busy ? 'Thinking...' : 'Ask AI'}
              </button>
            </form>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {(mode === 'ask'
                ? ['What is the current run rate?', 'Who is the top batter?', 'Who has the best bowling figures?', 'How many wickets have fallen?']
                : ['Explain Duckworth-Lewis-Stern (DLS)', 'What is a Powerplay in T20?', 'Difference between bye and leg bye?']
              ).map(s => (
                <button key={s} className="btn btn-sm btn-pill" onClick={() => { setQuestion(s); runAction(mode, s); }}>{s}</button>
              ))}
            </div>
          </>
        )}

        {mode === 'player' && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <select className="select" style={{ flex: 1, minWidth: 200 }} value={playerName} onChange={e => setPlayerName(e.target.value)}>
              {pool.map(p => <option key={p.id} value={p.name}>{p.name} ({p.teamName} · {p.role})</option>)}
            </select>
            <button className="btn btn-primary" disabled={busy || !playerName} onClick={() => runAction('player')}>
              <Sparkles size={15} /> {busy ? 'Analyzing...' : 'Analyze Player'}
            </button>
          </div>
        )}

        {!['ask', 'general', 'player'].includes(mode) && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <span style={{ color: 'var(--muted)', fontSize: 13 }}>Click generate to refresh analysis from the latest stored deliveries.</span>
            <button className="btn btn-primary" disabled={busy} onClick={() => runAction(mode)}>
              <Sparkles size={15} /> {busy ? 'Generating...' : 'Regenerate'}
            </button>
          </div>
        )}

        {result ? (
          <div style={{ background: 'var(--surface-2)', border: '1px solid rgba(167,139,250,0.32)', borderRadius: 14, padding: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
              <strong style={{ display: 'flex', alignItems: 'center', gap: 7, color: 'var(--purple)' }}>
                <Sparkles size={16} /> {result.title}
              </strong>
              <span className={`badge ${result.aiGenerated ? 'ai' : 'estimated'}`}>
                {result.aiGenerated ? 'Gemini AI (Grounded)' : 'Database Summary Fallback'}
              </span>
            </div>
            <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65, fontSize: 13.5 }}>{result.text}</div>
          </div>
        ) : (
          <EmptyState icon={Sparkles} title="Ready to analyze" subtitle="Choose an AI mode or ask a question about the selected match." />
        )}
      </div>
    </div>
  );
}
