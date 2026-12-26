import { useEffect, useState } from 'react';
import { Shield, Users, Activity, BarChart3, History, Plus, RefreshCw, Play, RotateCcw, Megaphone } from 'lucide-react';
import { apiFetch, formatDateTime } from '../lib/api.js';
import { StatTile, EmptyState, ErrorState } from '../components/UI.jsx';
import { HorizontalBarList } from '../components/Charts.jsx';

export default function AdminPage({ token, user, matches = [], onRefreshMatches, notify }) {
  const [subTab, setSubTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [activity, setActivity] = useState([]);
  const [reports, setReports] = useState(null);
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState('');

  const [newMatch, setNewMatch] = useState({ id: '', teamA: '', teamB: '', format: 'T20', category: 'international', status: 'upcoming', venue: '', seriesName: '' });
  const [broadcast, setBroadcast] = useState({ title: '', body: '', type: 'announcement', matchId: '' });
  const [broadcastBusy, setBroadcastBusy] = useState(false);

  const loadOverview = async () => {
    setError('');
    try {
      const [ov, rep] = await Promise.all([
        apiFetch('/api/admin/overview', {}, token),
        apiFetch('/api/admin/reports', {}, token)
      ]);
      setOverview(ov.kpis);
      setReports(rep);
    } catch (e) { setError(e.message); }
  };

  const loadUsers = async () => {
    try {
      const res = await apiFetch(`/api/admin/users?q=${encodeURIComponent(userSearch)}&role=${roleFilter}`, {}, token);
      setUsers(res.users || []);
    } catch (e) { notify(e.message, 'error'); }
  };

  const loadActivity = () => apiFetch('/api/admin/activity', {}, token).then(r => setActivity(r.activities || [])).catch(() => {});
  const loadLogs = () => apiFetch('/api/admin/audit-logs', {}, token).then(r => setLogs(r.logs || [])).catch(() => {});

  useEffect(() => {
    if (!token || user?.role !== 'admin') return;
    loadOverview();
  }, [token, user?.role]);

  useEffect(() => {
    if (!token || user?.role !== 'admin') return;
    if (subTab === 'users') loadUsers();
    if (subTab === 'activity') loadActivity();
    if (subTab === 'logs') loadLogs();
  }, [subTab, roleFilter]);

  if (!token || user?.role !== 'admin') {
    return (
      <EmptyState
        icon={Shield}
        title="Admin Access Required"
        subtitle="All admin permissions are strictly verified on the backend. Sign in with an admin account to access this dashboard."
      />
    );
  }

  const updateUserRole = async (id, role) => {
    try {
      await apiFetch(`/api/admin/users/${id}/role`, { method: 'PATCH', body: JSON.stringify({ role }) }, token);
      notify(`Updated role to ${role}`, 'success');
      loadUsers();
      loadLogs();
    } catch (e) { notify(e.message, 'error'); }
  };

  const toggleUserStatus = async (id, isActive) => {
    try {
      await apiFetch(`/api/admin/users/${id}/status`, { method: 'PATCH', body: JSON.stringify({ isActive }) }, token);
      notify(isActive ? 'User reactivated' : 'User suspended', 'success');
      loadUsers();
      loadLogs();
    } catch (e) { notify(e.message, 'error'); }
  };

  const createMatch = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/matches', { method: 'POST', body: JSON.stringify(newMatch) }, token);
      notify('Match created!', 'success');
      setNewMatch({ id: '', teamA: '', teamB: '', format: 'T20', category: 'international', status: 'upcoming', venue: '', seriesName: '' });
      onRefreshMatches?.();
      loadOverview();
    } catch (err) { notify(err.message, 'error'); }
  };

  const simulateBall = async (matchId, payload = {}) => {
    try {
      await apiFetch(`/api/matches/${matchId}/simulate`, { method: 'POST', body: JSON.stringify(payload) }, token);
      notify(`Recorded delivery on ${matchId}`, 'success');
      onRefreshMatches?.();
    } catch (e) { notify(e.message, 'error'); }
  };

  const resetMatch = async (matchId) => {
    try {
      await apiFetch(`/api/admin/matches/${matchId}/reset`, { method: 'POST' }, token);
      notify(`Match ${matchId} reset to 0/0!`, 'success');
      onRefreshMatches?.();
    } catch (e) { notify(e.message, 'error'); }
  };

  const setMatchStatus = async (matchId, status) => {
    try {
      await apiFetch(`/api/admin/matches/${matchId}`, { method: 'PATCH', body: JSON.stringify({ status }) }, token);
      notify(`Match ${matchId} marked ${status}`, 'success');
      onRefreshMatches?.();
    } catch (e) { notify(e.message, 'error'); }
  };

  const sendBroadcast = async (e) => {
    e.preventDefault();
    setBroadcastBusy(true);
    try {
      const res = await apiFetch('/api/admin/notifications/broadcast', {
        method: 'POST',
        body: JSON.stringify({ ...broadcast, matchId: broadcast.matchId || null })
      }, token);
      notify(`Broadcast sent to ${res.sent} active user(s)!`, 'success');
      setBroadcast({ title: '', body: '', type: 'announcement', matchId: '' });
      loadLogs();
    } catch (err) { notify(err.message, 'error'); }
    finally { setBroadcastBusy(false); }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="section-kicker">Admin Console</div>
          <h1>Platform <em>control.</em></h1>
          <p>Protected backend RBAC console for users, roles, matches, live simulation, reports &amp; audit logs.</p>
        </div>
        <button className="btn" onClick={loadOverview}><RefreshCw size={15} /> Refresh</button>
      </div>

      {error && <ErrorState message={error} onRetry={loadOverview} />}

      <nav className="subtabs">
        {[
          { id: 'overview', label: 'Dashboard & Reports' },
          { id: 'users', label: 'User Management' },
          { id: 'matches', label: 'Match Management' },
          { id: 'activity', label: 'User Activity' },
          { id: 'logs', label: 'Audit Logs' }
        ].map(t => (
          <button key={t.id} className={`subtab ${subTab === t.id ? 'active' : ''}`} onClick={() => setSubTab(t.id)}>{t.label}</button>
        ))}
      </nav>

      {subTab === 'overview' && overview && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="grid-4">
            <StatTile label="TOTAL USERS" value={overview.usersCount} hint={`${overview.activeUsers} active · ${overview.adminCount} admin`} />
            <StatTile label="MATCHES" value={overview.matchesCount} hint={`${overview.liveMatches} live right now`} />
            <StatTile label="BALLS STORED" value={overview.ballsCount} hint="PostgreSQL deliveries" />
            <StatTile label="LIVE SOCKETS" value={overview.activeWebSockets} hint="Active WS clients" />
            <StatTile label="PREDICTIONS" value={overview.totalPredictions} />
            <StatTile label="CHAT MESSAGES" value={overview.chatCount} />
            <StatTile label="QUIZ ATTEMPTS" value={overview.quizAttemptsCount} />
            <StatTile label="FANTASY TEAMS" value={overview.fantasyCount} />
          </div>

          <form onSubmit={sendBroadcast} className="panel">
            <div className="panel-header">
              <div className="panel-title"><div className="panel-icon purple"><Megaphone size={16} /></div><div><h3>Broadcast Notification</h3><small>Push an instant announcement to all active users via PostgreSQL + WebSockets</small></div></div>
            </div>
            <div className="grid-2" style={{ marginBottom: 10 }}>
              <input className="input" placeholder="Announcement title" value={broadcast.title} onChange={e => setBroadcast({ ...broadcast, title: e.target.value })} required minLength={2} maxLength={100} />
              <select className="select" value={broadcast.matchId} onChange={e => setBroadcast({ ...broadcast, matchId: e.target.value })}>
                <option value="">No linked match</option>
                {matches.map(m => <option key={m.id} value={m.id}>Link: {m.teamA} vs {m.teamB}</option>)}
              </select>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <input className="input" style={{ flex: 1, minWidth: 220 }} placeholder="Notification message..." value={broadcast.body} onChange={e => setBroadcast({ ...broadcast, body: e.target.value })} required minLength={3} maxLength={300} />
              <button className="btn btn-primary" type="submit" disabled={broadcastBusy}><Megaphone size={15} /> {broadcastBusy ? 'Sending...' : 'Send Broadcast'}</button>
            </div>
          </form>

          {reports && (
            <div className="grid-3">
              <div className="panel">
                <div className="panel-header"><div className="panel-title"><BarChart3 size={16} /><h3>Matches by Format</h3></div></div>
                <HorizontalBarList items={reports.matchesByFormat.map(r => ({ label: r.label, value: r.count }))} color="#34d399" />
              </div>
              <div className="panel">
                <div className="panel-header"><div className="panel-title"><Activity size={16} /><h3>Matches by Status</h3></div></div>
                <HorizontalBarList items={reports.matchesByStatus.map(r => ({ label: r.label, value: r.count }))} color="#38bdf8" />
              </div>
              <div className="panel">
                <div className="panel-header"><div className="panel-title"><Users size={16} /><h3>Top User Actions</h3></div></div>
                <HorizontalBarList items={reports.topActions.map(r => ({ label: r.action, value: r.count }))} color="#a78bfa" />
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'users' && (
        <div className="panel">
          <div className="filter-bar">
            <input className="input" style={{ maxWidth: 260 }} placeholder="Search name or email..." value={userSearch} onChange={e => setUserSearch(e.target.value)} />
            <select className="select" style={{ width: 'auto' }} value={roleFilter} onChange={e => setRoleFilter(e.target.value)}>
              <option value="all">All Roles</option>
              <option value="fan">Fan</option>
              <option value="admin">Admin</option>
            </select>
            <button className="btn btn-primary btn-sm" onClick={loadUsers}>Search</button>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>User</th><th>Email</th><th>Role</th><th>Status</th><th className="num">Actions</th></tr></thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id}>
                    <td><strong>{u.name}</strong></td>
                    <td>{u.email}</td>
                    <td><span className={`badge ${u.role === 'admin' ? 'estimated' : 'live'}`}>{u.role}</span></td>
                    <td><span className={`badge ${u.isActive ? 'live' : 'danger'}`}>{u.isActive ? 'Active' : 'Suspended'}</span></td>
                    <td className="num" style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                      <button className="btn btn-sm" onClick={() => updateUserRole(u.id, u.role === 'admin' ? 'fan' : 'admin')}>
                        Make {u.role === 'admin' ? 'Fan' : 'Admin'}
                      </button>
                      <button className={`btn btn-sm ${u.isActive ? 'btn-danger' : 'btn-primary'}`} onClick={() => toggleUserStatus(u.id, !u.isActive)}>
                        {u.isActive ? 'Suspend' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'matches' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <form onSubmit={createMatch} className="panel">
            <div className="panel-header"><h3><Plus size={16} style={{ verticalAlign: 'middle' }} /> Create Match</h3></div>
            <div className="grid-4" style={{ marginBottom: 12 }}>
              <input className="input" placeholder="ID (e.g. ind-eng-t20)" value={newMatch.id} onChange={e => setNewMatch({ ...newMatch, id: e.target.value })} required />
              <input className="input" placeholder="Team A" value={newMatch.teamA} onChange={e => setNewMatch({ ...newMatch, teamA: e.target.value })} required />
              <input className="input" placeholder="Team B" value={newMatch.teamB} onChange={e => setNewMatch({ ...newMatch, teamB: e.target.value })} required />
              <input className="input" placeholder="Venue" value={newMatch.venue} onChange={e => setNewMatch({ ...newMatch, venue: e.target.value })} />
              <select className="select" value={newMatch.format} onChange={e => setNewMatch({ ...newMatch, format: e.target.value })}>
                <option value="T20">T20</option><option value="ODI">ODI</option><option value="Test">Test</option>
              </select>
              <select className="select" value={newMatch.category} onChange={e => setNewMatch({ ...newMatch, category: e.target.value })}>
                <option value="international">International</option><option value="domestic">Domestic</option>
              </select>
              <select className="select" value={newMatch.status} onChange={e => setNewMatch({ ...newMatch, status: e.target.value })}>
                <option value="upcoming">Upcoming</option><option value="live">Live</option><option value="completed">Completed</option>
              </select>
              <button className="btn btn-primary" type="submit">Create Match</button>
            </div>
          </form>

          <div className="panel">
            <div className="panel-header"><h3>Manage Matches &amp; Live Scoring Controls</h3></div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Match</th><th>Format</th><th>Status</th><th>Score</th><th className="num">Controls</th></tr></thead>
                <tbody>
                  {matches.map(m => (
                    <tr key={m.id}>
                      <td><strong>{m.teamA} vs {m.teamB}</strong><small style={{ display: 'block', color: 'var(--muted)' }}>{m.id}</small></td>
                      <td>{m.format}</td>
                      <td><span className={`badge ${m.status}`}>{m.status}</span></td>
                      <td>{m.score?.runs ?? 0}/{m.score?.wickets ?? 0} ({m.score?.overs ?? '0.0'})</td>
                      <td className="num" style={{ display: 'flex', justifyContent: 'flex-end', gap: 5, flexWrap: 'wrap' }}>
                        <button className="btn btn-sm btn-primary" onClick={() => simulateBall(m.id, { batRuns: 4 })} title="Simulate Four"><Play size={12} /> 4</button>
                        <button className="btn btn-sm" onClick={() => simulateBall(m.id, { batRuns: 6 })}>6</button>
                        <button className="btn btn-sm btn-danger" onClick={() => simulateBall(m.id, { isWicket: true, wicketType: 'bowled' })}>W</button>
                        {m.status !== 'live' && <button className="btn btn-sm" onClick={() => setMatchStatus(m.id, 'live')}>Go Live</button>}
                        <button className="btn btn-sm" onClick={() => resetMatch(m.id)} title="Reset match balls to 0/0"><RotateCcw size={12} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'activity' && (
        <div className="panel">
          <div className="panel-header"><h3>Recent User Activity</h3></div>
          {activity.length ? activity.map(a => (
            <div key={a.id} className="feed-item">
              <div className="panel-icon"><Activity size={15} /></div>
              <div className="feed-copy">
                <strong>{a.user?.name} · {a.action.replace(/_/g, ' ')}</strong>
                <small>{a.user?.email} · {formatDateTime(a.createdAt)}</small>
              </div>
            </div>
          )) : <EmptyState icon={Activity} title="No activity logs yet" />}
        </div>
      )}

      {subTab === 'logs' && (
        <div className="panel">
          <div className="panel-header"><h3>Admin Audit Trail</h3></div>
          {logs.length ? logs.map(l => (
            <div key={l.id} className="feed-item">
              <div className="panel-icon gold"><History size={15} /></div>
              <div className="feed-copy">
                <strong>{l.admin?.name} performed {l.action.replace(/_/g, ' ')} on {l.targetType} ({l.targetId || '—'})</strong>
                <small>{formatDateTime(l.createdAt)}</small>
              </div>
            </div>
          )) : <EmptyState icon={History} title="No admin actions recorded yet" />}
        </div>
      )}
    </div>
  );
}
