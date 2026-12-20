const jwt = require('jsonwebtoken');

const { gridwatchConfig } = require('../config/gridwatch-env');
const { createGridwatchUserRepository } = require('../repositories/gridwatch-user-repository');

const BCRYPT_SALT_ROUNDS = 12;
// This is a fixed, valid bcrypt-format hash with the same cost factor used for
// user passwords. It is only used to equalize unknown-email login work.
const DUMMY_BCRYPT_HASH = '$2b$12$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

function createPublicUser(row, { includeProfile = false } = {}) {
  const user = {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
  };

  if (includeProfile) {
    user.city = row.city;
    user.neighborhood = row.neighborhood;
    user.preferredBackupPowerSetup = row.preferred_backup_power_setup;
  }

  return user;
}

function createAuthError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.publicCode = code;
  error.publicMessage = message;
  return error;
}

function createGridwatchAuthService({
  query,
  bcryptModule,
  jwtModule = jwt,
  jwtSecret = gridwatchConfig.jwtSecret,
  jwtExpiresIn = gridwatchConfig.jwtExpiresIn,
} = {}) {
  const userRepository = createGridwatchUserRepository({ query });
  let passwordHasher = bcryptModule;

  function getPasswordHasher() {
    if (!passwordHasher) {
      passwordHasher = require('bcrypt');
    }

    return passwordHasher;
  }

  function createToken(user) {
    return jwtModule.sign(
      { userId: user.id, role: user.role },
      jwtSecret,
      {
        algorithm: 'HS256',
        expiresIn: jwtExpiresIn,
      },
    );
  }

  async function register(input) {
    const passwordHash = await getPasswordHasher().hash(input.password, BCRYPT_SALT_ROUNDS);

    let result;
    try {
      result = await userRepository.createUser({ ...input, passwordHash });
    } catch (error) {
      if (error && error.code === '23505') {
        throw createAuthError(409, 'CONFLICT', 'An account with that email already exists.');
      }

      throw error;
    }

    const user = result.rows[0];
    return {
      token: createToken(user),
      user: createPublicUser(user, { includeProfile: true }),
    };
  }

  async function login(input) {
    const result = await userRepository.findUserByEmail(input.email);
    const user = result.rows[0];
    const passwordMatches = await getPasswordHasher().compare(
      input.password,
      user ? user.password_hash : DUMMY_BCRYPT_HASH,
    );

    if (!user || !passwordMatches) {
      throw createAuthError(401, 'UNAUTHORIZED', 'The email or password is incorrect.');
    }

    return {
      token: createToken(user),
      user: createPublicUser(user),
    };
  }

  async function loadAuthenticatedUser(userId) {
    const result = await userRepository.findSafeUserById(userId);
    return result.rows[0] || null;
  }

  return {
    loadAuthenticatedUser,
    login,
    register,
  };
}

module.exports = {
  BCRYPT_SALT_ROUNDS,
  DUMMY_BCRYPT_HASH,
  createGridwatchAuthService,
  createPublicUser,
};
