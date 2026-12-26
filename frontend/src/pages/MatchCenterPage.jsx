import { useMemo, useState } from 'react';
import {
  Bookmark, Bell, RefreshCw, MapPin, CalendarDays, Globe, Trophy,
  ArrowUpRight, Radio, Clock, CheckCircle2, Info
} from 'lucide-react';
import { TeamMark, EmptyState, SkeletonGrid } from '../components/UI.jsx';
import { formatDateTime } from '../lib/api.js';

export default function MatchCenterPage({
  matches = [],
  externalMatches = [],
  externalInfo = null,
  externalLoading = false,
  onLoadExternal,
  loading = false,
  selectedMatchId,
  onSelectMatch,
  onRefresh,
  refreshing,
  searchQuery,
  bookmarkedIds = new Set(),
  reminderIds = new Set(),
  onToggleBookmark,
  onToggleReminder
}) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [formatFilter, setFormatFilter] = useState('all');
  const [sortBy, setSortBy] = useState('default');
  const [visibleCount, setVisibleCount] = useState(8);
  const [feedMode, setFeedMode] = useState('platform'); // 'platform' | 'world'

  const filtered = useMemo(() => {
    const q = (searchQuery || '').toLowerCase().trim();
    const list = matches.filter(m => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && m.category !== categoryFilter) return false;
      if (formatFilter !== 'all' && String(m.format || '').toUpperCase() !== formatFilter) return false;
      if (q) {
        const hay = `${m.teamA} ${m.teamB} ${m.venue || ''} ${m.seriesName || ''} ${m.format || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (sortBy === 'newest') return [...list].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    if (sortBy === 'format') return [...list].sort((a, b) => String(a.format).localeCompare(String(b.format)));
    if (sortBy === 'name') return [...list].sort((a, b) => a.teamA.localeCompare(b.teamA));
    return list;
  }, [matches, statusFilter, categoryFilter, formatFilter, searchQuery, sortBy]);

  const liveMatches = filtered.filter(m => m.status === 'live');
  const upcomingMatches = filtered.filter(m => m.status === 'upcoming');
  const completedMatches = filtered.filter(m => m.status === 'completed');

  const filteredExternal = useMemo(() => {
    const q = (searchQuery || '').toLowerCase().trim();
    return externalMatches.filter(m => {
      if (statusFilter !== 'all' && m.matchState !== statusFilter) return false;
      if (categoryFilter !== 'all' && m.category !== categoryFilter) return false;
      if (formatFilter !== 'all' && String(m.format || '').toUpperCase() !== formatFilter) return false;
      if (q) {
        const hay = `${m.name} ${m.venue || ''} ${m.teamA} ${m.teamB}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [externalMatches, statusFilter, categoryFilter, formatFilter, searchQuery]);

  const renderMatchCard = (m) => {
    const sc = m.score || {};
    const bookmarked = bookmarkedIds.has(m.id);
    const reminded = reminderIds.has(m.id);
    return (
      <article key={m.id} className={`match-card ${selectedMatchId === m.id ? 'selected' : ''}`}>
        <div className="match-card-top">
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className={`badge ${m.status}`}>
              {m.status === 'live' && <span className="live-dot pulse" />}
              {m.status}
            </span>
            <span className="badge">{m.format || 'T20'}</span>
            <span className="badge">{m.category === 'domestic' ? 'DOM' : 'INTL'}</span>
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              className="icon-btn ghost"
              style={{ width: 28, height: 28, color: bookmarked ? '#f59e0b' : 'var(--muted)' }}
              onClick={() => onToggleBookmark?.(m.id)}
              title={bookmarked ? 'Remove bookmark' : 'Bookmark match'}
              aria-label="Bookmark match"
            >
              <Bookmark size={14} fill={bookmarked ? 'currentColor' : 'none'} />
            </button>
            {m.status !== 'completed' && (
              <button
                className="icon-btn ghost"
                style={{ width: 28, height: 28, color: reminded ? '#34d399' : 'var(--muted)' }}
                onClick={() => onToggleReminder?.(m.id)}
                title={reminded ? 'Cancel reminder' : 'Set match reminder'}
                aria-label="Set reminder"
              >
                <Bell size={14} fill={reminded ? 'currentColor' : 'none'} />
              </button>
            )}
          </div>
        </div>

        <button
          onClick={() => onSelectMatch(m)}
          style={{ background: 'transparent', border: 0, padding: 0, textAlign: 'left', display: 'grid', gap: 9 }}
        >
          <div className="match-card-team">
            <TeamMark name={m.teamA} logo={m.teamALogo} />
            <strong>{m.teamA}</strong>
            <b>{sc.innings1Summary ? `${sc.innings1Summary.runs}/${sc.innings1Summary.wickets}` : (sc.runs ? `${sc.runs}/${sc.wickets}` : '—')}</b>
          </div>
          <div className="match-card-team">
            <TeamMark name={m.teamB} logo={m.teamBLogo} tone="blue" />
            <strong>{m.teamB}</strong>
            <b>{sc.innings2Summary ? `${sc.innings2Summary.runs}/${sc.innings2Summary.wickets}` : '—'}</b>
          </div>
          {m.resultText && <div style={{ fontSize: 11.5, color: 'var(--green-bright)', fontWeight: 700 }}>{m.resultText}</div>}
          {!m.resultText && sc.target && (
            <div style={{ fontSize: 11.5, color: 'var(--blue)', fontWeight: 600 }}>
              Target {sc.target} · Need {sc.remainingRuns} off {sc.remainingBalls} balls
            </div>
          )}
        </button>

        <div className="match-card-foot">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            <MapPin size={12} /> {m.venue || m.seriesName || 'Venue TBD'}
          </span>
          <button className="btn btn-sm" onClick={() => onSelectMatch(m)}>
            Open <ArrowUpRight size={12} />
          </button>
        </div>
      </article>
    );
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="section-kicker">Match Center</div>
          <h1>Every game, <em>live &amp; global.</em></h1>
          <p>Real-time PostgreSQL matches with full ball-by-ball scorecards, plus cached global fixtures from CricAPI.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className={`btn ${feedMode === 'platform' ? 'active-pill' : ''}`} onClick={() => setFeedMode('platform')}>
            <Radio size={15} /> Platform Live ({matches.length})
          </button>
          <button
            className={`btn ${feedMode === 'world' ? 'active-pill' : ''}`}
            onClick={() => { setFeedMode('world'); if (!externalMatches.length) onLoadExternal?.(false); }}
          >
            <Globe size={15} /> Global Feed ({externalMatches.length})
          </button>
          <button className="btn btn-primary" onClick={feedMode === 'world' ? () => onLoadExternal?.(true) : onRefresh} disabled={refreshing || externalLoading}>
            <RefreshCw size={15} className={(refreshing || externalLoading) ? 'spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {/* Filters & Sorting */}
      <div className="filter-bar">
        <div className="filter-group" role="group" aria-label="Status filter">
          {['all', 'live', 'upcoming', 'completed'].map(st => (
            <button key={st} className={`btn btn-sm ${statusFilter === st ? 'active-pill' : ''}`} style={{ border: 0 }} onClick={() => setStatusFilter(st)}>
              {st === 'all' ? 'All' : st.charAt(0).toUpperCase() + st.slice(1)}
            </button>
          ))}
        </div>
        <div className="filter-group" role="group" aria-label="Category filter">
          {['all', 'international', 'domestic'].map(cat => (
            <button key={cat} className={`btn btn-sm ${categoryFilter === cat ? 'active-pill' : ''}`} style={{ border: 0 }} onClick={() => setCategoryFilter(cat)}>
              {cat === 'all' ? 'All Levels' : cat.charAt(0).toUpperCase() + cat.slice(1)}
            </button>
          ))}
        </div>
        <div className="filter-group" role="group" aria-label="Format filter">
          {['all', 'T20', 'ODI', 'Test'].map(fmt => (
            <button key={fmt} className={`btn btn-sm ${formatFilter === fmt ? 'active-pill' : ''}`} style={{ border: 0 }} onClick={() => setFormatFilter(fmt)}>
              {fmt === 'all' ? 'All Formats' : fmt}
            </button>
          ))}
        </div>
        {feedMode === 'platform' && (
          <select className="select" style={{ width: 'auto', minWidth: 140 }} value={sortBy} onChange={e => setSortBy(e.target.value)} aria-label="Sort matches">
            <option value="default">Sort: Featured</option>
            <option value="newest">Sort: Newest</option>
            <option value="format">Sort: Format</option>
            <option value="name">Sort: Team A–Z</option>
          </select>
        )}
      </div>

      {feedMode === 'platform' ? (
        loading ? <SkeletonGrid count={4} /> : !filtered.length ? (
          <EmptyState icon={CalendarDays} title="No matches match your filters" subtitle="Try clearing search or switching format/category filters." />
        ) : (
          <>
            {(statusFilter === 'all' || statusFilter === 'live') && liveMatches.length > 0 && (
              <section>
                <div className="section-title-row">
                  <h2><Radio size={17} color="#34d399" style={{ verticalAlign: 'middle', marginRight: 6 }} />Live Now ({liveMatches.length})</h2>
                </div>
                <div className="match-grid">{liveMatches.map(renderMatchCard)}</div>
              </section>
            )}
            {(statusFilter === 'all' || statusFilter === 'upcoming') && upcomingMatches.length > 0 && (
              <section>
                <div className="section-title-row">
                  <h2><Clock size={17} color="#38bdf8" style={{ verticalAlign: 'middle', marginRight: 6 }} />Upcoming Fixtures ({upcomingMatches.length})</h2>
                </div>
                <div className="match-grid">{upcomingMatches.map(renderMatchCard)}</div>
              </section>
            )}
            {(statusFilter === 'all' || statusFilter === 'completed') && completedMatches.length > 0 && (
              <section>
                <div className="section-title-row">
                  <h2><CheckCircle2 size={17} color="var(--muted)" style={{ verticalAlign: 'middle', marginRight: 6 }} />Completed Results ({completedMatches.length})</h2>
                </div>
                <div className="match-grid">{completedMatches.slice(0, visibleCount).map(renderMatchCard)}</div>
              </section>
            )}
            {filtered.length > visibleCount && (
              <div style={{ textAlign: 'center', marginTop: 18 }}>
                <button className="btn" onClick={() => setVisibleCount(v => v + 6)}>Load more matches</button>
              </div>
            )}
          </>
        )
      ) : (
        <section>
          <div className="stale-banner" style={{ background: 'var(--blue-soft)', borderColor: 'rgba(56,189,248,0.3)', color: 'var(--blue)' }}>
            <Info size={16} />
            <span>
              Real external fixtures via <strong>CricAPI</strong> (cached 25m to conserve quota).
              {externalInfo?.hitsToday != null && ` Quota: ${externalInfo.hitsToday}/${externalInfo.hitsLimit} today.`}
              {externalInfo?.fetchedAt && ` Last fetched: ${formatDateTime(externalInfo.fetchedAt)}.`}
              {' '}Note: CricAPI provides summary scores only, not live ball-by-ball feeds.
            </span>
          </div>
          {externalLoading ? <SkeletonGrid count={6} /> : !filteredExternal.length ? (
            <EmptyState
              icon={Globe}
              title="No external fixtures loaded"
              subtitle="Click Refresh to fetch cached international & domestic fixtures from CricAPI."
              action={<button className="btn btn-primary btn-sm" onClick={() => onLoadExternal?.(false)}>Load Global Fixtures</button>}
            />
          ) : (
            <>
              <div className="match-grid">
                {filteredExternal.slice(0, visibleCount).map(m => (
                  <article key={m.id} className="match-card">
                    <div className="match-card-top">
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                        <span className={`badge ${m.matchState}`}>{m.matchState}</span>
                        <span className="badge">{m.format}</span>
                        <span className="badge">{m.category === 'domestic' ? 'DOM' : 'INTL'}</span>
                      </div>
                      <span className="badge">CricAPI</span>
                    </div>
                    <strong style={{ fontSize: 13.5, lineHeight: 1.35 }}>{m.name}</strong>
                    <div style={{ display: 'grid', gap: 6 }}>
                      {(m.score || []).length > 0 ? m.score.map((s, idx) => (
                        <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                          <span style={{ color: 'var(--text-secondary)' }}>{s.inning || 'Innings'}</span>
                          <strong>{s.runs ?? 0}/{s.wickets ?? 0} ({s.overs ?? 0} ov)</strong>
                        </div>
                      )) : <span style={{ fontSize: 12, color: 'var(--muted)' }}>Scores not started yet</span>}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--green-bright)', fontWeight: 700 }}>{m.status}</div>
                    <div className="match-card-foot">
                      <span><MapPin size={12} style={{ verticalAlign: 'middle' }} /> {m.venue}</span>
                      <span><Trophy size={12} style={{ verticalAlign: 'middle' }} /> {m.date || 'TBD'}</span>
                    </div>
                  </article>
                ))}
              </div>
              {filteredExternal.length > visibleCount && (
                <div style={{ textAlign: 'center', marginTop: 18 }}>
                  <button className="btn" onClick={() => setVisibleCount(v => v + 9)}>Load more fixtures ({filteredExternal.length - visibleCount} remaining)</button>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
