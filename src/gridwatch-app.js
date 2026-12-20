const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const { gridwatchConfig } = require('./config/gridwatch-env');
const { gridwatchPool, gridwatchQuery } = require('./config/gridwatch-db');
const {
  gridwatchErrorHandler,
  gridwatchNotFoundHandler,
} = require('./middleware/gridwatch-errors');
const createGridwatchHealthRouter = require('./routes/gridwatch-health');
const createGridwatchAuthRouter = require('./routes/gridwatch-auth');
const createGridwatchProfileRouter = require('./routes/gridwatch-profiles');
const createGridwatchOutageRouter = require('./routes/gridwatch-outages');
const createGridwatchTipRouter = require('./routes/gridwatch-tips');
const createGridwatchAdminRouter = require('./routes/gridwatch-admin');

function createGridwatchApp({
  databaseCheck,
  databaseQuery = gridwatchQuery,
  databasePool = gridwatchPool,
  authService,
  registrationLimiter,
  loginLimiter,
  profileService,
  profileAuthMiddleware,
  outageService,
  outageAuthMiddleware,
  tipService,
  tipAuthMiddleware,
  adminService,
  adminAuthMiddleware,
  trustProxyHops = gridwatchConfig.trustProxyHops,
} = {}) {
  const app = express();

  if (!Number.isSafeInteger(trustProxyHops) || trustProxyHops < 0) {
    throw new TypeError('trustProxyHops must be a non-negative integer.');
  }

  app.disable('x-powered-by');
  app.set('trust proxy', trustProxyHops);
  app.use(helmet());
  app.use(cors({
    origin(origin, callback) {
      if (!origin || gridwatchConfig.corsOrigins.includes(origin)) {
        return callback(null, true);
      }

      const error = new Error('The request origin is not allowed.');
      error.code = 'CORS_ORIGIN_NOT_ALLOWED';
      return callback(error);
    },
  }));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api', createGridwatchHealthRouter({ databaseCheck }));
  app.use('/api', createGridwatchAuthRouter({
    query: databaseQuery,
    authService,
    registrationLimiter,
    loginLimiter,
  }));
  app.use('/api', createGridwatchProfileRouter({
    query: databaseQuery,
    profileService,
    authMiddleware: profileAuthMiddleware,
  }));
  app.use('/api', createGridwatchOutageRouter({
    query: databaseQuery,
    pool: databasePool,
    outageService,
    authMiddleware: outageAuthMiddleware || profileAuthMiddleware,
  }));
  app.use('/api', createGridwatchTipRouter({
    query: databaseQuery,
    pool: databasePool,
    tipService,
    authMiddleware: tipAuthMiddleware || profileAuthMiddleware,
  }));
  app.use('/api', createGridwatchAdminRouter({
    query: databaseQuery,
    pool: databasePool,
    adminService,
    adminAuthMiddleware,
  }));

  app.use(gridwatchNotFoundHandler);
  app.use(gridwatchErrorHandler);

  return app;
}

const app = createGridwatchApp();

module.exports = app;
module.exports.createGridwatchApp = createGridwatchApp;
