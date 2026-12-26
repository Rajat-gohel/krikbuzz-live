import { AlertTriangle, RefreshCw, X, CheckCircle2, Info } from 'lucide-react';
import TeamLogo from './TeamLogo.jsx';

export function TeamMark({ name, logo, tone = 'green', large = false }) {
  return <TeamLogo name={name} logo={logo} tone={tone} large={large} />;
}

export function StatTile({ label, value, hint }) {
  return (
    <div className="stat-tile">
      <span>{label}</span>
      <strong>{value}</strong>
      {hint && <small>{hint}</small>}
    </div>
  );
}

export function BallPill({ tag, isWicket, extraType, runs }) {
  const cls = isWicket
    ? 'wicket'
    : tag === '6' || runs === 6
      ? 'six'
      : tag === '4' || runs === 4
        ? 'four'
        : extraType
          ? 'extra'
          : '';
  return <span className={`ball-pill ${cls}`}>{tag ?? (isWicket ? 'W' : runs ?? 0)}</span>;
}

export function EmptyState({ icon: Icon, title, subtitle, action }) {
  return (
    <div className="state-box">
      {Icon && <Icon size={28} />}
      <strong>{title}</strong>
      {subtitle && <span>{subtitle}</span>}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="state-box">
      <AlertTriangle size={28} color="#f43f5e" />
      <strong>Something went wrong</strong>
      <span>{message}</span>
      {onRetry && (
        <button className="btn btn-sm" onClick={onRetry}>
          <RefreshCw size={14} /> Retry
        </button>
      )}
    </div>
  );
}

export function SkeletonGrid({ count = 4 }) {
  return (
    <div className="match-grid">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="panel" style={{ display: 'grid', gap: 12 }}>
          <div className="skeleton" style={{ height: 14, width: '40%' }} />
          <div className="skeleton" style={{ height: 24, width: '85%' }} />
          <div className="skeleton" style={{ height: 24, width: '75%' }} />
          <div className="skeleton" style={{ height: 12, width: '55%' }} />
        </div>
      ))}
    </div>
  );
}

export function ToastStack({ toasts, onDismiss }) {
  if (!toasts.length) return null;
  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map(t => (
        <div key={t.id} className={`toast ${t.type === 'error' ? 'error' : ''}`}>
          {t.type === 'error' ? <AlertTriangle size={16} /> : t.type === 'success' ? <CheckCircle2 size={16} color="#34d399" /> : <Info size={16} color="#38bdf8" />}
          <span style={{ flex: 1 }}>{t.message}</span>
          <button className="icon-btn ghost" style={{ width: 24, height: 24 }} onClick={() => onDismiss(t.id)} aria-label="Dismiss notification">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
