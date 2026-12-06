/**
 * SasyaVahini — Auth Context & Provider
 *
 * Provides authentication state and actions to the entire React tree.
 *
 * Usage:
 *   const { user, login, logout, isAuthenticated } = useAuth();
 */

import React, { createContext, useContext, useReducer, useEffect, useCallback } from 'react';
import api from '../services/api';
import {
  getStoredUser,
  getAccessToken,
  setTokens,
  setStoredUser,
  clearSession,
  getRefreshToken,
  setPreviewSession,
  getPreviewPersona,
  setPreviewPersona,
  isPreviewSession,
} from '../services/auth.storage';

// ─── State & Actions ──────────────────────────────────────────────────────
const initialState = {
  user: null,
  isAuthenticated: false,
  isLoading: true, // true while restoring session on app start
  error: null,
};

const PERSONA_USERS = {
  VEHICLE_OWNER: {
    id: 'dev-logistics-owner',
    name: 'Ramesh Patil',
    email: 'owner_7434@logistics.in',
    role: 'LOGISTICS',
    partnerType: 'VEHICLE_OWNER',
  },
  INDIVIDUAL_DRIVER: {
    id: 'dev-logistics-driver',
    name: 'Santosh Gaikwad',
    email: 'driver_5029@logistics.in',
    role: 'LOGISTICS',
    partnerType: 'INDIVIDUAL_DRIVER',
  },
  FLEET_OPERATOR: {
    id: 'dev-logistics-org',
    name: 'Sahyadri Agro Logistics Pvt Ltd',
    email: 'dispatch@sahyadrifleet.in',
    role: 'LOGISTICS',
    partnerType: 'FLEET_OPERATOR',
  },
};

const DEV_PREVIEW_USER = PERSONA_USERS.VEHICLE_OWNER;

const DEV_ADMIN_USER = {
  id: 'dev-admin-preview',
  name: 'Admin',
  email: 'admin@demo.sasyavahini.in',
  role: 'ADMIN',
};

const AUTH_ACTIONS = {
  RESTORE_START:  'RESTORE_START',
  RESTORE_DONE:   'RESTORE_DONE',
  LOGIN_SUCCESS:  'LOGIN_SUCCESS',
  LOGOUT:         'LOGOUT',
  SET_ERROR:      'SET_ERROR',
  CLEAR_ERROR:    'CLEAR_ERROR',
};

function authReducer(state, action) {
  switch (action.type) {
    case AUTH_ACTIONS.RESTORE_START:
      return { ...state, isLoading: true };
    case AUTH_ACTIONS.RESTORE_DONE:
      return { ...state, isLoading: false, user: action.payload, isAuthenticated: !!action.payload };
    case AUTH_ACTIONS.LOGIN_SUCCESS:
      return { ...state, user: action.payload, isAuthenticated: true, error: null, isLoading: false };
    case AUTH_ACTIONS.LOGOUT:
      return { ...initialState, isLoading: false };
    case AUTH_ACTIONS.SET_ERROR:
      return { ...state, error: action.payload, isLoading: false };
    case AUTH_ACTIONS.CLEAR_ERROR:
      return { ...state, error: null };
    default:
      return state;
  }
}

// ─── Context ──────────────────────────────────────────────────────────────
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [state, dispatch] = useReducer(authReducer, initialState);

  // Restore session from stored tokens on app load
  useEffect(() => {
    const restoreSession = async () => {
      dispatch({ type: AUTH_ACTIONS.RESTORE_START });
      try {
        const storedUser = getStoredUser();
        const accessToken = getAccessToken();
        const refreshToken = getRefreshToken();

        if (storedUser && (accessToken || refreshToken)) {
          // Validate stored credentials with /auth/me (short timeout so UI never hangs)
          const { data } = await api.get('/auth/me', { timeout: 5000 });
          const me = data.data;
          const mergedUser =
            storedUser.id === me.id
              ? { ...storedUser, ...me }
              : { ...me, ...(me.role === 'ADMIN' ? { name: 'Admin' } : {}) };
          setStoredUser(mergedUser);
          dispatch({ type: AUTH_ACTIONS.RESTORE_DONE, payload: mergedUser });
        } else if (import.meta.env.DEV && storedUser && storedUser.id !== 'dev-admin-preview' && isPreviewSession()) {
          dispatch({ type: AUTH_ACTIONS.RESTORE_DONE, payload: storedUser });
        } else {
          clearSession();
          dispatch({ type: AUTH_ACTIONS.RESTORE_DONE, payload: null });
        }
      } catch {
        clearSession();
        dispatch({ type: AUTH_ACTIONS.RESTORE_DONE, payload: null });
      }
    };
    restoreSession();
  }, []);

  // Re-verify live DB account status when switching back to tab or every 15s (catches admin suspensions immediately)
  useEffect(() => {
    const onInvalidated = (evt) => {
      const msg = evt?.detail?.message || null;
      dispatch({ type: AUTH_ACTIONS.LOGOUT });
      if (msg) dispatch({ type: AUTH_ACTIONS.SET_ERROR, payload: msg });
    };
    window.addEventListener('sv:auth-invalidated', onInvalidated);

    if (!state.isAuthenticated || isPreviewSession()) {
      return () => window.removeEventListener('sv:auth-invalidated', onInvalidated);
    }

    const verifyLiveStatus = async () => {
      if (!getAccessToken()) return;
      try {
        const { data } = await api.get('/auth/me', { timeout: 5000 });
        const me = data.data;
        const stored = getStoredUser();
        if (stored && me && (stored.status !== me.status || stored.role !== me.role)) {
          const updated = { ...stored, ...me };
          setStoredUser(updated);
          dispatch({ type: AUTH_ACTIONS.LOGIN_SUCCESS, payload: updated });
        }
      } catch {
        // 401 suspension is handled cleanly by the api.js interceptor
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') verifyLiveStatus();
    };
    window.addEventListener('focus', verifyLiveStatus);
    document.addEventListener('visibilitychange', onVisibility);
    const interval = setInterval(verifyLiveStatus, 15000);

    return () => {
      window.removeEventListener('sv:auth-invalidated', onInvalidated);
      window.removeEventListener('focus', verifyLiveStatus);
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(interval);
    };
  }, [state.isAuthenticated]);

  const login = useCallback(async (email, password) => {
    dispatch({ type: AUTH_ACTIONS.CLEAR_ERROR });
    try {
      const { data } = await api.post('/auth/login', { email, password });
      const { user, accessToken, refreshToken } = data.data;
      clearSession();
      setTokens(accessToken, refreshToken);
      setStoredUser(user);
      dispatch({ type: AUTH_ACTIONS.LOGIN_SUCCESS, payload: user });
      return user;
    } catch (err) {
      dispatch({ type: AUTH_ACTIONS.SET_ERROR, payload: err.message });
      throw err;
    }
  }, []);

  const requestOtp = useCallback(async (phone, purpose = 'LOGIN') => {
    const { data } = await api.post('/auth/otp/request', { phone, purpose });
    return data.data;
  }, []);

  const requestEmailOtp = useCallback(async (email) => {
    const { data } = await api.post('/auth/email-otp/request', { email });
    return data.data;
  }, []);

  const verifyEmailOtp = useCallback(async (email, code) => {
    const { data } = await api.post('/auth/email-otp/verify', { email, code });
    return data.data;
  }, []);

  const loginWithOtp = useCallback(async (phone, code) => {
    dispatch({ type: AUTH_ACTIONS.CLEAR_ERROR });
    try {
      const { data } = await api.post('/auth/otp/login', { phone, code });
      const { user, accessToken, refreshToken } = data.data;
      setTokens(accessToken, refreshToken);
      setStoredUser(user);
      dispatch({ type: AUTH_ACTIONS.LOGIN_SUCCESS, payload: user });
      return user;
    } catch (err) {
      dispatch({ type: AUTH_ACTIONS.SET_ERROR, payload: err.message });
      throw err;
    }
  }, []);

  const previewLogin = useCallback((input = 'transporter@sasyavahini.in', customName = null) => {
    if (!import.meta.env.DEV) {
      throw new Error('Logistics preview is only available in development.');
    }
    let personaUser;
    if (typeof input === 'string' && input.includes('@')) {
      const emailPrefix = input.split('@')[0].replace(/[._-]/g, ' ');
      const cleanName = customName || (emailPrefix.charAt(0).toUpperCase() + emailPrefix.slice(1));
      personaUser = {
        id: `usr_preview_${input.replace(/[^a-zA-Z0-9]/g, '_')}`,
        name: cleanName,
        email: input,
        role: 'LOGISTICS',
        partnerType: 'VEHICLE_OWNER',
      };
      setPreviewSession('VEHICLE_OWNER');
    } else {
      const persona = input || 'VEHICLE_OWNER';
      personaUser = PERSONA_USERS[persona] || PERSONA_USERS.VEHICLE_OWNER;
      setPreviewSession(persona);
    }
    setTokens('preview_access_token_dev', 'preview_refresh_token_dev');
    setStoredUser(personaUser);
    dispatch({ type: AUTH_ACTIONS.LOGIN_SUCCESS, payload: personaUser });
    return personaUser;
  }, []);

  const switchPreviewPersona = useCallback((persona) => {
    const personaUser = PERSONA_USERS[persona] || PERSONA_USERS.VEHICLE_OWNER;
    setPreviewPersona(persona);
    dispatch({ type: AUTH_ACTIONS.LOGIN_SUCCESS, payload: personaUser });
    return personaUser;
  }, []);

  const adminPreviewLogin = useCallback(() => {
    if (!import.meta.env.DEV) {
      throw new Error('Admin preview login is disabled in production builds.');
    }
    setPreviewSession();
    setStoredUser(DEV_ADMIN_USER);
    dispatch({ type: AUTH_ACTIONS.LOGIN_SUCCESS, payload: DEV_ADMIN_USER });
    return DEV_ADMIN_USER;
  }, []);

  const register = useCallback(async (formData) => {
    dispatch({ type: AUTH_ACTIONS.CLEAR_ERROR });
    try {
      const { data } = await api.post('/auth/register', formData);
      if (data.data?.accessToken && data.data?.user) {
        const { user, accessToken, refreshToken } = data.data;
        setTokens(accessToken, refreshToken);
        setStoredUser(user);
        dispatch({ type: AUTH_ACTIONS.LOGIN_SUCCESS, payload: user });
      }
      return data.data.user;
    } catch (err) {
      dispatch({ type: AUTH_ACTIONS.SET_ERROR, payload: err.message });
      throw err;
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      const refreshToken = getRefreshToken();
      await api.post('/auth/logout', { refreshToken });
    } catch {
      // Ignore logout API errors — clear locally regardless
    } finally {
      clearSession();
      dispatch({ type: AUTH_ACTIONS.LOGOUT });
    }
  }, []);

  const clearError = useCallback(() => {
    dispatch({ type: AUTH_ACTIONS.CLEAR_ERROR });
  }, []);

  const googleLogin = useCallback(async (idToken, role) => {
    dispatch({ type: AUTH_ACTIONS.CLEAR_ERROR });
    try {
      const { data } = await api.post('/auth/google', { idToken, role });
      if (data.data?.accessToken && data.data?.user) {
        const { user, accessToken, refreshToken } = data.data;
        setTokens(accessToken, refreshToken);
        setStoredUser(user);
        dispatch({ type: AUTH_ACTIONS.LOGIN_SUCCESS, payload: user });
        return { user, success: true };
      }
      return data.data;
    } catch (err) {
      dispatch({ type: AUTH_ACTIONS.SET_ERROR, payload: err.message });
      throw err;
    }
  }, []);

  const loginWithOtpSession = useCallback(({ user, accessToken, refreshToken }) => {
    if (accessToken && user) {
      setTokens(accessToken, refreshToken);
      setStoredUser(user);
      dispatch({ type: AUTH_ACTIONS.LOGIN_SUCCESS, payload: user });
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        ...state,
        login,
        googleLogin,
        loginWithOtpSession,
        requestOtp,
        requestEmailOtp,
        verifyEmailOtp,
        loginWithOtp,
        previewLogin,
        switchPreviewPersona,
        adminPreviewLogin,
        register,
        logout,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    return {
      user: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,
      login: async () => {},
      logout: () => {},
    };
  }
  return ctx;
}
