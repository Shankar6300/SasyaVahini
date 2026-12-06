import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import UnauthorizedPage from './pages/UnauthorizedPage';
import AdminLoginPage from './pages/admin/AdminLoginPage';
import AdminLayout from './pages/admin/AdminLayout';
import AdminSecurityPage from './pages/admin/AdminSecurityPage';
import AdminUsersPage from './pages/admin/AdminUsersPage';
import AdminFleetPage from './pages/admin/AdminFleetPage';
import AdminDisputesPage from './pages/admin/AdminDisputesPage';

export default function AdminApp() {
  return (
    <Routes>
      <Route path="/admin/login" element={<AdminLoginPage />} />
      <Route path="/login" element={<Navigate to="/admin/login" replace />} />
      <Route path="/unauthorized" element={<UnauthorizedPage />} />

      <Route
        path="/admin"
        element={
          <ProtectedRoute roles={['ADMIN']}>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminSecurityPage />} />
        <Route path="users" element={<AdminUsersPage />} />
        <Route path="fleet" element={<AdminFleetPage />} />
        <Route path="disputes" element={<AdminDisputesPage />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>

      <Route path="/" element={<Navigate to="/admin" replace />} />
      <Route path="*" element={<Navigate to="/admin" replace />} />
    </Routes>
  );
}
