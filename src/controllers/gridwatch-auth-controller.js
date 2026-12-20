const {
  validateLoginInput,
  validateRegistrationInput,
} = require('../validators/gridwatch-auth-validator');

function createGridwatchAuthController({ authService }) {
  if (!authService) {
    throw new TypeError('An authentication service is required.');
  }

  async function register(req, res, next) {
    try {
      const input = validateRegistrationInput(req.body);
      const result = await authService.register(input);
      return res.status(201).json({ data: result });
    } catch (error) {
      return next(error);
    }
  }

  async function login(req, res, next) {
    try {
      const input = validateLoginInput(req.body);
      const result = await authService.login(input);
      return res.status(200).json({ data: result });
    } catch (error) {
      return next(error);
    }
  }

  return { login, register };
}

module.exports = createGridwatchAuthController;
module.exports.createGridwatchAuthController = createGridwatchAuthController;
