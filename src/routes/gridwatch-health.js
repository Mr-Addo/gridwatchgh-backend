const express = require('express');
const { checkGridwatchDatabase } = require('../config/gridwatch-db');

function createGridwatchHealthRouter({ databaseCheck = checkGridwatchDatabase } = {}) {
  const router = express.Router();

  router.get('/health', async (req, res) => {
    try {
      await databaseCheck();

      return res.status(200).json({
        data: {
          status: 'ok',
          service: 'gridwatchgh-backend',
          database: 'connected',
        },
      });
    } catch {
      return res.status(503).json({
        error: {
          code: 'DATABASE_UNAVAILABLE',
          message: 'The database is unavailable.',
        },
      });
    }
  });

  return router;
}

module.exports = createGridwatchHealthRouter;
module.exports.createGridwatchHealthRouter = createGridwatchHealthRouter;
