import React from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Leaf, LogOut, Menu, X, UserCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import RoleBadge from './RoleBadge';
import LanguageSelector from './LanguageSelector';
import NotificationBell from './NotificationBell';
import { useState } from 'react';

export default function Navbar({
  logisticsNavOpen = false,
  onToggleLogisticsNav,
  onCloseLogisticsNav,
}) {
  const { user, isAuthenticated, logout } = useAuth();
  const { t } = useTranslation();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const ROLE_NAV = {
    FARMER: [
      { label: t('nav.dashboard', 'Dashboard'), to: '/farmer' },
      { label: t('nav.marketIntelligence', 'Market Intelligence'), to: '/market-intelligence' },
      { label: t('farmer.myListings', 'My Listings'), to: '/farmer' },
    ],
    FPO: [
      { label: t('nav.dashboard', 'Dashboard'), to: '/fpo' },
      { label: t('nav.marketIntelligence', 'Market Intelligence'), to: '/market-intelligence' },
      { label: t('fpo.members', 'Members'), to: '/fpo' },
    ],
    BUYER: [
      { label: t('nav.dashboard', 'Dashboard'), to: '/buyer' },
      { label: t('nav.marketIntelligence', 'Market Intelligence'), to: '/market-intelligence' },
      { label: t('buyer.browse', 'Marketplace'), to: '/buyer/marketplace' },
    ],
    LOGISTICS: [],
    ADMIN: [
      { label: t('nav.dashboard', 'Admin Center'), to: '/admin' },
      { label: t('nav.marketIntelligence', 'Market Intelligence'), to: '/market-intelligence' },
      { label: t('nav.logistics', 'Fleet Operations'), to: '/logistics' },
    ],
  };

  const navItems = isAuthenticated && user?.role ? ROLE_NAV[user.role] ?? [] : [];
  const isLogisticsPortal = isAuthenticated && location.pathname.startsWith('/logistics');
  const showPrimaryNav = !isAuthenticated || (!isLogisticsPortal && navItems.length > 0);

  return (
    <nav className="nav shadow-sm" role="navigation" aria-label="Main navigation">
      <div className="nav-inner">
        {/* Brand */}
        <Link to="/" className="nav-brand" aria-label="SasyaVahini home">
          <Leaf size={28} color="#07875B" strokeWidth={2.5} />
          <span className="nav-brand-text">SasyaVahini</span>
        </Link>

        {/* Desktop nav links */}
        {showPrimaryNav && (
          <ul
            className={`nav-links${mobileOpen ? ' mobile-open' : ''}`}
            aria-label="Navigation links"
            onClick={() => setMobileOpen(false)}
          >
            {!isAuthenticated ? (
              <>
                <li>
                  <NavLink to="/" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`} end>
                    {t('nav.home', 'Home')}
                  </NavLink>
                </li>
                <li>
                  <NavLink to="/login" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                    🌾 {t('nav.farmerPortal', 'Farmer Portal')}
                  </NavLink>
                </li>
                <li>
                  <NavLink to="/buyer/login" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                    🛒 {t('nav.buyerPortal', 'Buyer Portal')}
                  </NavLink>
                </li>
                <li>
                  <NavLink to="/logistics/login" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                    🚚 {t('nav.logisticsPortal', 'Logistics Portal')}
                  </NavLink>
                </li>
                <li>
                  <NavLink to="/admin" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                    🏛️ {t('nav.adminPortal', 'Admin Portal')}
                  </NavLink>
                </li>
              </>
            ) : (
              navItems.map((item) => (
                <li key={item.to + item.label}>
                  <NavLink to={item.to} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`} end>
                    {item.label}
                  </NavLink>
                </li>
              ))
            )}
          </ul>
        )}

        {/* Actions */}
        <div className="nav-actions">
          {/* Notification Bell (for non-logistics portals, logistics has it in its operations bar) */}
          {isAuthenticated && user?.role !== 'LOGISTICS' && <NotificationBell />}

          {isAuthenticated && user?.role === 'LOGISTICS' && (
            <>
              <NotificationBell />
              <Link
                to="/logistics?tab=profile"
                className="nav-logistics-profile"
                aria-label="Open logistics profile"
                onClick={onCloseLogisticsNav}
              >
                <UserCircle size={30} />
                <span className="nav-logistics-identity">
                  <strong>{user?.name || 'Logistics Partner'}</strong>
                  <small>{user?.email || ''}</small>
                </span>
              </Link>
            </>
          )}

          {/* Multilingual Selector */}
          <LanguageSelector className="nav-language-selector" />

          {isAuthenticated ? (
            <>
              {user?.role !== 'LOGISTICS' && (
                <>
                  <RoleBadge role={user?.role} />
                  <span className="text-sm font-medium text-slate-700 hidden sm:inline">
                    {user?.name || user?.email}
                  </span>
                </>
              )}
              <button className="btn btn-ghost btn-sm nav-logout" onClick={logout} aria-label="Log out">
                <LogOut size={16} />
                <span className="hidden sm:inline">{t('nav.logout', 'Logout')}</span>
              </button>
            </>
          ) : (
            <div className="nav-auth-links flex items-center gap-1.5 flex-wrap">
              <NavLink to="/login" className="btn btn-ghost btn-sm" style={{ fontWeight: 600 }}>
                🌾 {t('nav.farmerLogin', 'Farmer')}
              </NavLink>
              <NavLink to="/buyer/login" className="btn btn-ghost btn-sm" style={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                🛒 {t('nav.buyerLogin', 'Buyer')}
              </NavLink>
              <NavLink to="/logistics/login" className="btn btn-ghost btn-sm" style={{ fontWeight: 600 }}>
                🚚 {t('nav.logisticsLogin', 'Logistics')}
              </NavLink>
              <NavLink to="/register" className="btn btn-primary btn-sm">{t('nav.register', 'Get Started')}</NavLink>
            </div>
          )}

          {/* Mobile hamburger */}
          {(showPrimaryNav || isLogisticsPortal) && (
            <button
              className="btn btn-ghost btn-sm btn-icon md:hidden"
              id="mobile-menu-btn"
              aria-label={
                isLogisticsPortal
                  ? logisticsNavOpen ? 'Close logistics navigation' : 'Open logistics navigation'
                  : 'Toggle mobile menu'
              }
              aria-expanded={isLogisticsPortal ? logisticsNavOpen : mobileOpen}
              onClick={() => {
                if (isLogisticsPortal) onToggleLogisticsNav?.();
                else setMobileOpen((open) => !open);
              }}
            >
              {(isLogisticsPortal ? logisticsNavOpen : mobileOpen) ? <X size={20} /> : <Menu size={20} />}
            </button>
          )}
        </div>
      </div>
    </nav>
  );
}
