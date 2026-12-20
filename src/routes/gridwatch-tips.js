const express = require('express');

const { gridwatchPool, gridwatchQuery } = require('../config/gridwatch-db');
const { createGridwatchAuthMiddleware } = require('../middleware/gridwatch-auth-middleware');
const createGridwatchTipController = require('../controllers/gridwatch-tip-controller');
const { createGridwatchTipService } = require('../services/gridwatch-tip-service');

function createGridwatchTipRouter({
  query = gridwatchQuery,
  pool = gridwatchPool,
  tipService,
  authMiddleware,
} = {}) {
  const router = express.Router();
  const service = tipService || createGridwatchTipService({ query, pool });
  const authentication = authMiddleware || createGridwatchAuthMiddleware({ query });
  const authenticateGridwatchUser = authentication.authenticateGridwatchUser || authentication;
  const controller = createGridwatchTipController({ tipService: service });

  router.get('/tips/bookmarks', authenticateGridwatchUser, controller.getBookmarks);
  router.get('/tips', controller.getTips);
  router.post('/tips/:id/bookmark', authenticateGridwatchUser, controller.createBookmark);
  router.delete('/tips/:id/bookmark', authenticateGridwatchUser, controller.removeBookmark);

  return router;
}

module.exports = createGridwatchTipRouter;
module.exports.createGridwatchTipRouter = createGridwatchTipRouter;
