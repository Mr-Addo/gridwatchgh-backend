const PROFILE_FIELDS = new Set([
  'fullName',
  'city',
  'neighborhood',
  'preferredBackupPowerSetup',
]);
const PROFILE_FIELD_LENGTHS = Object.freeze({
  fullName: 120,
  city: 120,
  neighborhood: 120,
  preferredBackupPowerSetup: 160,
});

function createValidationError(message) {
  const error = new Error(message);
  error.status = 422;
  error.publicCode = 'VALIDATION_ERROR';
  error.publicMessage = message;
  return error;
}

function validateProfilePatchInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw createValidationError('The request body must be a JSON object.');
  }

  const fields = Object.keys(body);
  const unknownField = fields.find((field) => !PROFILE_FIELDS.has(field));

  if (unknownField) {
    throw createValidationError(`The request contains an unknown or immutable field: ${unknownField}.`);
  }

  if (fields.length === 0) {
    throw createValidationError('At least one profile field must be supplied.');
  }

  return Object.fromEntries(fields.map((field) => {
    const value = body[field];

    if (typeof value !== 'string') {
      throw createValidationError(`${field} must be a string.`);
    }

    const trimmedValue = value.trim();
    const maxLength = PROFILE_FIELD_LENGTHS[field];

    if (trimmedValue.length < 1 || trimmedValue.length > maxLength) {
      throw createValidationError(`${field} must be between 1 and ${maxLength} characters.`);
    }

    return [field, trimmedValue];
  }));
}

module.exports = {
  PROFILE_FIELDS,
  PROFILE_FIELD_LENGTHS,
  validateProfilePatchInput,
};
