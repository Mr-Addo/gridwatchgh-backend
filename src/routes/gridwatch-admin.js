const express = require('express');

const { gridwatchPool, gridwatchQuery } = require('../config/gridwatch-db');
const { createGridwatchAuthMiddleware } = require('../middleware/gridwatch-auth-middleware');
const createGridwatchAdminController = require('../controllers/gridwatch-admin-controller');
const { createGridwatchAdminService } = require('../services/gridwatch-admin-service');

function createForbiddenError() {
  const error = new Error('The authenticated user is not permitted to perform this action.');
  error.status = 403;
  error.publicCode = 'FORBIDDEN';
  error.publicMessage = error.message;
  return error;
}

function createGridwatchAdminRouter({
  query = gridwatchQuery,
  pool = gridwatchPool,
  adminService,
  adminAuthMiddleware,
} = {}) {
  const router = express.Router();
  const service = adminService || createGridwatchAdminService({ query, pool });
  const authentication = adminAuthMiddleware || createGridwatchAuthMiddleware({ query });
  const authenticateGridwatchUser = authentication.authenticateGridwatchUser || authentication;
  const requireAdmin = authentication.requireGridwatchRole
    ? authentication.requireGridwatchRole('admin')
    : (req, res, next) => {
      if (req.gridwatchUser && req.gridwatchUser.role === 'admin') return next();
      return next(createForbiddenError());
    };
  const controller = createGridwatchAdminController({ adminService: service });
  const protect = [authenticateGridwatchUser, requireAdmin];

  router.get('/admin/outages', ...protect, controller.getOutages);
  router.patch('/admin/outages/:id/verify', ...protect, controller.verifyOutage);
  router.delete('/admin/outages/:id', ...protect, controller.removeOutage);
  router.get('/admin/tips', ...protect, controller.getTips);
  router.post('/admin/tips', ...protect, controller.createTip);
  router.patch('/admin/tips/:id', ...protect, controller.updateTip);
  router.get('/admin/metrics', ...protect, controller.getMetrics);

  return router;
}

module.exports = createGridwatchAdminRouter;
module.exports.createGridwatchAdminRouter = createGridwatchAdminRouter;
