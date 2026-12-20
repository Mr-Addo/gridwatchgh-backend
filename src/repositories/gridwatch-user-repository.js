const SAFE_USER_COLUMNS = `
  id,
  full_name,
  email,
  role,
  city,
  neighborhood,
  preferred_backup_power_setup
`;
const SAFE_PROFILE_COLUMNS = `
  id,
  full_name,
  email,
  role,
  city,
  neighborhood,
  preferred_backup_power_setup,
  created_at,
  updated_at
`;
const PROFILE_UPDATE_COLUMNS = Object.freeze({
  fullName: 'full_name',
  city: 'city',
  neighborhood: 'neighborhood',
  preferredBackupPowerSetup: 'preferred_backup_power_setup',
});

function createGridwatchUserRepository({ query }) {
  if (typeof query !== 'function') {
    throw new TypeError('A database query function is required.');
  }

  async function createUser(user) {
    return query(
      `INSERT INTO users (
        full_name,
        email,
        password_hash,
        role,
        city,
        neighborhood,
        preferred_backup_power_setup
      )
      VALUES ($1, $2, $3, 'user', $4, $5, $6)
      RETURNING ${SAFE_USER_COLUMNS}`,
      [
        user.fullName,
        user.email,
        user.passwordHash,
        user.city,
        user.neighborhood,
        user.preferredBackupPowerSetup,
      ],
    );
  }

  async function findUserByEmail(email) {
    return query(
      `SELECT id, full_name, email, password_hash, role, city, neighborhood,
        preferred_backup_power_setup
       FROM users
       WHERE email = $1`,
      [email],
    );
  }

  async function findSafeUserById(id) {
    return query(
      `SELECT ${SAFE_USER_COLUMNS}
       FROM users
       WHERE id = $1`,
      [id],
    );
  }

  async function findProfileById(id) {
    return query(
      `SELECT ${SAFE_PROFILE_COLUMNS}
       FROM users
       WHERE id = $1`,
      [id],
    );
  }

  async function updateProfileById(id, updates) {
    const updateEntries = Object.entries(updates);

    if (updateEntries.length === 0 || updateEntries.some(([field]) => !PROFILE_UPDATE_COLUMNS[field])) {
      throw new TypeError('Profile updates must use the permitted profile fields.');
    }

    const assignments = updateEntries
      .map(([field], index) => `${PROFILE_UPDATE_COLUMNS[field]} = $${index + 1}`)
      .join(', ');
    const values = updateEntries.map(([, value]) => value);

    return query(
      `UPDATE users
       SET ${assignments}
       WHERE id = $${updateEntries.length + 1}
       RETURNING ${SAFE_PROFILE_COLUMNS}`,
      [...values, id],
    );
  }

  return {
    createUser,
    findProfileById,
    findSafeUserById,
    findUserByEmail,
    updateProfileById,
  };
}

module.exports = {
  PROFILE_UPDATE_COLUMNS,
  SAFE_PROFILE_COLUMNS,
  SAFE_USER_COLUMNS,
  createGridwatchUserRepository,
};
