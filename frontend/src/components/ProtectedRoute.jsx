import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { PageSpinner } from './Spinner';

/**
 * Wraps a route to require authentication and optionally a specific role.
 * 
 * Usage:
 *   <Route path="/farmer" element={<ProtectedRoute roles={['FARMER']}><FarmerDashboard /></ProtectedRoute>} />
 */
export default function ProtectedRoute({ children, roles }) {
  const { isAuthenticated, isLoading, user, adminPreviewLogin } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <PageSpinner message="Restoring session..." />;
  }

  if (!isAuthenticated) {
    if (import.meta.env.DEV && roles && roles.includes('ADMIN') && location.pathname.startsWith('/admin')) {
      adminPreviewLogin();
      return children;
    }
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (roles && !roles.includes(user?.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return children;
}
