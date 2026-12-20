const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const { gridwatchConfig } = require('./config/gridwatch-env');
const {
  gridwatchErrorHandler,
  gridwatchNotFoundHandler,
} = require('./middleware/gridwatch-errors');
const createGridwatchHealthRouter = require('./routes/gridwatch-health');

function createGridwatchApp({ databaseCheck } = {}) {
  const app = express();

  app.disable('x-powered-by');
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

  app.use(gridwatchNotFoundHandler);
  app.use(gridwatchErrorHandler);

  return app;
}

const app = createGridwatchApp();

module.exports = app;
module.exports.createGridwatchApp = createGridwatchApp;
