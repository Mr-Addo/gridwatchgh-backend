const { createGridwatchUserRepository } = require('../repositories/gridwatch-user-repository');

function createNotFoundError() {
  const error = new Error('The requested profile was not found.');
  error.status = 404;
  error.publicCode = 'NOT_FOUND';
  error.publicMessage = 'The requested profile was not found.';
  return error;
}

function serializeProfile(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    city: row.city,
    neighborhood: row.neighborhood,
    preferredBackupPowerSetup: row.preferred_backup_power_setup,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function createGridwatchProfileService({ query }) {
  const userRepository = createGridwatchUserRepository({ query });

  async function getMyProfile(userId) {
    const result = await userRepository.findProfileById(userId);

    if (!result.rows[0]) {
      throw createNotFoundError();
    }

    return serializeProfile(result.rows[0]);
  }

  async function updateMyProfile(userId, updates) {
    const result = await userRepository.updateProfileById(userId, updates);

    if (!result.rows[0]) {
      throw createNotFoundError();
    }

    return serializeProfile(result.rows[0]);
  }

  return {
    getMyProfile,
    updateMyProfile,
  };
}

module.exports = {
  createGridwatchProfileService,
  serializeProfile,
};
