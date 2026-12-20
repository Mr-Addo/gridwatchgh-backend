const express = require('express');

const { gridwatchPool, gridwatchQuery } = require('../config/gridwatch-db');
const { createGridwatchAuthMiddleware } = require('../middleware/gridwatch-auth-middleware');
const createGridwatchOutageController = require('../controllers/gridwatch-outage-controller');
const { createGridwatchOutageService } = require('../services/gridwatch-outage-service');

function createGridwatchOutageRouter({
  query = gridwatchQuery,
  pool = gridwatchPool,
  outageService,
  authMiddleware,
} = {}) {
  const router = express.Router();
  const service = outageService || createGridwatchOutageService({ query, pool });
  const authentication = authMiddleware || createGridwatchAuthMiddleware({ query });
  const authenticateGridwatchUser = authentication.authenticateGridwatchUser || authentication;
  const controller = createGridwatchOutageController({ outageService: service });

  router.get('/outages/summary', authenticateGridwatchUser, controller.getSummary);
  router.post('/outages', authenticateGridwatchUser, controller.createReport);
  router.get('/outages', controller.getReports);
  router.post('/outages/:id/confirm', authenticateGridwatchUser, controller.confirmReport);

  return router;
}

module.exports = createGridwatchOutageRouter;
module.exports.createGridwatchOutageRouter = createGridwatchOutageRouter;
