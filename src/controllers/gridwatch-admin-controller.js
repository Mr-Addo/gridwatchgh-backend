const {
  validateAdminOutageId,
  validateAdminOutageListQuery,
  validateAdminTipId,
  validateAdminTipInput,
  validateAdminTipListQuery,
  validateEmptyAdminActionBody,
} = require('../validators/gridwatch-admin-validator');

function createGridwatchAdminController({ adminService }) {
  if (!adminService) throw new TypeError('An admin service is required.');

  async function getOutages(req, res, next) {
    try {
      const filters = validateAdminOutageListQuery(req.query);
      return res.status(200).json({ data: await adminService.getAdminOutages(filters) });
    } catch (error) {
      return next(error);
    }
  }

  async function verifyOutage(req, res, next) {
    try {
      validateEmptyAdminActionBody(req.body);
      const reportId = validateAdminOutageId(req.params.id);
      return res.status(200).json({
        data: await adminService.verifyOutage(reportId, req.gridwatchUser.id),
      });
    } catch (error) {
      return next(error);
    }
  }

  async function removeOutage(req, res, next) {
    try {
      validateEmptyAdminActionBody(req.body);
      const reportId = validateAdminOutageId(req.params.id);
      await adminService.removeOutage(reportId, req.gridwatchUser.id);
      return res.status(204).send();
    } catch (error) {
      return next(error);
    }
  }

  async function getTips(req, res, next) {
    try {
      const filters = validateAdminTipListQuery(req.query);
      return res.status(200).json({ data: await adminService.getAdminTips(filters) });
    } catch (error) {
      return next(error);
    }
  }

  async function createTip(req, res, next) {
    try {
      const input = validateAdminTipInput(req.body);
      return res.status(201).json({
        data: await adminService.createOfficialTip(req.gridwatchUser.id, input),
      });
    } catch (error) {
      return next(error);
    }
  }

  async function updateTip(req, res, next) {
    try {
      const tipId = validateAdminTipId(req.params.id);
      const updates = validateAdminTipInput(req.body, { partial: true });
      return res.status(200).json({
        data: await adminService.updateOfficialTip(tipId, updates, req.gridwatchUser.id),
      });
    } catch (error) {
      return next(error);
    }
  }

  async function getMetrics(req, res, next) {
    try {
      if (Object.keys(req.query).length > 0) {
        const error = new Error('This endpoint does not accept query parameters.');
        error.status = 400;
        error.publicCode = 'VALIDATION_ERROR';
        error.publicMessage = error.message;
        throw error;
      }
      return res.status(200).json({ data: await adminService.getMetrics() });
    } catch (error) {
      return next(error);
    }
  }

  return {
    createTip,
    getMetrics,
    getOutages,
    getTips,
    removeOutage,
    updateTip,
    verifyOutage,
  };
}

module.exports = createGridwatchAdminController;
module.exports.createGridwatchAdminController = createGridwatchAdminController;
