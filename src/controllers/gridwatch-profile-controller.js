const { validateProfilePatchInput } = require('../validators/gridwatch-profile-validator');

function createGridwatchProfileController({ profileService }) {
  if (!profileService) {
    throw new TypeError('A profile service is required.');
  }

  async function getMyProfile(req, res, next) {
    try {
      const profile = await profileService.getMyProfile(req.gridwatchUser.id);
      return res.status(200).json({ data: profile });
    } catch (error) {
      return next(error);
    }
  }

  async function updateMyProfile(req, res, next) {
    try {
      const updates = validateProfilePatchInput(req.body);
      const profile = await profileService.updateMyProfile(req.gridwatchUser.id, updates);
      return res.status(200).json({ data: profile });
    } catch (error) {
      return next(error);
    }
  }

  return {
    getMyProfile,
    updateMyProfile,
  };
}

module.exports = createGridwatchProfileController;
module.exports.createGridwatchProfileController = createGridwatchProfileController;
