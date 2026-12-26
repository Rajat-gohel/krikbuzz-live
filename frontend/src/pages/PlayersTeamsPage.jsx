import { useEffect, useState } from 'react';
import { Heart, Users, Search, ArrowLeft, Shield } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { TeamMark, StatTile, EmptyState, SkeletonGrid } from '../components/UI.jsx';

export default function PlayersTeamsPage({
  initialPlayerId = null,
  favorites = [],
  onToggleFavorite
}) {
  const [view, setView] = useState(initialPlayerId ? 'player' : 'teams'); // 'teams' | 'players' | 'team' | 'player'
  const [teams, setTeams] = useState([]);
  const [players, setPlayers] = useState([]);
  const [category, setCategory] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [loading, setLoading] = useState(false);

  const isFav = (type, id) => favorites.some(f => f.entityType === type && f.entityId === id);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiFetch('/api/teams'),
      apiFetch('/api/players')
    ]).then(([t, p]) => {
      setTeams(t.teams || []);
      setPlayers(p.players || []);
    }).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (initialPlayerId) openPlayer(initialPlayerId);
  }, [initialPlayerId]);

  const openTeam = async (id) => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/teams/${id}`);
      setSelectedTeam(res);
      setView('team');
    } finally { setLoading(false); }
  };

  const openPlayer = async (id) => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/players/${id}`);
      setSelectedPlayer(res);
      setView('player');
    } finally { setLoading(false); }
  };

  const filteredTeams = teams.filter(t =>
    (category === 'all' || t.category === category) &&
    (!search.trim() || t.name.toLowerCase().includes(search.toLowerCase()))
  );

  const filteredPlayers = players.filter(p =>
    (roleFilter === 'all' || p.role.toLowerCase() === roleFilter.toLowerCase()) &&
    (!search.trim() || p.name.toLowerCase().includes(search.toLowerCase()) || p.teamName.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="section-kicker">Teams &amp; Players</div>
          <h1>Squads &amp; <em>profiles.</em></h1>
          <p>Explore international &amp; domestic squads, follow favorites, and inspect real database statistics.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className={`btn ${view === 'teams' || view === 'team' ? 'active-pill' : ''}`} onClick={() => setView('teams')}><Shield size={15} /> Teams</button>
          <button className={`btn ${view === 'players' || view === 'player' ? 'active-pill' : ''}`} onClick={() => setView('players')}><Users size={15} /> Players</button>
        </div>
      </div>

      {(view === 'teams' || view === 'players') && (
        <div className="filter-bar">
          <div style={{ position: 'relative', minWidth: 220, flex: 1, maxWidth: 340 }}>
            <Search size={15} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }} />
            <input className="input" style={{ paddingLeft: 34 }} placeholder={view === 'teams' ? 'Search teams...' : 'Search players...'} value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          {view === 'teams' ? (
            <div className="filter-group">
              {['all', 'international', 'domestic'].map(c => (
                <button key={c} className={`btn btn-sm ${category === c ? 'active-pill' : ''}`} style={{ border: 0 }} onClick={() => setCategory(c)}>{c === 'all' ? 'All' : c}</button>
              ))}
            </div>
          ) : (
            <div className="filter-group">
              {['all', 'Batter', 'All-rounder', 'Wicketkeeper', 'Bowler'].map(r => (
                <button key={r} className={`btn btn-sm ${roleFilter === r ? 'active-pill' : ''}`} style={{ border: 0 }} onClick={() => setRoleFilter(r)}>{r}</button>
              ))}
            </div>
          )}
        </div>
      )}

      {loading ? <SkeletonGrid count={6} /> : view === 'teams' ? (
        <div className="match-grid">
          {filteredTeams.map(t => (
            <div key={t.id} className="panel" style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                  <TeamMark name={t.name} tone={t.category === 'domestic' ? 'blue' : 'green'} large />
                  <div>
                    <h3 style={{ margin: 0, font: '800 16px Manrope, sans-serif' }}>{t.name}</h3>
                    <small style={{ color: 'var(--muted)' }}>{t.category.toUpperCase()} · Rank #{t.ranking || '-'}</small>
                  </div>
                </div>
                <button className="icon-btn" style={{ color: isFav('team', t.id) ? '#f43f5e' : 'var(--muted)' }} onClick={() => onToggleFavorite?.('team', t.id, t.name)} aria-label="Follow team">
                  <Heart size={16} fill={isFav('team', t.id) ? 'currentColor' : 'none'} />
                </button>
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                Captain: <strong style={{ color: 'var(--text)' }}>{t.captain || 'TBD'}</strong> · Squad: {t._count?.players || 0}
              </div>
              <button className="btn btn-sm" onClick={() => openTeam(t.id)}>View Squad &amp; Matches</button>
            </div>
          ))}
        </div>
      ) : view === 'team' && selectedTeam ? (
        <div style={{ display: 'grid', gap: 16 }}>
          <button className="btn btn-sm" style={{ width: 'fit-content' }} onClick={() => setView('teams')}><ArrowLeft size={14} /> All Teams</button>
          <div className="panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <TeamMark name={selectedTeam.team.name} large />
              <div>
                <h2 style={{ margin: 0 }}>{selectedTeam.team.name}</h2>
                <small style={{ color: 'var(--muted)' }}>Coach: {selectedTeam.team.coach || 'TBD'} · Captain: {selectedTeam.team.captain || 'TBD'}</small>
              </div>
            </div>
            <button className={`btn ${isFav('team', selectedTeam.team.id) ? 'active-pill' : 'btn-primary'}`} onClick={() => onToggleFavorite?.('team', selectedTeam.team.id, selectedTeam.team.name)}>
              <Heart size={15} fill={isFav('team', selectedTeam.team.id) ? 'currentColor' : 'none'} /> {isFav('team', selectedTeam.team.id) ? 'Following' : 'Follow Team'}
            </button>
          </div>
          <div className="match-grid">
            {selectedTeam.team.players.map(p => (
              <button key={p.id} className="match-card" onClick={() => openPlayer(p.id)}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{p.name}{p.isCaptain ? ' (C)' : ''}</strong>
                  <span className="badge">#{p.jerseyNo || '-'}</span>
                </div>
                <small style={{ color: 'var(--green-bright)' }}>{p.role}</small>
                <small style={{ color: 'var(--muted)' }}>{p.battingStyle}{p.bowlingStyle ? ` · ${p.bowlingStyle}` : ''}</small>
              </button>
            ))}
          </div>
        </div>
      ) : view === 'players' ? (
        filteredPlayers.length ? (
          <div className="match-grid">
            {filteredPlayers.map(p => (
              <div key={p.id} className="panel" style={{ display: 'grid', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 15 }}>{p.name}</h3>
                    <small style={{ color: 'var(--muted)' }}>{p.teamName} · {p.role}</small>
                  </div>
                  <button className="icon-btn ghost" style={{ width: 30, height: 30, color: isFav('player', p.id) ? '#f43f5e' : 'var(--muted)' }} onClick={() => onToggleFavorite?.('player', p.id, p.name)} aria-label="Favorite player">
                    <Heart size={15} fill={isFav('player', p.id) ? 'currentColor' : 'none'} />
                  </button>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{p.battingStyle}{p.bowlingStyle ? ` · ${p.bowlingStyle}` : ''}</div>
                <button className="btn btn-sm" onClick={() => openPlayer(p.id)}>View Profile &amp; Stats</button>
              </div>
            ))}
          </div>
        ) : <EmptyState icon={Users} title="No players found" subtitle="Adjust your search or role filter." />
      ) : view === 'player' && selectedPlayer ? (
        <div style={{ display: 'grid', gap: 16 }}>
          <button className="btn btn-sm" style={{ width: 'fit-content' }} onClick={() => setView('players')}><ArrowLeft size={14} /> All Players</button>
          <div className="panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <TeamMark name={selectedPlayer.player.name} large />
              <div>
                <h2 style={{ margin: 0 }}>{selectedPlayer.player.name} {selectedPlayer.player.isCaptain && <span className="badge estimated">Captain</span>}</h2>
                <small style={{ color: 'var(--muted)' }}>{selectedPlayer.player.teamName} · {selectedPlayer.player.role} · #{selectedPlayer.player.jerseyNo || '-'}</small>
                <div style={{ fontSize: 12, marginTop: 4 }}>{selectedPlayer.player.battingStyle}{selectedPlayer.player.bowlingStyle ? ` · ${selectedPlayer.player.bowlingStyle}` : ''}</div>
              </div>
            </div>
            <button className={`btn ${isFav('player', selectedPlayer.player.id) ? 'active-pill' : 'btn-primary'}`} onClick={() => onToggleFavorite?.('player', selectedPlayer.player.id, selectedPlayer.player.name)}>
              <Heart size={15} fill={isFav('player', selectedPlayer.player.id) ? 'currentColor' : 'none'} /> {isFav('player', selectedPlayer.player.id) ? 'Favorited' : 'Add to Favorites'}
            </button>
          </div>
          <div className="grid-4">
            <StatTile label="MATCHES (DB)" value={selectedPlayer.stats.matches} />
            <StatTile label="RUNS" value={selectedPlayer.stats.batting.runs} hint={`${selectedPlayer.stats.batting.balls} balls`} />
            <StatTile label="STRIKE RATE" value={selectedPlayer.stats.batting.strikeRate} hint={`HS ${selectedPlayer.stats.batting.highestScore}`} />
            <StatTile label="BOUNDARIES" value={`${selectedPlayer.stats.batting.fours}×4 · ${selectedPlayer.stats.batting.sixes}×6`} />
            <StatTile label="WICKETS" value={selectedPlayer.stats.bowling.wickets} hint={`${selectedPlayer.stats.bowling.overs} overs`} />
            <StatTile label="ECONOMY" value={selectedPlayer.stats.bowling.economy} hint={`${selectedPlayer.stats.bowling.runsConceded} runs`} />
            <StatTile label="AVERAGE" value={selectedPlayer.stats.batting.average} hint={`${selectedPlayer.stats.batting.dismissals} outs`} />
            <StatTile label="FANTASY CREDITS" value={selectedPlayer.player.basePrice} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
