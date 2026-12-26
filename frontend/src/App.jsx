import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity, BarChart3, Bell, CircleUserRound, LayoutDashboard, LogIn, LogOut,
  Menu, MessageCircle, Moon, Radio, Search, Shield, Sparkles, Sun, Target,
  Trophy, Users, X
} from 'lucide-react';
import { apiFetch, initials, loadOfflineSnapshot, saveOfflineSnapshot } from './lib/api.js';
import { createMatchSocket } from './lib/ws.js';
import { ToastStack } from './components/UI.jsx';
import NotificationCenter from './components/NotificationCenter.jsx';

import MatchCenterPage from './pages/MatchCenterPage.jsx';
import LiveMatchPage from './pages/LiveMatchPage.jsx';
import AnalyticsPage from './pages/AnalyticsPage.jsx';
import PlayersTeamsPage from './pages/PlayersTeamsPage.jsx';
import PredictionsPage from './pages/PredictionsPage.jsx';
import FantasyPage from './pages/FantasyPage.jsx';
import FanZonePage from './pages/FanZonePage.jsx';
import AiAssistantPage from './pages/AiAssistantPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import AdminPage from './pages/AdminPage.jsx';

const NAV_ITEMS = [
  { id: 'center', label: 'Match Center', short: 'Home', icon: LayoutDashboard },
  { id: 'live', label: 'Live Score', short: 'Live', icon: Radio },
  { id: 'analytics', label: 'Analytics', short: 'Stats', icon: BarChart3 },
  { id: 'players', label: 'Teams & Players', short: 'Teams', icon: Users },
  { id: 'predict', label: 'Predictions & Quiz', short: 'Predict', icon: Target },
  { id: 'fantasy', label: 'Fantasy XI', short: 'Fantasy', icon: Trophy },
  { id: 'chat', label: 'Fan Zone', short: 'Chat', icon: MessageCircle },
  { id: 'ai', label: 'AI Assistant', short: 'Ask AI', icon: Sparkles },
  { id: 'profile', label: 'My Profile', short: 'Profile', icon: CircleUserRound }
];

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('krikbuzz-token') || '');
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('krikbuzz-user')); }
    catch { return null; }
  });
  const [dark, setDark] = useState(() => localStorage.getItem('krikbuzz-theme') !== 'light');
  const [tab, setTab] = useState('center');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [matches, setMatches] = useState([]);
  const [matchesLoading, setMatchesLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [fullData, setFullData] = useState(null);
  const [fullLoading, setFullLoading] = useState(false);
  const [balls, setBalls] = useState([]);
  const [staleInfo, setStaleInfo] = useState(null);

  const [externalMatches, setExternalMatches] = useState([]);
  const [externalInfo, setExternalInfo] = useState(null);
  const [externalLoading, setExternalLoading] = useState(false);

  const [messages, setMessages] = useState([]);
  const [wsStatus, setWsStatus] = useState('connecting');
  const [favorites, setFavorites] = useState([]);
  const [bookmarks, setBookmarks] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [profilePlayerId, setProfilePlayerId] = useState(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' });
  const [authBusy, setAuthBusy] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [browserPerm, setBrowserPerm] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'unsupported'
  );

  const [toasts, setToasts] = useState([]);
  const lastSeqRef = useRef(0);
  const fullRefreshTimer = useRef(null);
  const tokenRef = useRef(token);
  const socketRef = useRef(null);
  useEffect(() => {
    tokenRef.current = token;
    if (token && socketRef.current) socketRef.current.authenticate(token);
  }, [token]);

  const notify = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts(prev => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4200);
  }, []);

  useEffect(() => {
    localStorage.setItem('krikbuzz-theme', dark ? 'dark' : 'light');
  }, [dark]);

  const loadMatches = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const list = await apiFetch('/api/matches');
      const arr = Array.isArray(list) ? list : (list.matches || []);
      setMatches(arr);
      saveOfflineSnapshot('matches', arr);
      setSelectedMatch(cur => {
        if (cur && arr.some(m => m.id === cur.id)) return arr.find(m => m.id === cur.id);
        return arr.find(m => m.id === 'ind-aus-t20') || arr.find(m => m.status === 'live') || arr[0] || null;
      });
    } catch (e) {
      const cached = loadOfflineSnapshot('matches');
      if (cached?.payload?.length) {
        setMatches(cached.payload);
        setStaleInfo(cached.savedAt);
        setSelectedMatch(cur => cur || cached.payload[0]);
      } else {
        notify(`Unable to load matches: ${e.message}`, 'error');
      }
    } finally {
      setMatchesLoading(false);
      setRefreshing(false);
    }
  }, [notify]);

  const loadMatchDetail = useCallback(async (matchId) => {
    if (!matchId) return;
    setFullLoading(true);
    try {
      const [full, ballRes, chatRes] = await Promise.all([
        apiFetch(`/api/matches/${matchId}/full`),
        apiFetch(`/api/matches/${matchId}/balls?since=0&limit=1000`),
        apiFetch(`/api/matches/${matchId}/chat?limit=60`)
      ]);
      setFullData(full);
      setStaleInfo(null);
      const ordered = (ballRes.balls || []).sort((a, b) => a.seq - b.seq);
      setBalls(ordered);
      lastSeqRef.current = ordered.at(-1)?.seq || 0;
      setMessages(chatRes.messages || []);
      saveOfflineSnapshot(`match:${matchId}`, { full, balls: ordered.slice(-60) });
    } catch {
      const cached = loadOfflineSnapshot(`match:${matchId}`);
      if (cached?.payload) {
        setFullData(cached.payload.full);
        setBalls(cached.payload.balls || []);
        setStaleInfo(cached.savedAt);
      }
    } finally {
      setFullLoading(false);
    }
  }, []);

  const loadExternalMatches = useCallback(async (force = false) => {
    setExternalLoading(true);
    try {
      const res = await apiFetch(`/api/cricket/matches${force ? '?refresh=true' : ''}`);
      setExternalMatches(res.matches || []);
      setExternalInfo({ ...(res.info || {}), fetchedAt: res.fetchedAt, cached: res.cached, stale: res.stale });
      if (res.stale) notify('Showing cached CricAPI fixtures (live provider temporarily unavailable).', 'info');
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setExternalLoading(false);
    }
  }, [notify]);

  const loadEngagement = useCallback(async () => {
    if (!token) {
      setFavorites([]); setBookmarks([]); setReminders([]); setNotifications([]);
      return;
    }
    try {
      const [me, favs, bms, rems, notifs] = await Promise.all([
        apiFetch('/api/auth/me', {}, token),
        apiFetch('/api/favorites', {}, token),
        apiFetch('/api/bookmarks', {}, token),
        apiFetch('/api/reminders', {}, token),
        apiFetch('/api/notifications', {}, token)
      ]);
      setUser(me.user);
      localStorage.setItem('krikbuzz-user', JSON.stringify(me.user));
      setFavorites(favs.favorites || []);
      setBookmarks(bms.bookmarks || []);
      setReminders(rems.reminders || []);
      setNotifications(notifs.notifications || []);
    } catch (err) {
      if (err.status === 401) {
        setToken(''); setUser(null);
        localStorage.removeItem('krikbuzz-token');
        localStorage.removeItem('krikbuzz-user');
      }
    }
  }, [token]);

  useEffect(() => { loadMatches(); }, [loadMatches]);
  useEffect(() => { loadEngagement(); }, [loadEngagement]);

  useEffect(() => {
    if (selectedMatch?.id) loadMatchDetail(selectedMatch.id);
  }, [selectedMatch?.id, loadMatchDetail]);

  // Debounced refresh of computed full scorecard after live ball arrives
  const scheduleFullRefresh = useCallback((matchId) => {
    if (fullRefreshTimer.current) clearTimeout(fullRefreshTimer.current);
    fullRefreshTimer.current = setTimeout(() => {
      apiFetch(`/api/matches/${matchId}/full`).then(f => {
        setFullData(f);
        saveOfflineSnapshot(`match:${matchId}`, { full: f });
      }).catch(() => {});
    }, 600);
  }, []);

  const pushBrowserNotification = useCallback((n) => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (window.Notification.permission !== 'granted') return;
    try {
      new window.Notification(n.title || 'Krikbuzz Live', { body: n.body || '', tag: n.id });
    } catch { /* ignore unsupported browser context */ }
  }, []);

  const enableBrowserNotifications = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      notify('Browser notifications are not supported on this device.', 'error');
      return;
    }
    try {
      const perm = await window.Notification.requestPermission();
      setBrowserPerm(perm);
      notify(perm === 'granted' ? 'Desktop notifications enabled!' : 'Desktop notification permission not granted.', perm === 'granted' ? 'success' : 'info');
    } catch {
      notify('Unable to request notification permission.', 'error');
    }
  }, [notify]);

  const markNotificationRead = useCallback(async (id) => {
    if (!token) return;
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
    try { await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' }, token); }
    catch { loadEngagement(); }
  }, [token, loadEngagement]);

  const markAllNotificationsRead = useCallback(async () => {
    if (!token) return;
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    try {
      await apiFetch('/api/notifications/read-all', { method: 'PATCH' }, token);
      notify('All notifications marked read.', 'success');
    } catch (e) { notify(e.message, 'error'); loadEngagement(); }
  }, [token, notify, loadEngagement]);

  const deleteNotification = useCallback(async (id) => {
    if (!token) return;
    setNotifications(prev => prev.filter(n => n.id !== id));
    try { await apiFetch(`/api/notifications/${id}`, { method: 'DELETE' }, token); }
    catch (e) { notify(e.message, 'error'); loadEngagement(); }
  }, [token, notify, loadEngagement]);

  const clearAllNotifications = useCallback(async () => {
    if (!token) return;
    try {
      await apiFetch('/api/notifications', { method: 'DELETE' }, token);
      setNotifications([]);
      notify('Notifications cleared.', 'info');
    } catch (e) { notify(e.message, 'error'); }
  }, [token, notify]);

  const sendTestNotification = useCallback(async () => {
    if (!token) { setAuthModalOpen(true); return; }
    try {
      const res = await apiFetch('/api/notifications/test', { method: 'POST' }, token);
      if (res.notification) {
        setNotifications(prev => prev.some(x => x.id === res.notification.id) ? prev : [res.notification, ...prev]);
      }
    } catch (e) { notify(e.message, 'error'); }
  }, [token, notify]);

  // Auto-reconnecting WebSocket subscription for selected match
  useEffect(() => {
    if (!selectedMatch?.id) return;
    const matchId = selectedMatch.id;
    const socket = createMatchSocket({
      matchId,
      getSinceSeq: () => lastSeqRef.current,
      getToken: () => tokenRef.current,
      onStatus: setWsStatus,
      onMessage: (payload) => {
        if (payload.type === 'ball') {
          setBalls(old => {
            if (old.some(b => b.seq === payload.seq)) return old;
            const next = [...old, payload].sort((a, b) => a.seq - b.seq);
            return next.slice(-600);
          });
          if (payload.seq > lastSeqRef.current) lastSeqRef.current = payload.seq;
          scheduleFullRefresh(matchId);
        } else if (payload.type === 'ball_update') {
          setBalls(old => old.map(b => b.seq === payload.seq ? { ...b, commentary: payload.commentary } : b));
        } else if (payload.type === 'match_status') {
          scheduleFullRefresh(matchId);
          loadMatches();
          if (payload.resultText) notify(`Match Update: ${payload.resultText}`, 'success');
          else if (payload.inningsBreak) notify(`Innings break! Target set at ${payload.target}`, 'info');
        } else if (payload.type === 'chat' && payload.message) {
          setMessages(old => old.some(m => m.id === payload.message.id) ? old : [...old, payload.message].slice(-100));
        } else if (payload.type === 'chat_reaction') {
          setMessages(old => old.map(m => m.id === payload.messageId ? { ...m, reactions: payload.reactions } : m));
        } else if (payload.type === 'notification' && payload.notification) {
          const n = payload.notification;
          setNotifications(old => old.some(x => x.id === n.id) ? old : [n, ...old].slice(0, 50));
          notify(`${n.title}: ${n.body}`, n.type === 'wicket' ? 'error' : 'success');
          pushBrowserNotification(n);
        }
      }
    });
    socketRef.current = socket;
    return () => {
      socket.close();
      socketRef.current = null;
      if (fullRefreshTimer.current) clearTimeout(fullRefreshTimer.current);
    };
  }, [selectedMatch?.id, scheduleFullRefresh, loadMatches, notify, pushBrowserNotification]);

  const submitAuth = async (e) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/signup';
      const body = authMode === 'login' ? { email: authForm.email, password: authForm.password } : authForm;
      const res = await apiFetch(endpoint, { method: 'POST', body: JSON.stringify(body) });
      setToken(res.token);
      setUser(res.user);
      localStorage.setItem('krikbuzz-token', res.token);
      localStorage.setItem('krikbuzz-user', JSON.stringify(res.user));
      setAuthModalOpen(false);
      setAuthForm({ name: '', email: '', password: '' });
      notify(`Welcome, ${res.user.name}!`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setAuthBusy(false);
    }
  };

  const logout = () => {
    setToken(''); setUser(null);
    localStorage.removeItem('krikbuzz-token');
    localStorage.removeItem('krikbuzz-user');
    notify('Signed out.', 'info');
  };

  const toggleFavorite = async (entityType, entityId, label) => {
    if (!token) { notify('Sign in to follow favorites.', 'error'); setAuthModalOpen(true); return; }
    const exists = favorites.some(f => f.entityType === entityType && f.entityId === entityId);
    try {
      if (exists) {
        await apiFetch(`/api/favorites/${entityType}/${entityId}`, { method: 'DELETE' }, token);
        notify(`Unfollowed ${label}.`, 'info');
      } else {
        await apiFetch('/api/favorites', { method: 'POST', body: JSON.stringify({ entityType, entityId, label }) }, token);
        notify(`Following ${label}!`, 'success');
      }
      loadEngagement();
    } catch (e) { notify(e.message, 'error'); }
  };

  const toggleBookmark = async (matchId) => {
    if (!token) { notify('Sign in to bookmark matches.', 'error'); setAuthModalOpen(true); return; }
    const exists = bookmarks.some(b => b.matchId === matchId);
    try {
      if (exists) {
        await apiFetch(`/api/bookmarks/${matchId}`, { method: 'DELETE' }, token);
        notify('Bookmark removed.', 'info');
      } else {
        await apiFetch(`/api/bookmarks/${matchId}`, { method: 'POST' }, token);
        notify('Match bookmarked!', 'success');
      }
      loadEngagement();
    } catch (e) { notify(e.message, 'error'); }
  };

  const toggleReminder = async (matchId) => {
    if (!token) { notify('Sign in to set reminders.', 'error'); setAuthModalOpen(true); return; }
    const exists = reminders.some(r => r.matchId === matchId);
    try {
      if (exists) {
        await apiFetch(`/api/reminders/${matchId}`, { method: 'DELETE' }, token);
        notify('Reminder cancelled.', 'info');
      } else {
        await apiFetch('/api/reminders', { method: 'POST', body: JSON.stringify({ matchId, minutesBefore: 30 }) }, token);
        notify('Match reminder set (30 mins before start)!', 'success');
      }
      loadEngagement();
    } catch (e) { notify(e.message, 'error'); }
  };

  const openMatch = (m) => {
    setSelectedMatch(m);
    setTab('live');
    setMobileMenu(false);
  };

  const navigate = (id) => {
    setTab(id);
    setMobileMenu(false);
  };

  const unreadNotifs = notifications.filter(n => !n.read).length;
  const bookmarkedIds = new Set(bookmarks.map(b => b.matchId));
  const reminderIds = new Set(reminders.map(r => r.matchId));
  const navWithAdmin = user?.role === 'admin'
    ? [...NAV_ITEMS, { id: 'admin', label: 'Admin Panel', short: 'Admin', icon: Shield }]
    : NAV_ITEMS;
  const pageTitle = navWithAdmin.find(i => i.id === tab)?.label || 'Krikbuzz Live';

  return (
    <div className={`app-shell ${dark ? 'theme-dark' : 'theme-light'}`}>
      {/* Sidebar */}
      <aside className={`sidebar ${mobileMenu ? 'open' : ''}`} aria-label="Main navigation">
        <button className="brand" onClick={() => navigate('center')}>
          <span className="brand-symbol"><Activity size={21} /></span>
          <span className="brand-copy">KRIKBUZZ <b>LIVE</b><small>CRICKET INTELLIGENCE</small></span>
        </button>

        <div className="side-caption">PLATFORM</div>
        <nav className="side-nav">
          {navWithAdmin.map(item => {
            const Icon = item.icon;
            return (
              <button key={item.id} className={`side-link ${tab === item.id ? 'active' : ''}`} onClick={() => navigate(item.id)}>
                <Icon size={17} />
                <span>{item.label}</span>
                {item.id === 'profile' && unreadNotifs > 0 && <b className="nav-badge">{unreadNotifs}</b>}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-live-card">
          <div className="sidebar-live-dot"><span className="live-dot pulse" /> REAL-TIME STREAM</div>
          <strong>{selectedMatch ? `${selectedMatch.teamA} vs ${selectedMatch.teamB}` : 'Match Centre'}</strong>
          <p>{fullData?.score ? `${fullData.score.runs}/${fullData.score.wickets} (${fullData.score.overs} ov)` : 'PostgreSQL + WebSocket live updates.'}</p>
          <button className="btn btn-sm btn-primary" style={{ width: '100%' }} onClick={() => navigate('live')}>Open Scoreboard</button>
        </div>

        <div className="sidebar-account">
          <div className="avatar sm">
            {user?.avatarUrl ? <img src={user.avatarUrl} alt={user.name} /> : initials(user?.name || 'GF')}
          </div>
          <div className="account-copy">
            <strong>{user?.name || 'Guest Fan'}</strong>
            <small>{user ? user.role.toUpperCase() : 'Sign in for full access'}</small>
          </div>
          {user ? (
            <button className="icon-btn ghost" onClick={logout} title="Sign out" aria-label="Sign out"><LogOut size={16} /></button>
          ) : (
            <button className="icon-btn ghost" onClick={() => setAuthModalOpen(true)} title="Sign in" aria-label="Sign in"><LogIn size={16} /></button>
          )}
        </div>
      </aside>

      {mobileMenu && <button className="mobile-overlay" onClick={() => setMobileMenu(false)} aria-label="Close menu" />}

      {/* Main Content */}
      <div className="main-area">
        <header className="topbar">
          <div className="topbar-start">
            <button className="mobile-menu-btn icon-btn" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Toggle menu">
              {mobileMenu ? <X size={18} /> : <Menu size={18} />}
            </button>
            <div>
              <div className="eyebrow">KRIKBUZZ LIVE <span>/</span> {pageTitle.toUpperCase()}</div>
              <div className="page-heading">{pageTitle}</div>
            </div>
          </div>

          <div className="global-search">
            <Search size={15} />
            <input
              placeholder="Search matches, venues, series..."
              value={searchQuery}
              onChange={e => { setSearchQuery(e.target.value); if (tab !== 'center') setTab('center'); }}
              aria-label="Global match search"
            />
          </div>

          <div className="topbar-tools">
            <div className={`connection-pill ${wsStatus}`} title={`WebSocket: ${wsStatus}`}>
              <span className={`live-dot ${wsStatus === 'online' ? 'pulse' : ''}`} />
              <span className="pill-text">{wsStatus === 'online' ? 'LIVE' : wsStatus === 'reconnecting' ? 'RECONNECTING' : 'CONNECTING'}</span>
            </div>
            <button className="icon-btn" onClick={() => setDark(!dark)} title="Toggle light/dark theme" aria-label="Toggle theme">
              {dark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <div className="notif-wrapper">
              <button
                className="icon-btn"
                data-notif-trigger="true"
                onClick={() => setNotifOpen(o => !o)}
                title="Notifications"
                aria-label="Notifications"
                aria-expanded={notifOpen}
              >
                <Bell size={16} />
                {unreadNotifs > 0 && <span className="notif-dot">{unreadNotifs > 9 ? '9+' : unreadNotifs}</span>}
              </button>
              <NotificationCenter
                open={notifOpen}
                onClose={() => setNotifOpen(false)}
                notifications={notifications}
                token={token}
                browserPerm={browserPerm}
                onEnableBrowser={enableBrowserNotifications}
                onMarkRead={markNotificationRead}
                onMarkAllRead={markAllNotificationsRead}
                onDelete={deleteNotification}
                onClearAll={clearAllNotifications}
                onSendTest={sendTestNotification}
                onOpenMatch={(matchId) => {
                  const found = matches.find(m => m.id === matchId);
                  if (found) openMatch(found);
                }}
                onOpenPreferences={() => navigate('profile')}
                onRequireAuth={() => setAuthModalOpen(true)}
              />
            </div>
            {user ? (
              <button className="btn btn-sm" onClick={() => navigate('profile')}>
                <span className="avatar sm" style={{ width: 22, height: 22, fontSize: 9 }}>{initials(user.name)}</span>
                <span className="pill-text">{user.name}</span>
              </button>
            ) : (
              <button className="btn btn-primary btn-sm" onClick={() => setAuthModalOpen(true)}>
                <LogIn size={14} /> Sign In
              </button>
            )}
          </div>
        </header>

        <ToastStack toasts={toasts} onDismiss={id => setToasts(p => p.filter(t => t.id !== id))} />

        <main className="page-content">
          {tab === 'center' && (
            <MatchCenterPage
              matches={matches}
              externalMatches={externalMatches}
              externalInfo={externalInfo}
              externalLoading={externalLoading}
              onLoadExternal={loadExternalMatches}
              loading={matchesLoading}
              selectedMatchId={selectedMatch?.id}
              onSelectMatch={openMatch}
              onRefresh={() => loadMatches(true)}
              refreshing={refreshing}
              searchQuery={searchQuery}
              bookmarkedIds={bookmarkedIds}
              reminderIds={reminderIds}
              onToggleBookmark={toggleBookmark}
              onToggleReminder={toggleReminder}
            />
          )}

          {tab === 'live' && (
            <LiveMatchPage
              match={selectedMatch}
              fullData={fullData}
              balls={balls}
              loading={fullLoading}
              connectedStatus={wsStatus}
              staleInfo={staleInfo}
              bookmarked={selectedMatch ? bookmarkedIds.has(selectedMatch.id) : false}
              reminded={selectedMatch ? reminderIds.has(selectedMatch.id) : false}
              onBack={() => navigate('center')}
              onToggleBookmark={toggleBookmark}
              onToggleReminder={toggleReminder}
              onNavigate={navigate}
              onOpenPlayer={id => { setProfilePlayerId(id); navigate('players'); }}
            />
          )}

          {tab === 'analytics' && (
            <AnalyticsPage match={selectedMatch} matches={matches} onSelectMatch={setSelectedMatch} />
          )}

          {tab === 'players' && (
            <PlayersTeamsPage
              initialPlayerId={profilePlayerId}
              favorites={favorites}
              onToggleFavorite={toggleFavorite}
            />
          )}

          {tab === 'predict' && (
            <PredictionsPage
              match={selectedMatch}
              matches={matches}
              onSelectMatch={setSelectedMatch}
              token={token}
              notify={notify}
              onRequireAuth={() => setAuthModalOpen(true)}
            />
          )}

          {tab === 'fantasy' && (
            <FantasyPage
              match={selectedMatch}
              matches={matches}
              onSelectMatch={setSelectedMatch}
              token={token}
              notify={notify}
              onRequireAuth={() => setAuthModalOpen(true)}
            />
          )}

          {tab === 'chat' && (
            <FanZonePage
              match={selectedMatch}
              matches={matches}
              onSelectMatch={setSelectedMatch}
              messages={messages}
              setMessages={setMessages}
              token={token}
              user={user}
              notify={notify}
              onRequireAuth={() => setAuthModalOpen(true)}
            />
          )}

          {tab === 'ai' && (
            <AiAssistantPage
              match={selectedMatch}
              matches={matches}
              onSelectMatch={setSelectedMatch}
              notify={notify}
            />
          )}

          {tab === 'profile' && (
            <ProfilePage
              user={user}
              token={token}
              onUserUpdate={u => { setUser(u); localStorage.setItem('krikbuzz-user', JSON.stringify(u)); }}
              favorites={favorites}
              bookmarks={bookmarks}
              reminders={reminders}
              notifications={notifications}
              onRefreshEngagement={loadEngagement}
              onToggleFavorite={toggleFavorite}
              onToggleBookmark={toggleBookmark}
              onToggleReminder={toggleReminder}
              onOpenMatch={openMatch}
              onMarkNotificationRead={markNotificationRead}
              onMarkAllNotificationsRead={markAllNotificationsRead}
              onDeleteNotification={deleteNotification}
              onClearAllNotifications={clearAllNotifications}
              onSendTestNotification={sendTestNotification}
              browserPerm={browserPerm}
              onEnableBrowser={enableBrowserNotifications}
              notify={notify}
              onRequireAuth={() => setAuthModalOpen(true)}
            />
          )}

          {tab === 'admin' && (
            <AdminPage
              token={token}
              user={user}
              matches={matches}
              onRefreshMatches={() => loadMatches(true)}
              notify={notify}
            />
          )}
        </main>

        <footer className="page-footer">
          <span>© 2026 KRIKBUZZ LIVE · REAL-TIME CRICKET PLATFORM</span>
          <span>POSTGRESQL + WEBSOCKETS + GEMINI AI</span>
        </footer>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {[NAV_ITEMS[0], NAV_ITEMS[1], NAV_ITEMS[4], NAV_ITEMS[6], NAV_ITEMS[7]].map(item => {
          const Icon = item.icon;
          return (
            <button key={item.id} className={tab === item.id ? 'active' : ''} onClick={() => navigate(item.id)}>
              <Icon size={18} />
              <span>{item.short}</span>
            </button>
          );
        })}
      </nav>

      {/* Auth Modal */}
      {authModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed', inset: 0, zIndex: 100, display: 'grid', placeItems: 'center',
            background: 'rgba(2, 6, 23, 0.72)', backdropFilter: 'blur(6px)', padding: 16
          }}
          onClick={e => { if (e.target === e.currentTarget) setAuthModalOpen(false); }}
        >
          <div className="panel" style={{ width: '100%', maxWidth: 420, padding: 26 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <div className="section-kicker">Krikbuzz Account</div>
                <h2 style={{ margin: '4px 0 0', font: '800 22px Manrope, sans-serif' }}>
                  {authMode === 'login' ? 'Welcome back' : 'Create account'}
                </h2>
              </div>
              <button className="icon-btn ghost" onClick={() => setAuthModalOpen(false)} aria-label="Close"><X size={18} /></button>
            </div>
            <form onSubmit={submitAuth} className="form-grid">
              {authMode === 'signup' && (
                <div className="field">
                  <label>Full Name</label>
                  <input className="input" placeholder="Your name" value={authForm.name} onChange={e => setAuthForm({ ...authForm, name: e.target.value })} required />
                </div>
              )}
              <div className="field">
                <label>Email Address</label>
                <input className="input" type="email" placeholder="you@example.com" value={authForm.email} onChange={e => setAuthForm({ ...authForm, email: e.target.value })} required />
              </div>
              <div className="field">
                <label>Password</label>
                <input className="input" type="password" placeholder="Minimum 8 characters" minLength={8} value={authForm.password} onChange={e => setAuthForm({ ...authForm, password: e.target.value })} required />
              </div>
              <button className="btn btn-primary" type="submit" disabled={authBusy} style={{ marginTop: 6 }}>
                {authBusy ? 'Please wait...' : authMode === 'login' ? 'Sign In' : 'Create Account'}
              </button>
            </form>
            <button
              className="btn ghost"
              style={{ width: '100%', marginTop: 12, border: 0, background: 'transparent', color: 'var(--green-bright)' }}
              onClick={() => setAuthMode(authMode === 'login' ? 'signup' : 'login')}
            >
              {authMode === 'login' ? 'New here? Create an account' : 'Already registered? Sign in'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
