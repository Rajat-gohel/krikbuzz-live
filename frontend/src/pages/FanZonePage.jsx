import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, ShieldCheck } from 'lucide-react';
import { apiFetch, formatRelativeTime, initials } from '../lib/api.js';
import { EmptyState } from '../components/UI.jsx';

const EMOJIS = ['🔥', '👏', '🎉', '😮', '💔', '🏏'];

export default function FanZonePage({
  match,
  matches = [],
  onSelectMatch,
  messages = [],
  setMessages,
  token,
  user,
  notify,
  onRequireAuth
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!text.trim() || !match) return;
    if (!token) { notify('Please sign in to chat.', 'error'); onRequireAuth?.(); return; }
    setSending(true);
    try {
      const res = await apiFetch(`/api/matches/${match.id}/chat`, {
        method: 'POST',
        body: JSON.stringify({ text })
      }, token);
      if (res.message) {
        setMessages(old => old.some(m => m.id === res.message.id) ? old : [...old, res.message].slice(-100));
      }
      setText('');
    } catch (err) { notify(err.message, 'error'); }
    finally { setSending(false); }
  };

  const toggleReaction = async (messageId, emoji) => {
    if (!token) { notify('Sign in to react to messages.', 'error'); onRequireAuth?.(); return; }
    try {
      const res = await apiFetch(`/api/chat/${messageId}/react`, {
        method: 'POST',
        body: JSON.stringify({ emoji })
      }, token);
      setMessages(old => old.map(m => m.id === messageId ? { ...m, reactions: res.reactions } : m));
    } catch (err) { notify(err.message, 'error'); }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="section-kicker">Fan Zone</div>
          <h1>Live matchday <em>chat.</em></h1>
          <p>Real-time WebSocket community with emoji reactions, persistent history, rate limits &amp; AI moderation.</p>
        </div>
        {match && (
          <select className="select" style={{ width: 'auto', minWidth: 220 }} value={match.id} onChange={e => {
            const m = matches.find(x => x.id === e.target.value);
            if (m) onSelectMatch(m);
          }}>
            {matches.map(m => <option key={m.id} value={m.id}>{m.teamA} vs {m.teamB} Chat</option>)}
          </select>
        )}
      </div>

      <div className="panel">
        <div className="panel-header">
          <div className="panel-title">
            <div className="panel-icon blue"><MessageCircle size={17} /></div>
            <div>
              <h3>{match ? `${match.teamA} vs ${match.teamB}` : 'Match Chat'}</h3>
              <small>{messages.length} recent messages loaded</small>
            </div>
          </div>
          <span className="badge live"><ShieldCheck size={12} /> Moderated · 5 msgs/10s</span>
        </div>

        <div className="feed-list" style={{ minHeight: 320, maxHeight: 480, paddingRight: 4 }}>
          {messages.length ? messages.map((m, idx) => (
            <div key={m.id || idx} className="chat-msg">
              <div className="avatar sm">
                {m.user?.avatarUrl ? <img src={m.user.avatarUrl} alt={m.user.name} /> : initials(m.user?.name || 'F')}
              </div>
              <div className="chat-body">
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12 }}>
                  <strong>{m.user?.name || 'Fan'}</strong>
                  {m.user?.role === 'admin' && <span className="badge estimated">Admin</span>}
                  <small style={{ color: 'var(--muted)' }}>{formatRelativeTime(m.createdAt)}</small>
                </div>
                <p>{m.text}</p>
                <div className="reaction-row">
                  {(m.reactions || []).map(r => (
                    <button
                      key={r.emoji}
                      className={`reaction-btn ${user && r.userIds?.includes(user.id) ? 'mine' : ''}`}
                      onClick={() => toggleReaction(m.id, r.emoji)}
                    >
                      {r.emoji} {r.count}
                    </button>
                  ))}
                  {m.id && EMOJIS.map(emoji => (
                    <button key={`add-${emoji}`} className="reaction-btn" style={{ opacity: 0.65 }} onClick={() => toggleReaction(m.id, emoji)} title={`React ${emoji}`}>
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )) : <EmptyState icon={MessageCircle} title="No messages yet" subtitle="Be the first fan to cheer your team!" />}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={sendMessage} style={{ display: 'flex', gap: 9, marginTop: 14, flexWrap: 'wrap' }}>
          <input
            className="input"
            style={{ flex: 1, minWidth: 200 }}
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder={token ? 'Share your match reaction...' : 'Sign in to join the conversation...'}
            maxLength={500}
          />
          <button className="btn btn-primary" disabled={sending || !text.trim() || !match}>
            <Send size={15} /> {sending ? 'Sending...' : 'Send'}
          </button>
        </form>
      </div>
    </div>
  );
}
