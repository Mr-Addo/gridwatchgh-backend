const express = require('express');

const { gridwatchQuery } = require('../config/gridwatch-db');
const { createGridwatchAuthMiddleware } = require('../middleware/gridwatch-auth-middleware');
const createGridwatchProfileController = require('../controllers/gridwatch-profile-controller');
const { createGridwatchProfileService } = require('../services/gridwatch-profile-service');

function createGridwatchProfileRouter({
  query = gridwatchQuery,
  profileService,
  authMiddleware,
} = {}) {
  const router = express.Router();
  const service = profileService || createGridwatchProfileService({ query });
  const authentication = authMiddleware || createGridwatchAuthMiddleware({ query });
  const authenticateGridwatchUser = authentication.authenticateGridwatchUser || authentication;
  const controller = createGridwatchProfileController({ profileService: service });

  router.get('/profiles/me', authenticateGridwatchUser, controller.getMyProfile);
  router.patch('/profiles/me', authenticateGridwatchUser, controller.updateMyProfile);

  return router;
}

module.exports = createGridwatchProfileRouter;
module.exports.createGridwatchProfileRouter = createGridwatchProfileRouter;
