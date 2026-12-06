/**
 * SasyaVahini — Auth Token Storage
 *
 * Access, refresh, and user session state are scoped to sessionStorage so each
 * browser tab stays isolated and logging into one portal in Tab A never
 * overwrites the active role/session in Tab B.
 */

const ACCESS_KEY  = 'sv_access_token';
const REFRESH_KEY = 'sv_refresh_token';
const USER_KEY    = 'sv_user';
const PREVIEW_KEY = 'sv_logistics_preview';
const PERSONA_KEY = 'sv_logistics_persona';
const NOTICE_KEY  = 'sv_auth_notice';

export const getAccessToken  = () => sessionStorage.getItem(ACCESS_KEY);
export const getRefreshToken = () => sessionStorage.getItem(REFRESH_KEY);
export const getStoredUser   = () => {
  try { return JSON.parse(sessionStorage.getItem(USER_KEY)); }
  catch { return null; }
};

export const setTokens = (accessToken, refreshToken) => {
  sessionStorage.setItem(ACCESS_KEY, accessToken);
  if (refreshToken) sessionStorage.setItem(REFRESH_KEY, refreshToken);
};

export const setStoredUser = (user) => {
  sessionStorage.setItem(USER_KEY, JSON.stringify(user));
};

export const setPreviewSession = (persona = 'VEHICLE_OWNER') => {
  sessionStorage.setItem(PREVIEW_KEY, 'true');
  sessionStorage.setItem(PERSONA_KEY, persona);
};

export const getPreviewPersona = () => {
  return sessionStorage.getItem(PERSONA_KEY) || 'VEHICLE_OWNER';
};

export const setPreviewPersona = (persona) => {
  sessionStorage.setItem(PERSONA_KEY, persona);
};

export const isPreviewSession = () => sessionStorage.getItem(PREVIEW_KEY) === 'true';

export const setAuthNotice = (message) => {
  if (message) sessionStorage.setItem(NOTICE_KEY, message);
};

export const consumeAuthNotice = () => {
  const msg = sessionStorage.getItem(NOTICE_KEY);
  if (msg) sessionStorage.removeItem(NOTICE_KEY);
  return msg || '';
};

export const clearSession = () => {
  sessionStorage.removeItem(ACCESS_KEY);
  sessionStorage.removeItem(REFRESH_KEY);
  sessionStorage.removeItem(USER_KEY);
  sessionStorage.removeItem(PREVIEW_KEY);
  sessionStorage.removeItem(PERSONA_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(USER_KEY);
};
