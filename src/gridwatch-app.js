const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const { gridwatchConfig } = require('./config/gridwatch-env');
const {
  gridwatchErrorHandler,
  gridwatchNotFoundHandler,
} = require('./middleware/gridwatch-errors');
const gridwatchHealthRouter = require('./routes/gridwatch-health');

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

app.use('/api', gridwatchHealthRouter);

app.use(gridwatchNotFoundHandler);
app.use(gridwatchErrorHandler);

module.exports = app;
