import React, { useState } from 'react';
import {
  Bell,
  CalendarDays,
  CloudSun,
  Cpu,
  LayoutDashboard,
  Leaf,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Search,
  Sprout,
  Store,
  Sun,
  User,
  X,
} from 'lucide-react';
import {
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom';

import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useFarm } from '../context/FarmContext';
import MascotBadge from '../components/MascotBadge';
import GlobalTaskAlarm from '../components/GlobalTaskAlarm';
import farmerMascot from '../assets/farmer_mascot.jpg';

/* =========================================================
   NAVIGATION (Organized per farm lifecycle & user needs)
========================================================= */

const navigation = [
  {
    label: 'Dashboard',
    path: '/dashboard',
    icon: LayoutDashboard,
  },
  {
    label: 'My Farm',
    path: '/farm',
    icon: Sprout,
  },
  {
    label: 'Crop Recommendation',
    path: '/recommendation',
    icon: Cpu,
  },
  {
    label: 'Market Prices',
    path: '/mandi',
    icon: Store,
  },
  {
    label: 'Weather',
    path: '/weather',
    icon: CloudSun,
  },
  {
    label: 'Crop Cycle',
    path: '/crop-monitor',
    icon: Leaf,
  },
  {
    label: 'Calendar',
    path: '/calendar',
    icon: CalendarDays,
  },
  {
    label: 'AI Advisory',
    path: '/ai-assistant',
    icon: MessageSquare,
  },
];

/* =========================================================
   BRAND
========================================================= */

function Brand() {
  return (
    <NavLink to="/dashboard" className="app-brand" style={{ display: 'flex', alignItems: 'center', gap: '10px', textDecoration: 'none' }}>
      <MascotBadge size={38} mode="welcome" />

      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: '18px', fontWeight: 850, color: '#ffffff', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
          Agri Mitra
        </span>
        <span style={{ fontSize: '10.5px', color: '#86efac', fontWeight: 600, letterSpacing: '0.02em', marginTop: '2px' }}>
          Smart Farming Companion 🌱
        </span>
      </div>
    </NavLink>
  );
}

/* =========================================================
   SIDEBAR
========================================================= */

function Sidebar({ mobileOpen, onClose }) {
  const { logout } = useAuth();

  return (
    <>
      <div
        className={`sidebar-backdrop ${mobileOpen ? 'is-visible' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        className={`app-sidebar ${mobileOpen ? 'is-open' : ''}`}
        style={{
          background: '#07331e',
          borderRight: '1px solid rgba(255, 255, 255, 0.08)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div className="sidebar-top" style={{ padding: '0 4px 18px' }}>
          <Brand />
          <button
            type="button"
            className="icon-button sidebar-close"
            onClick={onClose}
            aria-label="Close navigation"
            style={{ color: '#ffffff' }}
          >
            <X size={19} />
          </button>
        </div>

        {/* Navigation items */}
        <nav className="sidebar-nav" aria-label="Main navigation" style={{ gap: '3px', flex: 1 }}>
          {navigation.map(({ label, path, icon: Icon }) => (
            <NavLink
              key={label}
              to={path}
              onClick={onClose}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              style={({ isActive }) =>
                isActive
                  ? {
                      backgroundColor: '#cbf0da',
                      color: '#063a20',
                      fontWeight: 750,
                      borderRadius: '12px',
                    }
                  : {
                      color: '#cbd5e1',
                      borderRadius: '12px',
                    }
              }
            >
              <span className="nav-icon">
                <Icon size={18} />
              </span>
              <span className="nav-label">{label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Mascot Bottom Box */}
        <div className="am-sidebar-mascot-widget" style={{ padding: '16px 12px 12px', marginTop: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
          <div
            className="am-mascot-bubble"
            style={{
              background: '#ffffff',
              color: '#08381d',
              padding: '6px 12px',
              borderRadius: '12px',
              fontSize: '11px',
              fontWeight: '800',
              marginBottom: '10px',
              boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
              border: '1.5px solid #a3d99e',
              lineHeight: 1.3,
            }}
          >
            Growing Better Together 🌱
          </div>

          <img
            src={farmerMascot}
            alt="Agri Mitra Friendly Farmer"
            style={{
              width: '82px',
              height: '82px',
              borderRadius: '20px',
              objectFit: 'cover',
              boxShadow: '0 6px 18px rgba(0,0,0,0.35)',
              border: '2px solid rgba(163, 217, 158, 0.6)',
              marginBottom: '10px',
            }}
          />

          <NavLink
            to="/ai-assistant"
            className="am-sidebar-chat-btn"
            onClick={onClose}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '11.5px',
              fontWeight: '700',
              color: '#ffffff',
              background: 'rgba(255,255,255,0.12)',
              padding: '6px 12px',
              borderRadius: '10px',
              textDecoration: 'none',
              transition: 'background 0.2s',
            }}
          >
            <MessageSquare size={13} />
            <span>Chat with Agri Mitra</span>
          </NavLink>
        </div>

        {/* Sign out link */}
        <div style={{ paddingTop: '8px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <button
            type="button"
            className="nav-item sidebar-action"
            onClick={logout}
            style={{ color: '#94a3b8', background: 'transparent', border: 0, width: '100%', cursor: 'pointer' }}
          >
            <span className="nav-icon">
              <LogOut size={16} />
            </span>
            <span style={{ fontSize: '13px' }}>Sign out</span>
          </button>
        </div>
      </aside>
    </>
  );
}

/* =========================================================
   TOP BAR (Rendered for subpages, hidden on Dashboard)
========================================================= */

function Topbar({ onMenu }) {
  const farmCtx = useFarm();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [weather, setWeather] = useState(null);

  const activeFarm = farmCtx?.activeFarm;
  const farmTitle = activeFarm?.farm_name || activeFarm?.name || 'Sunrise Farm';
  const farmLocation = activeFarm?.village
    ? `${activeFarm.village}${activeFarm.district ? ', ' + activeFarm.district : ''}`
    : (activeFarm?.district
      ? `${activeFarm.district}, ${activeFarm.state || 'Karnataka'}`
      : 'Bengaluru, Karnataka');

  React.useEffect(() => {
    let mounted = true;
    if (activeFarm?.latitude && activeFarm?.longitude) {
      api
        .get(`/weather?lat=${activeFarm.latitude}&lon=${activeFarm.longitude}`)
        .then((res) => {
          if (mounted && res.data) setWeather(res.data);
        })
        .catch(() => {});
    }
    return () => {
      mounted = false;
    };
  }, [activeFarm?.latitude, activeFarm?.longitude]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && searchTerm.trim()) {
      navigate(`/ai-assistant?q=${encodeURIComponent(searchTerm.trim())}`);
    }
  };

  return (
    <header className="app-topbar am-modern-topbar">
      <div className="topbar-left-controls">
        <button
          type="button"
          className="icon-button mobile-menu"
          onClick={onMenu}
          aria-label="Open navigation"
        >
          <Menu size={21} />
        </button>

        <div className="topbar-search-box">
          <Search size={16} className="topbar-search-icon" />
          <input
            type="text"
            placeholder="Search crops, markets, or ask AI..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={handleKeyDown}
          />
        </div>
      </div>

      <div className="topbar-right-group">
        <NavLink to="/farm" className="topbar-pill farm-pill" title="Active Farm Location">
          <div className="topbar-pill-icon farm-pin-icon">
            <MapPin size={15} />
          </div>
          <div className="topbar-pill-labels">
            <span className="pill-primary">{farmLocation}</span>
            <span className="pill-secondary">Active Farm: {farmTitle}</span>
          </div>
        </NavLink>

        <NavLink to="/weather" className="topbar-pill weather-pill" title="Live Weather">
          <Sun size={17} className="topbar-weather-sun" />
          <div className="topbar-pill-labels">
            <span className="pill-primary">
              {weather?.temperature ? `${Math.round(weather.temperature)}°C` : '28°C'}
            </span>
            <span className="pill-secondary">
              {weather?.condition || 'Mostly Sunny'}
            </span>
          </div>
        </NavLink>

        <NavLink
          to="/calendar"
          className="topbar-icon-btn"
          aria-label="Notifications"
          title="Notifications & Calendar"
        >
          <Bell size={18} />
          <span className="topbar-dot" />
        </NavLink>

        <NavLink
          to="/farm"
          className="topbar-avatar-btn"
          aria-label="Profile"
          title="Farmer Profile & Settings"
        >
          <User size={18} />
        </NavLink>
      </div>
    </header>
  );
}

/* =========================================================
   MAIN APP LAYOUT
========================================================= */

export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const isDashboard = location.pathname === '/dashboard';

  return (
    <div className={`app-shell ${isDashboard ? 'dashboard-workspace' : ''}`}>
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />

      <div className="app-main" style={isDashboard ? { background: '#f5f7f2' } : {}}>
        {!isDashboard && <Topbar onMenu={() => setMobileOpen(true)} />}

        <main
          className="page-container"
          style={isDashboard ? { padding: 0, maxWidth: '100%' } : {}}
        >
          <Outlet />
        </main>
      </div>

      {/* Global Exact-Time Task Alarm Modal & Sound */}
      <GlobalTaskAlarm />
    </div>
  );
}