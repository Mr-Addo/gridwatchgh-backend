const jwt = require('jsonwebtoken');

const { gridwatchConfig } = require('../config/gridwatch-env');
const { gridwatchQuery } = require('../config/gridwatch-db');
const { createGridwatchAuthService } = require('../services/gridwatch-auth-service');

function unauthorizedError() {
  const error = new Error('Authentication is required.');
  error.status = 401;
  error.publicCode = 'UNAUTHORIZED';
  error.publicMessage = 'Authentication is required.';
  return error;
}

function forbiddenError() {
  const error = new Error('The authenticated user is not permitted to perform this action.');
  error.status = 403;
  error.publicCode = 'FORBIDDEN';
  error.publicMessage = 'The authenticated user is not permitted to perform this action.';
  return error;
}

function parseBearerToken(header) {
  if (typeof header !== 'string') {
    return null;
  }

  const match = /^Bearer\s+([^\s]+)$/i.exec(header);
  return match ? match[1] : null;
}

function createGridwatchAuthMiddleware({
  authService,
  query = gridwatchQuery,
  jwtModule = jwt,
  jwtSecret = gridwatchConfig.jwtSecret,
} = {}) {
  const service = authService || createGridwatchAuthService({ query, jwtModule, jwtSecret });

  async function authenticateGridwatchUser(req, res, next) {
    const token = parseBearerToken(req.get('authorization'));

    if (!token) {
      return next(unauthorizedError());
    }

    let payload;
    try {
      payload = jwtModule.verify(token, jwtSecret, { algorithms: ['HS256'] });
    } catch {
      return next(unauthorizedError());
    }

    if (!payload || !Number.isInteger(payload.userId) || payload.userId < 1) {
      return next(unauthorizedError());
    }

    try {
      const user = await service.loadAuthenticatedUser(payload.userId);

      if (!user) {
        return next(unauthorizedError());
      }

      req.gridwatchUser = user;
      req.gridwatchAuth = {
        userId: user.id,
        role: user.role,
      };
      return next();
    } catch (error) {
      return next(error);
    }
  }

  function requireGridwatchRole(...roles) {
    return (req, res, next) => {
      if (!req.gridwatchUser) {
        return next(unauthorizedError());
      }

      if (!roles.includes(req.gridwatchUser.role)) {
        return next(forbiddenError());
      }

      return next();
    };
  }

  return {
    authenticateGridwatchUser,
    requireGridwatchRole,
  };
}

const defaultMiddleware = createGridwatchAuthMiddleware();

module.exports = defaultMiddleware.authenticateGridwatchUser;
module.exports.authenticateGridwatchUser = defaultMiddleware.authenticateGridwatchUser;
module.exports.requireGridwatchRole = defaultMiddleware.requireGridwatchRole;
module.exports.createGridwatchAuthMiddleware = createGridwatchAuthMiddleware;
module.exports.parseBearerToken = parseBearerToken;
