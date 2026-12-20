const { validateOutageStatus } = require('./gridwatch-outage-validator');

const MAX_INTEGER_ID = 2_147_483_647;
const MAX_PAGE = Math.floor(Number.MAX_SAFE_INTEGER / 100);
const MAX_CATEGORY_LENGTH = 50;
const MAX_SEARCH_LENGTH = 200;
const MAX_TITLE_LENGTH = 200;
const MAX_CONTENT_LENGTH = 10_000;

const ADMIN_OUTAGE_QUERY_FIELDS = new Set([
  'city',
  'neighborhood',
  'status',
  'verificationStatus',
  'includeRemoved',
  'page',
  'limit',
]);
const ADMIN_TIP_QUERY_FIELDS = new Set(['category', 'search', 'published', 'page', 'limit']);
const ADMIN_TIP_FIELDS = new Set(['title', 'content', 'category', 'isPublished']);
const VERIFICATION_STATUSES = new Set(['PENDING', 'VERIFIED']);

function createValidationError(message, status = 422) {
  const error = new Error(message);
  error.status = status;
  error.publicCode = 'VALIDATION_ERROR';
  error.publicMessage = message;
  return error;
}

function assertPlainObject(value, message) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw createValidationError(message);
  }
}

function validateQueryObject(query, allowedFields) {
  assertPlainObject(query, 'The query parameters are invalid.');

  const unknownField = Object.keys(query).find((field) => !allowedFields.has(field));
  if (unknownField) {
    throw createValidationError(`Unsupported query parameter: ${unknownField}.`, 400);
  }

  for (const [field, value] of Object.entries(query)) {
    if (Array.isArray(value) || typeof value !== 'string') {
      throw createValidationError(`${field} must be supplied once as a string.`, 400);
    }
  }
}

function parseBoundedPositiveInteger(value, fieldName, maximum, status = 400) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw createValidationError(`${fieldName} must be a positive integer.`, status);
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw createValidationError(`${fieldName} must be a positive integer within the supported range.`, status);
  }

  return parsed;
}

function normalizeArea(value, fieldName) {
  if (typeof value !== 'string') {
    throw createValidationError(`${fieldName} must be a string.`, 400);
  }

  const normalized = value.trim();
  if (normalized.length < 1 || normalized.length > 120) {
    throw createValidationError(`${fieldName} must be between 1 and 120 characters.`, 400);
  }

  return normalized;
}

function normalizeCategory(value) {
  if (typeof value !== 'string') {
    throw createValidationError('category must be a string.');
  }

  const normalized = value.trim();
  if (normalized.length < 1 || normalized.length > MAX_CATEGORY_LENGTH) {
    throw createValidationError(`category must be between 1 and ${MAX_CATEGORY_LENGTH} characters.`);
  }

  return normalized.toUpperCase();
}

function normalizeText(value, fieldName, maximum) {
  if (typeof value !== 'string') {
    throw createValidationError(`${fieldName} must be a string.`);
  }

  const normalized = value.trim();
  if (normalized.length < 1 || normalized.length > maximum) {
    throw createValidationError(`${fieldName} must be between 1 and ${maximum} characters.`);
  }

  return normalized;
}

function parseBoolean(value, fieldName) {
  if (value !== 'true' && value !== 'false') {
    throw createValidationError(`${fieldName} must be true or false.`, 400);
  }

  return value === 'true';
}

function validatePagination(query) {
  return {
    page: query.page === undefined ? 1 : parseBoundedPositiveInteger(query.page, 'page', MAX_PAGE, 400),
    limit: query.limit === undefined ? 20 : parseBoundedPositiveInteger(query.limit, 'limit', 100, 400),
  };
}

function validateAdminOutageListQuery(query) {
  validateQueryObject(query, ADMIN_OUTAGE_QUERY_FIELDS);

  return {
    city: query.city === undefined ? null : normalizeArea(query.city, 'city'),
    neighborhood: query.neighborhood === undefined
      ? null
      : normalizeArea(query.neighborhood, 'neighborhood'),
    status: query.status === undefined ? null : validateOutageStatus(query.status),
    verificationStatus: query.verificationStatus === undefined ? null : (() => {
      if (!VERIFICATION_STATUSES.has(query.verificationStatus)) {
        throw createValidationError('verificationStatus must be PENDING or VERIFIED.', 400);
      }
      return query.verificationStatus;
    })(),
    includeRemoved: query.includeRemoved === undefined
      ? false
      : parseBoolean(query.includeRemoved, 'includeRemoved'),
    ...validatePagination(query),
  };
}

function validateAdminTipListQuery(query) {
  validateQueryObject(query, ADMIN_TIP_QUERY_FIELDS);

  return {
    category: query.category === undefined ? null : normalizeCategory(query.category),
    search: query.search === undefined
      ? null
      : normalizeText(query.search, 'search', MAX_SEARCH_LENGTH),
    published: query.published === undefined ? null : parseBoolean(query.published, 'published'),
    ...validatePagination(query),
  };
}

function validateAdminTipId(value) {
  return parseBoundedPositiveInteger(value, 'id', MAX_INTEGER_ID, 400);
}

const validateAdminOutageId = validateAdminTipId;

function validateAdminTipInput(body, { partial = false } = {}) {
  assertPlainObject(body, 'The request body must be a JSON object.');
  const fields = Object.keys(body);
  const unknownField = fields.find((field) => !ADMIN_TIP_FIELDS.has(field));

  if (unknownField) {
    throw createValidationError(`The request contains an unknown or immutable field: ${unknownField}.`);
  }

  if (partial && fields.length === 0) {
    throw createValidationError('At least one advisory field must be supplied.');
  }

  if (!partial) {
    for (const field of ['title', 'content', 'category']) {
      if (body[field] === undefined) {
        throw createValidationError('title, content, and category are required.');
      }
    }
  }

  const result = {};
  for (const field of fields) {
    if (field === 'title') result.title = normalizeText(body.title, 'title', MAX_TITLE_LENGTH);
    if (field === 'content') result.content = normalizeText(body.content, 'content', MAX_CONTENT_LENGTH);
    if (field === 'category') result.category = normalizeCategory(body.category);
    if (field === 'isPublished') {
      if (typeof body.isPublished !== 'boolean') {
        throw createValidationError('isPublished must be a boolean.');
      }
      result.isPublished = body.isPublished;
    }
  }

  if (!partial && result.isPublished === undefined) {
    result.isPublished = false;
  }

  return result;
}

function validateEmptyAdminActionBody(body) {
  if (body !== undefined && body !== null &&
      (typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length > 0)) {
    throw createValidationError('This endpoint does not accept a request body.');
  }
}

module.exports = {
  ADMIN_OUTAGE_QUERY_FIELDS,
  ADMIN_TIP_FIELDS,
  ADMIN_TIP_QUERY_FIELDS,
  MAX_CONTENT_LENGTH,
  MAX_TITLE_LENGTH,
  normalizeCategory,
  validateAdminOutageId,
  validateAdminOutageListQuery,
  validateAdminTipId,
  validateAdminTipInput,
  validateAdminTipListQuery,
  validateEmptyAdminActionBody,
};
