const REGISTRATION_FIELDS = new Set([
  'fullName',
  'email',
  'password',
  'city',
  'neighborhood',
  'preferredBackupPowerSetup',
]);
const LOGIN_FIELDS = new Set(['email', 'password']);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_BYTES = 72;

function createValidationError(message) {
  const error = new Error(message);
  error.status = 422;
  error.publicCode = 'VALIDATION_ERROR';
  error.publicMessage = message;
  return error;
}

function assertPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw createValidationError('The request body must be a JSON object.');
  }
}

function rejectUnknownFields(value, allowedFields) {
  const unknownField = Object.keys(value).find((field) => !allowedFields.has(field));

  if (unknownField) {
    throw createValidationError(`The request contains an unknown field: ${unknownField}.`);
  }
}

function normalizeEmail(value) {
  if (typeof value !== 'string') {
    throw createValidationError('Email must be a string.');
  }

  const email = value.trim().toLowerCase();

  if (email.length < 3 || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw createValidationError('Email must be a valid address between 3 and 254 characters.');
  }

  return email;
}

function normalizeRequiredDisplayString(value, fieldName, maxLength) {
  if (typeof value !== 'string') {
    throw createValidationError(`${fieldName} must be a string.`);
  }

  const normalized = value.trim();

  if (normalized.length < 1 || normalized.length > maxLength) {
    throw createValidationError(`${fieldName} must be between 1 and ${maxLength} characters.`);
  }

  return normalized;
}

function normalizeOptionalDisplayString(value, fieldName, maxLength) {
  if (value === undefined) {
    return null;
  }

  return normalizeRequiredDisplayString(value, fieldName, maxLength);
}

function validatePassword(value) {
  if (typeof value !== 'string') {
    throw createValidationError('Password must be a string.');
  }

  if (value.length < PASSWORD_MIN_LENGTH) {
    throw createValidationError(`Password must be at least ${PASSWORD_MIN_LENGTH} characters.`);
  }

  if (Buffer.byteLength(value, 'utf8') > PASSWORD_MAX_BYTES) {
    throw createValidationError('Password must not exceed 72 UTF-8 bytes.');
  }

  return value;
}

function validateRegistrationInput(body) {
  assertPlainObject(body);
  rejectUnknownFields(body, REGISTRATION_FIELDS);

  if (body.fullName === undefined || body.email === undefined || body.password === undefined) {
    throw createValidationError('fullName, email, and password are required.');
  }

  return {
    fullName: normalizeRequiredDisplayString(body.fullName, 'fullName', 120),
    email: normalizeEmail(body.email),
    password: validatePassword(body.password),
    city: normalizeOptionalDisplayString(body.city, 'city', 120),
    neighborhood: normalizeOptionalDisplayString(body.neighborhood, 'neighborhood', 120),
    preferredBackupPowerSetup: normalizeOptionalDisplayString(
      body.preferredBackupPowerSetup,
      'preferredBackupPowerSetup',
      160,
    ),
  };
}

function validateLoginInput(body) {
  assertPlainObject(body);
  rejectUnknownFields(body, LOGIN_FIELDS);

  if (body.email === undefined || body.password === undefined) {
    throw createValidationError('email and password are required.');
  }

  validatePassword(body.password);

  return {
    email: normalizeEmail(body.email),
    password: body.password,
  };
}

module.exports = {
  PASSWORD_MAX_BYTES,
  PASSWORD_MIN_LENGTH,
  validateLoginInput,
  validateRegistrationInput,
};
