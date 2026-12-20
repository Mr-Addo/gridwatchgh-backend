const express = require('express');
const { rateLimit } = require('express-rate-limit');

const { gridwatchQuery } = require('../config/gridwatch-db');
const createGridwatchAuthController = require('../controllers/gridwatch-auth-controller');
const { createGridwatchAuthService } = require('../services/gridwatch-auth-service');

const AUTH_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const AUTH_RATE_LIMIT = 10;

function createAuthRateLimiter() {
  return rateLimit({
    windowMs: AUTH_RATE_LIMIT_WINDOW_MS,
    limit: AUTH_RATE_LIMIT,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler(req, res) {
      return res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many authentication requests. Please try again later.',
        },
      });
    },
  });
}

function createGridwatchAuthRouter({
  query = gridwatchQuery,
  authService,
  registrationLimiter = createAuthRateLimiter(),
  loginLimiter = createAuthRateLimiter(),
} = {}) {
  const router = express.Router();
  const service = authService || createGridwatchAuthService({ query });
  const controller = createGridwatchAuthController({ authService: service });

  router.post('/auth/register', registrationLimiter, controller.register);
  router.post('/auth/login', loginLimiter, controller.login);

  return router;
}

module.exports = createGridwatchAuthRouter;
module.exports.AUTH_RATE_LIMIT = AUTH_RATE_LIMIT;
module.exports.AUTH_RATE_LIMIT_WINDOW_MS = AUTH_RATE_LIMIT_WINDOW_MS;
module.exports.createAuthRateLimiter = createAuthRateLimiter;
module.exports.createGridwatchAuthRouter = createGridwatchAuthRouter;
