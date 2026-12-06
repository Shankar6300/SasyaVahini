import React from 'react';
import { CreditCard, LayoutDashboard, Navigation, Package } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function LogisticsSubnav({ activePage, open = false, onClose }) {
  const navigate = useNavigate();

  const links = [
    { page: 'operations', label: 'Overview & Fleet Operations', to: '/logistics', icon: LayoutDashboard },
    { page: 'shipments', label: 'Shipment Dispatch Center', to: '/logistics/shipments', icon: Package },
    { page: 'map', label: 'Live Route Map', to: '/logistics/map', icon: Navigation },
    { page: 'payments', label: 'Payments & Earnings', to: '/logistics/payments', icon: CreditCard },
  ];

  const handleNavigate = (path) => {
    navigate(path);
    onClose?.();
  };

  return (
    <>
      {open && (
        <button
          type="button"
          className="logistics-sidebar-backdrop"
          aria-label="Close logistics navigation"
          onClick={onClose}
        />
      )}
      <aside
        className={`logistics-page-subnav${open ? ' is-open' : ''}`}
        aria-label="Logistics navigation"
      >
        <div className="logistics-sidebar-title">Logistics</div>
        <nav className="logistics-page-subnav-links">
          {links.map(({ page, label, to, icon: Icon }) => (
            <button
              key={page}
              type="button"
              className={`logistics-subnav-item${page === activePage ? ' active' : ''}`}
              aria-current={page === activePage ? 'page' : undefined}
              onClick={() => handleNavigate(to)}
            >
              <Icon size={16} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </aside>
    </>
  );
}
