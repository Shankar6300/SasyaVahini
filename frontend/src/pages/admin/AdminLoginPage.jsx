import React, { useState, useEffect } from 'react';
import { Navigate, useNavigate, useLocation } from 'react-router-dom';
import { ShieldCheck, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { consumeAuthNotice } from '../../services/auth.storage';
import FormField from '../../components/FormField';
import Button from '../../components/Button';
import Alert from '../../components/Alert';
import { PageSpinner } from '../../components/Spinner';

export default function AdminLoginPage() {
  const { login, logout, isAuthenticated, isLoading, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname;
  const targetPath = from && from.startsWith('/admin') && from !== '/admin/login' ? from : '/admin';

  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const notice = consumeAuthNotice();
    if (notice) setApiError(notice);
  }, []);

  if (isLoading) {
    return <PageSpinner message="Checking administrator session..." />;
  }

  if (isAuthenticated && user?.role === 'ADMIN') {
    return <Navigate to={targetPath} replace />;
  }

  if (isAuthenticated && user?.role && user.role !== 'ADMIN') {
    return <Navigate to="/unauthorized" replace />;
  }

  const validate = () => {
    const errs = {};
    const trimmedEmail = (form.email || '').trim();
    if (!trimmedEmail) errs.email = 'Administrator email is required';
    else if (!/\S+@\S+\.\S+/.test(trimmedEmail)) errs.email = 'Invalid email address';
    if (!form.password) errs.password = 'Password is required';
    return errs;
  };

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    if (errors[e.target.name]) setErrors((prev) => ({ ...prev, [e.target.name]: '' }));
    setApiError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    setSubmitting(true);
    setApiError('');
    try {
      const signedInUser = await login(form.email.trim(), form.password);
      if (signedInUser?.role !== 'ADMIN') {
        await logout();
        setApiError('Access denied: Only Administrator accounts can sign in to this portal.');
        return;
      }
      navigate(targetPath, { replace: true });
    } catch (err) {
      setApiError(err.message || 'Authentication failed. Check your administrator credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-800 text-white flex items-center justify-center shadow-md">
            <ShieldCheck size={26} />
          </div>
          <h1 className="text-xl font-bold text-slate-900">SasyaVahini Governance Console</h1>
          <p className="text-xs text-slate-500">
            Restricted Administration Portal — Authorized Personnel Only
          </p>
        </div>

        {apiError && <Alert variant="error">{apiError}</Alert>}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <FormField
            id="admin-login-email"
            label="Administrator Email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={form.email}
            onChange={handleChange}
            error={errors.email}
            placeholder="admin@sasyavahini.in"
          />

          <FormField
            id="admin-login-password"
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={form.password}
            onChange={handleChange}
            error={errors.password}
            placeholder="••••••••"
          />

          <Button
            type="submit"
            variant="primary"
            fullWidth
            loading={submitting}
            disabled={submitting}
            id="admin-login-submit"
          >
            Sign In to Admin Console
          </Button>
        </form>

        <div className="pt-4 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
          <Lock size={12} />
          <span>Isolated Administration Session • PostgreSQL Audit Enabled</span>
        </div>
      </div>
    </div>
  );
}
