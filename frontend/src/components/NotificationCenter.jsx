import { useEffect, useRef, useState } from 'react';
import {
  Bell, BellRing, CheckCheck, Trash2, Settings, X, Radio, Trophy,
  CalendarClock, Megaphone, Sparkles, Send
} from 'lucide-react';
import { formatRelativeTime } from '../lib/api.js';

function getTypeMeta(type) {
  switch (type) {
    case 'wicket': return { icon: Radio, cls: 'danger' };
    case 'result': return { icon: Trophy, cls: 'gold' };
    case 'prediction': return { icon: Trophy, cls: '' };
    case 'reminder': return { icon: CalendarClock, cls: 'blue' };
    case 'announcement': return { icon: Megaphone, cls: 'purple' };
    case 'challenge': return { icon: Sparkles, cls: 'gold' };
    default: return { icon: Bell, cls: 'blue' };
  }
}

export default function NotificationCenter({
  open,
  onClose,
  notifications = [],
  token,
  browserPerm,
  onEnableBrowser,
  onMarkRead,
  onMarkAllRead,
  onDelete,
  onClearAll,
  onSendTest,
  onOpenMatch,
  onOpenPreferences,
  onRequireAuth
}) {
  const [filter, setFilter] = useState('all'); // 'all' | 'unread'
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    const onClick = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target) && !e.target.closest('[data-notif-trigger]')) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
    };
  }, [open, onClose]);

  if (!open) return null;

  const unreadCount = notifications.filter(n => !n.read).length;
  const shown = filter === 'unread' ? notifications.filter(n => !n.read) : notifications;

  return (
    <div ref={panelRef} className="notif-popover" role="dialog" aria-label="Notifications">
      <div className="notif-popover-head">
        <div>
          <strong>Notifications</strong>
          <small>{unreadCount} unread</small>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          {token && (
            <button className="icon-btn ghost" style={{ width: 28, height: 28 }} onClick={() => { onClose?.(); onOpenPreferences?.(); }} title="Notification preferences" aria-label="Notification preferences">
              <Settings size={14} />
            </button>
          )}
          <button className="icon-btn ghost" style={{ width: 28, height: 28 }} onClick={onClose} aria-label="Close notifications">
            <X size={15} />
          </button>
        </div>
      </div>

      {!token ? (
        <div className="state-box" style={{ minHeight: 150, padding: 18 }}>
          <Bell size={24} />
          <strong>Sign in for live alerts</strong>
          <span>Get real-time wicket updates, match reminders, prediction results, and announcements.</span>
          <button className="btn btn-primary btn-sm" onClick={() => { onClose?.(); onRequireAuth?.(); }}>Sign In</button>
        </div>
      ) : (
        <>
          <div className="notif-popover-tools">
            <div className="filter-group" style={{ padding: 2 }}>
              <button className={`btn btn-sm ${filter === 'all' ? 'active-pill' : ''}`} style={{ border: 0, padding: '4px 9px' }} onClick={() => setFilter('all')}>All ({notifications.length})</button>
              <button className={`btn btn-sm ${filter === 'unread' ? 'active-pill' : ''}`} style={{ border: 0, padding: '4px 9px' }} onClick={() => setFilter('unread')}>Unread ({unreadCount})</button>
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              {unreadCount > 0 && (
                <button className="btn btn-sm" style={{ padding: '4px 8px' }} onClick={onMarkAllRead} title="Mark all read">
                  <CheckCheck size={13} /> Read all
                </button>
              )}
              {notifications.length > 0 && (
                <button className="btn btn-sm btn-danger" style={{ padding: '4px 8px' }} onClick={onClearAll} title="Clear all notifications">
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          </div>

          <div className="notif-browser-row">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5 }}>
              <BellRing size={13} color={browserPerm === 'granted' ? '#34d399' : 'var(--muted)'} />
              Desktop alerts: <strong>{browserPerm === 'granted' ? 'On' : browserPerm === 'denied' ? 'Blocked' : browserPerm === 'unsupported' ? 'Unavailable' : 'Off'}</strong>
            </span>
            <div style={{ display: 'flex', gap: 5 }}>
              {browserPerm === 'default' && (
                <button className="btn btn-sm active-pill" style={{ padding: '3px 8px', fontSize: 11 }} onClick={onEnableBrowser}>Enable</button>
              )}
              <button className="btn btn-sm" style={{ padding: '3px 8px', fontSize: 11 }} onClick={onSendTest}>
                <Send size={11} /> Test
              </button>
            </div>
          </div>

          <div className="notif-popover-list">
            {shown.length ? shown.map(n => {
              const meta = getTypeMeta(n.type);
              const Icon = meta.icon;
              return (
                <div key={n.id} className={`notif-item ${n.read ? '' : 'unread'}`}>
                  <div className={`panel-icon ${meta.cls}`} style={{ width: 30, height: 30 }}>
                    <Icon size={14} />
                  </div>
                  <button
                    className="notif-item-body"
                    onClick={() => {
                      if (!n.read) onMarkRead?.(n.id);
                      if (n.matchId) { onOpenMatch?.(n.matchId); onClose?.(); }
                    }}
                  >
                    <strong>{n.title}</strong>
                    <span>{n.body}</span>
                    <small>{formatRelativeTime(n.createdAt)}{n.matchId ? ' · Open match' : ''}</small>
                  </button>
                  <button
                    className="icon-btn ghost"
                    style={{ width: 26, height: 26, flexShrink: 0, color: 'var(--muted)' }}
                    onClick={() => onDelete?.(n.id)}
                    title="Delete notification"
                    aria-label="Delete notification"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            }) : (
              <div className="state-box" style={{ minHeight: 130, padding: 16 }}>
                <Bell size={22} />
                <strong>{filter === 'unread' ? 'No unread alerts' : 'No notifications yet'}</strong>
                <span>Click Test above to verify real-time notifications.</span>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
