const {
  validateEmptyTipActionBody,
  validateBookmarkListQuery,
  validateTipId,
  validateTipListQuery,
} = require('../validators/gridwatch-tip-validator');

function createGridwatchTipController({ tipService }) {
  if (!tipService) {
    throw new TypeError('A tip service is required.');
  }

  async function getTips(req, res, next) {
    try {
      const filters = validateTipListQuery(req.query);
      const result = await tipService.getTips(filters);
      return res.status(200).json({ data: result });
    } catch (error) {
      return next(error);
    }
  }

  async function getBookmarks(req, res, next) {
    try {
      const filters = validateBookmarkListQuery(req.query);
      const result = await tipService.getBookmarks(req.gridwatchUser.id, filters);
      return res.status(200).json({ data: result });
    } catch (error) {
      return next(error);
    }
  }

  async function createBookmark(req, res, next) {
    try {
      validateEmptyTipActionBody(req.body);
      const tipId = validateTipId(req.params.id);
      const result = await tipService.createBookmark(req.gridwatchUser.id, tipId);
      return res.status(201).json({ data: result });
    } catch (error) {
      return next(error);
    }
  }

  async function removeBookmark(req, res, next) {
    try {
      validateEmptyTipActionBody(req.body);
      const tipId = validateTipId(req.params.id);
      await tipService.removeBookmark(req.gridwatchUser.id, tipId);
      return res.status(204).send();
    } catch (error) {
      return next(error);
    }
  }

  return {
    createBookmark,
    getBookmarks,
    getTips,
    removeBookmark,
  };
}

module.exports = createGridwatchTipController;
module.exports.createGridwatchTipController = createGridwatchTipController;
