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
  isPreviewSession,
} from '../services/auth.storage';

// ─── State & Actions ──────────────────────────────────────────────────────
const initialState = {
  user: null,
  isAuthenticated: false,
  isLoading: true, // true while restoring session on app start
  error: null,
};

const DEV_PREVIEW_USER = {
  id: 'dev-logistics-preview',
  name: 'Logistics Preview User',
  email: 'logistics-preview@local.test',
  role: 'LOGISTICS',
};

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

  const previewLogin = useCallback(() => {
    if (!import.meta.env.DEV) {
      throw new Error('Logistics preview is only available in development.');
    }
    setPreviewSession();
    setStoredUser(DEV_PREVIEW_USER);
    dispatch({ type: AUTH_ACTIONS.LOGIN_SUCCESS, payload: DEV_PREVIEW_USER });
    return DEV_PREVIEW_USER;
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

  return (
    <AuthContext.Provider
      value={{
        ...state,
        login,
        previewLogin,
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
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
