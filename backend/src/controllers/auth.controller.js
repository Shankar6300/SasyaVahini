/**
 * SasyaVahini — Auth Controller
 *
 * HTTP layer for authentication. Calls auth.service.js.
 * Owner: Member 1
 */

const authService = require('../services/auth.service');
const { sendSuccess } = require('../utils/apiResponse');

const register = async (req, res, next) => {
  try {
    const result = await authService.register(req.body, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    if (result && result.accessToken && result.user) {
      return sendSuccess(res, result, 201);
    }
    return sendSuccess(res, { user: result }, 201);
  } catch (err) {
    next(err);
  }
};

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const result = await authService.login(email, password, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
};

const refresh = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    const tokens = await authService.refreshAccessToken(refreshToken);
    return sendSuccess(res, tokens);
  } catch (err) {
    next(err);
  }
};

const logout = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    await authService.logout(req.user.id, refreshToken);
    return sendSuccess(res, { message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
};

const requestOtp = async (req, res, next) => {
  try {
    const { phone, email, identifier, purpose } = req.body;
    const target = identifier || phone || email;
    const result = await authService.requestOtp(target, purpose);
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
};

const verifyOtp = async (req, res, next) => {
  try {
    const { phone, email, identifier, code, purpose } = req.body;
    const target = identifier || phone || email;
    const result = await authService.verifyOtp(target, code, purpose);
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
};

const googleLogin = async (req, res, next) => {
  try {
    const { idToken, role } = req.body;
    const result = await authService.googleLogin(idToken, role, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
};

const requestEmailOtp = async (req, res, next) => {
  try {
    const result = await authService.requestEmailOtp(req.body.email);
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
};

const verifyEmailOtp = async (req, res, next) => {
  try {
    const result = await authService.verifyEmailOtp(req.body.email, req.body.code);
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
};

const loginWithOtp = async (req, res, next) => {
  try {
    const { identifier, email, phone, code } = req.body;
    const result = await authService.loginWithOtp(identifier || email || phone, code, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
};

const me = async (req, res, next) => {
  try {
    const { id, email, role, status } = req.user;
    return sendSuccess(res, { id, email, role, status });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  register,
  login,
  refresh,
  logout,
  requestOtp,
  verifyOtp,
  requestEmailOtp,
  verifyEmailOtp,
  googleLogin,
  loginWithOtp,
  me,
};
