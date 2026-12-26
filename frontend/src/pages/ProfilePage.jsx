import { useEffect, useState } from 'react';
import { Bell, BellRing, Bookmark, Heart, History, Save, User, CheckCheck, Trash2, Send } from 'lucide-react';
import { apiFetch, formatDateTime, initials } from '../lib/api.js';
import { EmptyState } from '../components/UI.jsx';

export default function ProfilePage({
  user,
  token,
  onUserUpdate,
  favorites = [],
  bookmarks = [],
  reminders = [],
  notifications = [],
  onRefreshEngagement,
  onToggleFavorite,
  onToggleBookmark,
  onToggleReminder,
  onOpenMatch,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onDeleteNotification,
  onClearAllNotifications,
  onSendTestNotification,
  browserPerm,
  onEnableBrowser,
  notify,
  onRequireAuth
}) {
  const [subTab, setSubTab] = useState('profile');
  const [notifFilter, setNotifFilter] = useState('all');
  const [form, setForm] = useState({
    name: user?.name || '',
    bio: user?.bio || '',
    avatarUrl: user?.avatarUrl || '',
    favoriteTeam: user?.favoriteTeam || '',
    favoritePlayer: user?.favoritePlayer || '',
    notifPreferences: user?.notifPreferences || { wickets: true, reminders: true, predictions: true, chat: false }
  });
  const [activities, setActivities] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setForm({
        name: user.name || '',
        bio: user.bio || '',
        avatarUrl: user.avatarUrl || '',
        favoriteTeam: user.favoriteTeam || '',
        favoritePlayer: user.favoritePlayer || '',
        notifPreferences: user.notifPreferences || { wickets: true, reminders: true, predictions: true, chat: false }
      });
    }
  }, [user?.id]);

  useEffect(() => {
    if (token && subTab === 'activity') {
      apiFetch('/api/activity', {}, token).then(r => setActivities(r.activities || [])).catch(() => {});
    }
  }, [token, subTab]);

  if (!token || !user) {
    return (
      <EmptyState
        icon={User}
        title="Sign in to view your profile"
        subtitle="Manage your avatar, favorite teams/players, bookmarks, reminders, notifications, and activity history."
        action={<button className="btn btn-primary" onClick={onRequireAuth}>Sign In / Register</button>}
      />
    );
  }

  const saveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch('/api/profile', {
        method: 'PUT',
        body: JSON.stringify(form)
      }, token);
      onUserUpdate?.(res.user);
      notify('Profile updated!', 'success');
    } catch (err) { notify(err.message, 'error'); }
    finally { setSaving(false); }
  };

  const markAllRead = async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'PATCH' }, token);
      notify('All notifications marked read.', 'success');
      onRefreshEngagement?.();
    } catch (err) { notify(err.message, 'error'); }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="section-kicker">Your Account</div>
          <h1>Hello, <em>{user.name}.</em></h1>
          <p>Edit profile, manage favorites, match bookmarks, reminders, notifications, and history.</p>
        </div>
        <span className={`badge ${user.role === 'admin' ? 'estimated' : 'live'}`}>{user.role}</span>
      </div>

      <nav className="subtabs">
        {[
          { id: 'profile', label: 'Edit Profile' },
          { id: 'favorites', label: `Favorites (${favorites.length})` },
          { id: 'bookmarks', label: `Bookmarks & Reminders (${bookmarks.length + reminders.length})` },
          { id: 'notifications', label: `Notifications (${notifications.filter(n => !n.read).length})` },
          { id: 'activity', label: 'Activity History' }
        ].map(t => (
          <button key={t.id} className={`subtab ${subTab === t.id ? 'active' : ''}`} onClick={() => setSubTab(t.id)}>{t.label}</button>
        ))}
      </nav>

      {subTab === 'profile' && (
        <div className="panel" style={{ maxWidth: 680 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
            <div className="avatar lg">
              {form.avatarUrl ? <img src={form.avatarUrl} alt={form.name} /> : initials(form.name)}
            </div>
            <div>
              <h3 style={{ margin: 0 }}>{user.name}</h3>
              <small style={{ color: 'var(--muted)' }}>{user.email}</small>
            </div>
          </div>

          <form onSubmit={saveProfile} className="form-grid">
            <div className="grid-2">
              <div className="field"><label>Display Name</label><input className="input" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required /></div>
              <div className="field"><label>Avatar Image URL (optional)</label><input className="input" placeholder="https://..." value={form.avatarUrl} onChange={e => setForm({ ...form, avatarUrl: e.target.value })} /></div>
            </div>
            <div className="grid-2">
              <div className="field"><label>Favorite Team</label><input className="input" value={form.favoriteTeam} onChange={e => setForm({ ...form, favoriteTeam: e.target.value })} placeholder="India" /></div>
              <div className="field"><label>Favorite Player</label><input className="input" value={form.favoritePlayer} onChange={e => setForm({ ...form, favoritePlayer: e.target.value })} placeholder="Virat Kohli" /></div>
            </div>
            <div className="field"><label>Bio</label><textarea className="textarea" rows="3" value={form.bio} onChange={e => setForm({ ...form, bio: e.target.value })} placeholder="Passionate cricket fan..." /></div>
            <div className="panel" style={{ background: 'var(--surface-2)', padding: 14 }}>
              <strong style={{ fontSize: 12.5, display: 'block', marginBottom: 10 }}>Notification Preferences</strong>
              <div className="grid-2">
                {[
                  ['wickets', 'Wicket & Milestone Alerts'],
                  ['reminders', 'Match Reminders'],
                  ['predictions', 'Prediction Results'],
                  ['chat', 'Fan Chat Replies']
                ].map(([key, label]) => (
                  <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(form.notifPreferences?.[key])}
                      onChange={e => setForm({ ...form, notifPreferences: { ...form.notifPreferences, [key]: e.target.checked } })}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
            <button className="btn btn-primary" disabled={saving} style={{ width: 'fit-content' }}>
              <Save size={15} /> {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        </div>
      )}

      {subTab === 'favorites' && (
        <div className="panel">
          <div className="panel-header"><h3>Followed Teams &amp; Players</h3></div>
          {favorites.length ? (
            <div className="match-grid">
              {favorites.map(f => (
                <div key={f.id} className="stat-tile" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <span>{f.entityType.toUpperCase()}</span>
                    <strong style={{ fontSize: 15 }}>{f.label}</strong>
                  </div>
                  <button className="btn btn-sm btn-danger" onClick={() => onToggleFavorite?.(f.entityType, f.entityId, f.label)}>Unfollow</button>
                </div>
              ))}
            </div>
          ) : <EmptyState icon={Heart} title="No favorites yet" subtitle="Heart teams or players from the Teams & Players page." />}
        </div>
      )}

      {subTab === 'bookmarks' && (
        <div className="grid-2">
          <div className="panel">
            <div className="panel-header"><h3>Bookmarked Matches</h3></div>
            {bookmarks.length ? bookmarks.map(b => (
              <div key={b.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                <button style={{ background: 'transparent', border: 0, textAlign: 'left' }} onClick={() => onOpenMatch?.(b.match)}>
                  <strong>{b.match.teamA} vs {b.match.teamB}</strong>
                  <small style={{ display: 'block', color: 'var(--muted)' }}>{b.match.format} · {b.match.status}</small>
                </button>
                <button className="btn btn-sm btn-danger" onClick={() => onToggleBookmark?.(b.matchId)}>Remove</button>
              </div>
            )) : <EmptyState icon={Bookmark} title="No bookmarks" subtitle="Bookmark any match from Match Center." />}
          </div>

          <div className="panel">
            <div className="panel-header"><h3>Match Reminders</h3></div>
            {reminders.length ? reminders.map(r => (
              <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                <div>
                  <strong>{r.match.teamA} vs {r.match.teamB}</strong>
                  <small style={{ display: 'block', color: 'var(--muted)' }}>Remind at {formatDateTime(r.remindAt)}</small>
                </div>
                <button className="btn btn-sm btn-danger" onClick={() => onToggleReminder?.(r.matchId)}>Cancel</button>
              </div>
            )) : <EmptyState icon={Bell} title="No reminders" subtitle="Click Remind Me on upcoming or live matches." />}
          </div>
        </div>
      )}

      {subTab === 'notifications' && (
        <div className="panel">
          <div className="panel-header">
            <div className="panel-title">
              <h3>Notifications Inbox</h3>
              <small>Real-time wickets, reminders, predictions &amp; announcements</small>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <div className="filter-group" style={{ padding: 2 }}>
                <button className={`btn btn-sm ${notifFilter === 'all' ? 'active-pill' : ''}`} style={{ border: 0 }} onClick={() => setNotifFilter('all')}>All ({notifications.length})</button>
                <button className={`btn btn-sm ${notifFilter === 'unread' ? 'active-pill' : ''}`} style={{ border: 0 }} onClick={() => setNotifFilter('unread')}>Unread ({notifications.filter(n => !n.read).length})</button>
              </div>
              {browserPerm === 'default' && (
                <button className="btn btn-sm active-pill" onClick={onEnableBrowser}><BellRing size={14} /> Enable Desktop</button>
              )}
              <button className="btn btn-sm" onClick={onSendTestNotification}><Send size={14} /> Test Alert</button>
              {notifications.some(n => !n.read) && (
                <button className="btn btn-sm" onClick={onMarkAllNotificationsRead || markAllRead}><CheckCheck size={14} /> Mark all read</button>
              )}
              {notifications.length > 0 && (
                <button className="btn btn-sm btn-danger" onClick={onClearAllNotifications}><Trash2 size={14} /> Clear all</button>
              )}
            </div>
          </div>
          {notifications.filter(n => notifFilter === 'all' || !n.read).length ? notifications.filter(n => notifFilter === 'all' || !n.read).map(n => (
            <div key={n.id} className="feed-item" style={{ opacity: n.read ? 0.72 : 1, background: n.read ? 'transparent' : 'rgba(16,185,129,0.06)', borderRadius: 10, padding: '10px' }}>
              <div className="panel-icon"><Bell size={15} /></div>
              <div className="feed-copy" style={{ cursor: 'pointer' }} onClick={() => { if (!n.read) onMarkNotificationRead?.(n.id); }}>
                <strong>{n.title} {!n.read && <span className="badge live">new</span>}</strong>
                <small>{n.body} · {formatDateTime(n.createdAt)}</small>
              </div>
              <div style={{ display: 'flex', gap: 5 }}>
                {!n.read && <button className="btn btn-sm" onClick={() => onMarkNotificationRead?.(n.id)} title="Mark read"><CheckCheck size={13} /></button>}
                <button className="btn btn-sm btn-danger" onClick={() => onDeleteNotification?.(n.id)} title="Delete"><Trash2 size={13} /></button>
              </div>
            </div>
          )) : <EmptyState icon={Bell} title={notifFilter === 'unread' ? 'No unread alerts' : 'All caught up!'} subtitle="No notifications yet." />}
        </div>
      )}

      {subTab === 'activity' && (
        <div className="panel">
          <div className="panel-header"><h3>Your Activity History</h3></div>
          {activities.length ? activities.map(a => (
            <div key={a.id} className="feed-item">
              <div className="panel-icon blue"><History size={15} /></div>
              <div className="feed-copy">
                <strong style={{ textTransform: 'capitalize' }}>{a.action.replace(/_/g, ' ')}</strong>
                <small>{formatDateTime(a.createdAt)}</small>
              </div>
            </div>
          )) : <EmptyState icon={History} title="No activity yet" subtitle="Predictions, chats, bookmarks, and profile updates appear here." />}
        </div>
      )}
    </div>
  );
}
