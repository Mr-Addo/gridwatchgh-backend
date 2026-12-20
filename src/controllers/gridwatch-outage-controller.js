const {
  validateOutageId,
  validateOutageListQuery,
  validateOutageReportInput,
  validateSummaryQuery,
} = require('../validators/gridwatch-outage-validator');

function createGridwatchOutageController({ outageService }) {
  if (!outageService) {
    throw new TypeError('An outage service is required.');
  }

  async function createReport(req, res, next) {
    try {
      const input = validateOutageReportInput(req.body);
      const report = await outageService.createReport({
        ...input,
        userId: req.gridwatchUser.id,
      });
      return res.status(201).json({ data: report });
    } catch (error) {
      return next(error);
    }
  }

  async function getReports(req, res, next) {
    try {
      const filters = validateOutageListQuery(req.query);
      const result = await outageService.getReports(filters);
      return res.status(200).json({ data: result });
    } catch (error) {
      return next(error);
    }
  }

  async function confirmReport(req, res, next) {
    try {
      const reportId = validateOutageId(req.params.id);
      const result = await outageService.confirmReport(reportId, req.gridwatchUser);
      return res.status(201).json({ data: result });
    } catch (error) {
      return next(error);
    }
  }

  async function getSummary(req, res, next) {
    try {
      const { limit } = validateSummaryQuery(req.query);
      const result = await outageService.getSummary(req.gridwatchUser, limit);
      return res.status(200).json({ data: result });
    } catch (error) {
      return next(error);
    }
  }

  return {
    confirmReport,
    createReport,
    getReports,
    getSummary,
  };
}

module.exports = createGridwatchOutageController;
module.exports.createGridwatchOutageController = createGridwatchOutageController;
