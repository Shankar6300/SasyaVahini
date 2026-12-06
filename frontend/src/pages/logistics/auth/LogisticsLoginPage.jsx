import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../context/AuthContext';
import LanguageSelector from '../../../components/LanguageSelector';
import AuthLayout from '../../../components/buyer/AuthLayout';
import '../../../styles/buyer-auth.css';

export default function LogisticsLoginPage() {
  const { login, previewLogin } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/logistics';

  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [loading, setLoading] = useState(false);

  const validate = () => {
    const errs = {};
    if (!form.email.trim()) errs.email = t('auth.emailRequired', 'Email is required');
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      errs.email = t('auth.invalidEmail', 'Invalid email address');
    }
    if (!form.password) errs.password = t('auth.passwordRequired', 'Password is required');
    return errs;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((current) => ({ ...current, [name]: value }));
    if (errors[name]) setErrors((current) => ({ ...current, [name]: '' }));
    setApiError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validate();
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    setLoading(true);
    setApiError('');
    try {
      const user = await login(form.email.trim(), form.password);
      if (user.role !== 'LOGISTICS' && user.role !== 'ADMIN') {
        setApiError('Access restricted: This portal is for Logistics Providers and Fleet Dispatchers.');
        return;
      }
      navigate(from, { replace: true });
    } catch (err) {
      setApiError(err.message || 'Login failed. Please verify your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handlePreviewLogin = (partnerType) => {
    previewLogin(partnerType);
    navigate('/logistics', { replace: true });
  };

  return (
    <AuthLayout
      brandVariant="logistics"
      title="Welcome back"
      subtitle="Sign in to dispatch routes, track vehicles, and deliver produce safely."
    >
      <div className="buyer-form-card logistics-login-card">
        <div className="flex justify-end mb-4">
          <LanguageSelector />
        </div>

        {apiError && (
          <div className="buyer-alert buyer-alert-error" role="alert">
            <AlertCircle size={18} className="buyer-alert-icon" />
            <span>{apiError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="buyer-form-group">
            <label htmlFor="logistics-email" className="buyer-form-label">
              Fleet operator / driver email <span className="required">*</span>
            </label>
            <div className="buyer-input-icon-wrapper">
              <Mail size={18} className="buyer-input-icon" />
              <input
                id="logistics-email"
                name="email"
                type="email"
                className={`buyer-form-input buyer-input-with-icon${errors.email ? ' error' : ''}`}
                autoComplete="email"
                required
                value={form.email}
                onChange={handleChange}
                placeholder="dispatch@fleet.sasyavahini.in"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'logistics-email-error' : undefined}
              />
            </div>
            {errors.email && (
              <p id="logistics-email-error" className="buyer-form-error-text" role="alert">
                <AlertCircle size={13} /> {errors.email}
              </p>
            )}
          </div>

          <div className="buyer-form-group">
            <label htmlFor="logistics-password" className="buyer-form-label">
              Password <span className="required">*</span>
            </label>
            <div className="buyer-password-wrapper">
              <Lock size={18} className="buyer-input-icon" />
              <input
                id="logistics-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                className={`buyer-form-input buyer-input-with-icon${errors.password ? ' error' : ''}`}
                autoComplete="current-password"
                required
                value={form.password}
                onChange={handleChange}
                placeholder="Enter your password"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'logistics-password-error' : undefined}
              />
              <button
                type="button"
                className="buyer-password-toggle"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {errors.password && (
              <p id="logistics-password-error" className="buyer-form-error-text" role="alert">
                <AlertCircle size={13} /> {errors.password}
              </p>
            )}
          </div>

          <button
            type="submit"
            className="buyer-btn buyer-btn-primary buyer-btn-full"
            disabled={loading}
          >
            {loading ? (
              <>
                <span className="buyer-btn-spinner" />
                Signing in…
              </>
            ) : (
              'Access Operations Center'
            )}
          </button>
        </form>

        {import.meta.env.DEV && (
          <div className="logistics-demo-panel">
            <p className="logistics-demo-title">Development preview</p>
            <div className="logistics-demo-actions">
              <button
                type="button"
                className="buyer-btn buyer-btn-secondary"
                onClick={() => handlePreviewLogin('VEHICLE_OWNER')}
              >
                Owner-driver demo
              </button>
              <button
                type="button"
                className="buyer-btn buyer-btn-secondary"
                onClick={() => handlePreviewLogin('FLEET_OPERATOR')}
              >
                Fleet operator demo
              </button>
            </div>
          </div>
        )}

        <div className="buyer-auth-links">
          <p>
            New transport partner?{' '}
            <Link to="/logistics/register">Create your account</Link>
          </p>
        </div>

        <div className="logistics-portal-links">
          <Link to="/login">Farmer Portal</Link>
          <Link to="/buyer/login">Buyer Portal</Link>
        </div>
      </div>
    </AuthLayout>
  );
}
