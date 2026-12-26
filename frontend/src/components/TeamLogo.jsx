// Crisp inline SVG country flags & franchise crests (zero external broken image links).

function normalizeKey(name = '') {
  return String(name).toLowerCase().trim().replace(/[^a-z0-9 ]/g, '');
}

function getFlagSvg(key) {
  if (key.includes('india') && !key.includes('mumbai')) {
    return (
      <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
        <rect width="36" height="12" y="0" fill="#FF9933" />
        <rect width="36" height="12" y="12" fill="#FFFFFF" />
        <rect width="36" height="12" y="24" fill="#138808" />
        <circle cx="18" cy="18" r="4.2" fill="none" stroke="#000080" strokeWidth="1.2" />
        <circle cx="18" cy="18" r="1" fill="#000080" />
      </svg>
    );
  }
  if (key.includes('australia')) {
    return (
      <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
        <rect width="36" height="36" fill="#002B7F" />
        <rect width="18" height="18" fill="#012169" />
        <path d="M0,0 L18,18 M18,0 L0,18" stroke="#fff" strokeWidth="3.2" />
        <path d="M0,0 L18,18 M18,0 L0,18" stroke="#C8102E" strokeWidth="1.6" />
        <path d="M9,0 V18 M0,9 H18" stroke="#fff" strokeWidth="4.5" />
        <path d="M9,0 V18 M0,9 H18" stroke="#C8102E" strokeWidth="2.5" />
        <circle cx="9" cy="27" r="2.6" fill="#fff" />
        <circle cx="27" cy="12" r="1.5" fill="#fff" />
        <circle cx="24" cy="20" r="1.5" fill="#fff" />
        <circle cx="30" cy="20" r="1.5" fill="#fff" />
        <circle cx="27" cy="28" r="1.7" fill="#fff" />
      </svg>
    );
  }
  if (key.includes('england')) {
    return (
      <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
        <rect width="36" height="36" fill="#FFFFFF" />
        <rect x="14.5" y="0" width="7" height="36" fill="#CE1124" />
        <rect x="0" y="14.5" width="36" height="7" fill="#CE1124" />
      </svg>
    );
  }
  if (key.includes('south africa')) {
    return (
      <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
        <rect width="36" height="18" y="0" fill="#E03C31" />
        <rect width="36" height="18" y="18" fill="#001489" />
        <path d="M0,0 L16,18 L0,36 L8,36 L21,21 L36,21 L36,15 L21,15 L8,0 Z" fill="#FFFFFF" />
        <path d="M0,3 L14,18 L0,33 L6,33 L19,19.5 L36,19.5 L36,16.5 L19,16.5 L6,3 Z" fill="#007749" />
        <polygon points="0,7 10,18 0,29" fill="#FFB81C" />
        <polygon points="0,10 7.5,18 0,26" fill="#000000" />
      </svg>
    );
  }
  if (key.includes('pakistan')) {
    return (
      <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
        <rect width="9" height="36" fill="#FFFFFF" />
        <rect x="9" width="27" height="36" fill="#01411C" />
        <circle cx="22.5" cy="18" r="7" fill="#FFFFFF" />
        <circle cx="24.5" cy="16.5" r="6" fill="#01411C" />
        <polygon points="27,13 28,15.5 30.5,15.5 28.5,17 29.2,19.5 27,18 24.8,19.5 25.5,17 23.5,15.5 26,15.5" fill="#FFFFFF" />
      </svg>
    );
  }
  if (key.includes('new zealand')) {
    return (
      <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
        <rect width="36" height="36" fill="#00247D" />
        <rect width="18" height="18" fill="#012169" />
        <path d="M0,0 L18,18 M18,0 L0,18" stroke="#fff" strokeWidth="3" />
        <path d="M9,0 V18 M0,9 H18" stroke="#fff" strokeWidth="4.2" />
        <path d="M9,0 V18 M0,9 H18" stroke="#CC142B" strokeWidth="2.4" />
        <circle cx="27" cy="10" r="2.1" fill="#CC142B" stroke="#fff" strokeWidth="0.9" />
        <circle cx="22" cy="18" r="1.9" fill="#CC142B" stroke="#fff" strokeWidth="0.9" />
        <circle cx="31" cy="17" r="1.9" fill="#CC142B" stroke="#fff" strokeWidth="0.9" />
        <circle cx="27" cy="27" r="2.2" fill="#CC142B" stroke="#fff" strokeWidth="0.9" />
      </svg>
    );
  }
  if (key.includes('bangladesh')) {
    return (
      <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
        <rect width="36" height="36" fill="#006A4E" />
        <circle cx="16.5" cy="18" r="8" fill="#F42A41" />
      </svg>
    );
  }
  if (key.includes('sri lanka')) {
    return (
      <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
        <rect width="36" height="36" fill="#FFBE29" />
        <rect x="2" y="3" width="6" height="30" fill="#00534E" />
        <rect x="8" y="3" width="6" height="30" fill="#EB7400" />
        <rect x="16" y="3" width="18" height="30" fill="#8D153A" />
        <circle cx="25" cy="18" r="5" fill="#FFBE29" />
      </svg>
    );
  }
  if (key.includes('thailand')) {
    return (
      <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
        <rect width="36" height="6" y="0" fill="#A51931" />
        <rect width="36" height="6" y="6" fill="#F4F5F8" />
        <rect width="36" height="12" y="12" fill="#2D2A4A" />
        <rect width="36" height="6" y="24" fill="#F4F5F8" />
        <rect width="36" height="6" y="30" fill="#A51931" />
      </svg>
    );
  }
  if (key.includes('uzbekistan')) {
    return (
      <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
        <rect width="36" height="11" y="0" fill="#0099B5" />
        <rect width="36" height="1.5" y="11" fill="#CE1126" />
        <rect width="36" height="11" y="12.5" fill="#FFFFFF" />
        <rect width="36" height="1.5" y="23.5" fill="#CE1126" />
        <rect width="36" height="11" y="25" fill="#1EB53A" />
        <circle cx="8" cy="5.5" r="3" fill="#fff" />
        <circle cx="9.2" cy="5.5" r="2.6" fill="#0099B5" />
      </svg>
    );
  }
  if (key.includes('afghanistan')) {
    return (
      <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
        <rect width="12" height="36" x="0" fill="#000000" />
        <rect width="12" height="36" x="12" fill="#BF0000" />
        <rect width="12" height="36" x="24" fill="#009900" />
        <circle cx="18" cy="18" r="4.5" fill="none" stroke="#fff" strokeWidth="1.3" />
      </svg>
    );
  }
  if (key.includes('west indies')) {
    return (
      <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
        <rect width="36" height="36" fill="#7B002C" />
        <circle cx="18" cy="18" r="10" fill="none" stroke="#FCD116" strokeWidth="2" />
        <text x="18" y="22" textAnchor="middle" fontSize="11" fontWeight="800" fill="#FCD116">WI</text>
      </svg>
    );
  }
  if (key.includes('ireland')) {
    return (
      <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
        <rect width="12" height="36" x="0" fill="#169B62" />
        <rect width="12" height="36" x="12" fill="#FFFFFF" />
        <rect width="12" height="36" x="24" fill="#FF883E" />
      </svg>
    );
  }
  if (key.includes('netherlands')) {
    return (
      <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
        <rect width="36" height="12" y="0" fill="#AE1C28" />
        <rect width="36" height="12" y="12" fill="#FFFFFF" />
        <rect width="36" height="12" y="24" fill="#21468B" />
      </svg>
    );
  }
  if (key.includes('zimbabwe')) {
    return (
      <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
        <rect width="36" height="36" fill="#006400" />
        <rect width="36" height="26" y="5" fill="#FFD200" />
        <rect width="36" height="16" y="10" fill="#D40000" />
        <rect width="36" height="6" y="15" fill="#000000" />
        <polygon points="0,0 14,18 0,36" fill="#FFFFFF" stroke="#000" strokeWidth="1.2" />
      </svg>
    );
  }
  if (key.includes('nepal')) {
    return (
      <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
        <rect width="36" height="36" fill="#0F172A" />
        <polygon points="8,4 28,17 16,17 29,32 8,32" fill="#DC143C" stroke="#003893" strokeWidth="2.2" />
      </svg>
    );
  }
  if (key.includes('usa') || key.includes('united states')) {
    return (
      <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
        <rect width="36" height="36" fill="#FFFFFF" />
        {[0, 6, 12, 18, 24, 30].map(y => <rect key={y} y={y} width="36" height="3" fill="#B22234" />)}
        <rect width="16" height="18" fill="#3C3B6E" />
      </svg>
    );
  }
  if (key.includes('united arab') || key === 'uae') {
    return (
      <svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true">
        <rect width="36" height="12" y="0" fill="#00732F" />
        <rect width="36" height="12" y="12" fill="#FFFFFF" />
        <rect width="36" height="12" y="24" fill="#000000" />
        <rect width="10" height="36" fill="#FF0000" />
      </svg>
    );
  }

  // IPL & Domestic franchise crests
  const crests = [
    { match: 'mumbai indians', bg: 'linear-gradient(135deg,#004BA0,#0EA5E9)', fg: '#FCD34D', text: 'MI' },
    { match: 'chennai super kings', bg: 'linear-gradient(135deg,#F59E0B,#EAB308)', fg: '#0A2540', text: 'CSK' },
    { match: 'royal challengers', bg: 'linear-gradient(135deg,#991B1B,#111827)', fg: '#FDE047', text: 'RCB' },
    { match: 'kolkata knight', bg: 'linear-gradient(135deg,#4C1D95,#1E1B4B)', fg: '#FACC15', text: 'KKR' },
    { match: 'sunrisers', bg: 'linear-gradient(135deg,#EA580C,#1C1917)', fg: '#FFFFFF', text: 'SRH' },
    { match: 'rajasthan royals', bg: 'linear-gradient(135deg,#DB2777,#1D4ED8)', fg: '#FFFFFF', text: 'RR' },
    { match: 'delhi capitals', bg: 'linear-gradient(135deg,#1D4ED8,#DC2626)', fg: '#FFFFFF', text: 'DC' },
    { match: 'punjab kings', bg: 'linear-gradient(135deg,#DC2626,#7F1D1D)', fg: '#FDE68A', text: 'PBKS' },
    { match: 'gujarat titans', bg: 'linear-gradient(135deg,#0F172A,#1E3A8A)', fg: '#FBBF24', text: 'GT' },
    { match: 'lucknow super', bg: 'linear-gradient(135deg,#0284C7,#06B6D4)', fg: '#FFFFFF', text: 'LSG' }
  ];

  const found = crests.find(c => key.includes(c.match));
  if (found) {
    return (
      <div
        style={{
          width: '100%', height: '100%', display: 'grid', placeItems: 'center',
          background: found.bg, color: found.fg, fontWeight: 900, fontSize: found.text.length > 2 ? 10 : 12,
          letterSpacing: '0.5px', fontFamily: 'Manrope, sans-serif'
        }}
      >
        {found.text}
      </div>
    );
  }

  return null;
}

export default function TeamLogo({ name = 'Team', logo = '', tone = 'green', large = false }) {
  const key = normalizeKey(name);
  const inline = !logo ? getFlagSvg(key) : null;
  const fallbackInitials = String(name).trim().split(/\s+/).slice(0, 2).map(x => x[0] || '').join('').toUpperCase() || 'KB';

  return (
    <div
      className={`team-mark ${tone} ${large ? 'lg' : ''}`}
      title={name}
      style={inline ? { padding: 0, border: '1px solid rgba(255,255,255,0.22)', background: 'transparent' } : undefined}
    >
      {logo ? (
        <img src={logo} alt={`${name} logo`} onError={e => { e.currentTarget.style.display = 'none'; }} />
      ) : inline ? inline : fallbackInitials}
    </div>
  );
}
