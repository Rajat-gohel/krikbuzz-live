import { useEffect, useState } from 'react';
import { Shield, Star, Trophy, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { EmptyState, StatTile, TeamMark } from '../components/UI.jsx';

export default function FantasyPage({ match, matches = [], onSelectMatch, token, notify, onRequireAuth }) {
  const [pool, setPool] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [captainId, setCaptainId] = useState('');
  const [viceCaptainId, setViceCaptainId] = useState('');
  const [teamName, setTeamName] = useState('Krikbuzz XI');
  const [myTeam, setMyTeam] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [saving, setSaving] = useState(false);

  const loadFantasy = async () => {
    if (!match?.id) return;
    try {
      const [f, lb] = await Promise.all([
        apiFetch(`/api/matches/${match.id}/fantasy`, {}, token),
        apiFetch(`/api/matches/${match.id}/fantasy/leaderboard`)
      ]);
      setPool(f.pool || []);
      setMyTeam(f.myTeam || null);
      setLeaderboard(lb.leaderboard || []);
      if (f.myTeam) {
        setTeamName(f.myTeam.name || 'Krikbuzz XI');
        setSelectedIds(Array.isArray(f.myTeam.playerIds) ? f.myTeam.playerIds : []);
        setCaptainId(f.myTeam.captainId || '');
        setViceCaptainId(f.myTeam.viceCaptainId || '');
      }
    } catch { /* ignore */ }
  };

  useEffect(() => { loadFantasy(); }, [match?.id, token]);

  const togglePlayer = (id) => {
    setSelectedIds(prev => {
      if (prev.includes(id)) {
        if (captainId === id) setCaptainId('');
        if (viceCaptainId === id) setViceCaptainId('');
        return prev.filter(x => x !== id);
      }
      if (prev.length >= 11) {
        notify('Maximum 11 players allowed in Fantasy XI.', 'error');
        return prev;
      }
      return [...prev, id];
    });
  };

  const selectedPlayers = pool.filter(p => selectedIds.includes(p.id));
  const usedCredits = selectedPlayers.reduce((s, p) => s + Number(p.basePrice || 8.5), 0);
  const remainingCredits = Number((110 - usedCredits).toFixed(1));

  const saveTeam = async () => {
    if (!token) { notify('Please sign in to save your Fantasy XI.', 'error'); onRequireAuth?.(); return; }
    if (selectedIds.length !== 11) { notify('Please select exactly 11 players.', 'error'); return; }
    if (!captainId || !viceCaptainId || captainId === viceCaptainId) {
      notify('Pick distinct Captain (2x) and Vice-Captain (1.5x).', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch(`/api/matches/${match.id}/fantasy`, {
        method: 'POST',
        body: JSON.stringify({ name: teamName, playerIds: selectedIds, captainId, viceCaptainId })
      }, token);
      setMyTeam(res.team);
      notify(`Fantasy XI saved! Live points: ${res.team.totalPoints}`, 'success');
      loadFantasy();
    } catch (e) { notify(e.message, 'error'); }
    finally { setSaving(false); }
  };

  if (!match) return <EmptyState icon={Shield} title="Select a match" subtitle="Pick a match with squads to build your Fantasy XI." />;

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="section-kicker">Fantasy Cricket</div>
          <h1>Build your <em>Fantasy XI.</em></h1>
          <p>Select 11 players under 110.0 credits. Captain scores 2x and Vice-Captain scores 1.5x from live PostgreSQL stats.</p>
        </div>
        <select className="select" style={{ width: 'auto', minWidth: 220 }} value={match.id} onChange={e => {
          const m = matches.find(x => x.id === e.target.value);
          if (m) onSelectMatch(m);
        }}>
          {matches.map(m => <option key={m.id} value={m.id}>{m.teamA} vs {m.teamB}</option>)}
        </select>
      </div>

      <div className="grid-4" style={{ marginBottom: 16 }}>
        <StatTile label="SELECTED" value={`${selectedIds.length} / 11`} />
        <StatTile label="CREDITS LEFT" value={remainingCredits} hint={`Used ${usedCredits.toFixed(1)} / 110.0`} />
        <StatTile label="CAPTAIN (2x)" value={pool.find(p => p.id === captainId)?.name || '—'} />
        <StatTile label="MY LIVE POINTS" value={myTeam?.totalPoints ?? 0} hint="Auto-scored from DB" />
      </div>

      <div className="grid-main">
        <div className="panel">
          <div className="panel-header">
            <h3>Player Pool ({pool.length})</h3>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input className="input" style={{ width: 170 }} value={teamName} onChange={e => setTeamName(e.target.value)} placeholder="Team name" />
              <button className="btn btn-primary" onClick={saveTeam} disabled={saving || selectedIds.length !== 11}>
                <CheckCircle2 size={15} /> {saving ? 'Saving...' : 'Save XI'}
              </button>
            </div>
          </div>

          {!pool.length ? (
            <EmptyState icon={Shield} title="No squad available for this match" subtitle="Try selecting India vs Australia or Mumbai vs Chennai." />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr><th>Player</th><th>Team</th><th>Role</th><th className="num">Cr</th><th className="num">Action</th></tr>
                </thead>
                <tbody>
                  {pool.map(p => {
                    const picked = selectedIds.includes(p.id);
                    const isC = captainId === p.id;
                    const isVC = viceCaptainId === p.id;
                    return (
                      <tr key={p.id} style={picked ? { background: 'var(--green-soft)' } : undefined}>
                        <td><strong>{p.name}</strong></td>
                        <td>{p.teamName}</td>
                        <td><span className="badge">{p.role}</span></td>
                        <td className="num">{p.basePrice}</td>
                        <td className="num" style={{ display: 'flex', justifyContent: 'flex-end', gap: 5 }}>
                          {picked && (
                            <>
                              <button className={`btn btn-sm ${isC ? 'btn-primary' : ''}`} onClick={() => setCaptainId(p.id)} title="Set Captain (2x)">C</button>
                              <button className={`btn btn-sm ${isVC ? 'active-pill' : ''}`} onClick={() => setViceCaptainId(p.id)} title="Set Vice-Captain (1.5x)">VC</button>
                            </>
                          )}
                          <button className={`btn btn-sm ${picked ? 'btn-danger' : ''}`} onClick={() => togglePlayer(p.id)}>
                            {picked ? 'Remove' : 'Add'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div style={{ display: 'grid', gap: 14 }}>
          <div className="panel">
            <div className="panel-header"><div className="panel-title"><Star size={16} color="#f59e0b" /><h3>My Saved XI</h3></div></div>
            {myTeam?.breakdown?.length ? (
              <div style={{ display: 'grid', gap: 7 }}>
                {myTeam.breakdown.map(p => (
                  <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, paddingBottom: 6, borderBottom: '1px solid var(--border)' }}>
                    <span>
                      <strong>{p.name}</strong>
                      {p.isCaptain && <span className="badge estimated" style={{ marginLeft: 5 }}>C 2x</span>}
                      {p.isViceCaptain && <span className="badge upcoming" style={{ marginLeft: 5 }}>VC 1.5x</span>}
                    </span>
                    <strong style={{ color: 'var(--green-bright)' }}>{p.points} pts</strong>
                  </div>
                ))}
              </div>
            ) : <p style={{ fontSize: 12, color: 'var(--muted)' }}>Pick 11 players, set C &amp; VC, then click Save XI.</p>}
          </div>

          <div className="panel">
            <div className="panel-header"><div className="panel-title"><Trophy size={16} color="#f59e0b" /><h3>Fantasy Leaderboard</h3></div></div>
            {leaderboard.length ? leaderboard.map(row => (
              <div key={row.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                <strong style={{ width: 22 }}>#{row.rank}</strong>
                <TeamMark name={row.user?.name} />
                <div style={{ flex: 1 }}><strong>{row.name}</strong><small style={{ display: 'block', color: 'var(--muted)' }}>{row.user?.name}</small></div>
                <strong style={{ color: 'var(--green-bright)' }}>{row.totalPoints} pts</strong>
              </div>
            )) : <p style={{ fontSize: 12, color: 'var(--muted)' }}>No Fantasy teams submitted yet.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
