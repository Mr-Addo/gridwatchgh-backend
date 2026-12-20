const MAX_TIP_ID = 2_147_483_647;
const MAX_PAGE = Math.floor(Number.MAX_SAFE_INTEGER / 100);
const MAX_CATEGORY_LENGTH = 50;
const MAX_SEARCH_LENGTH = 200;

const TIP_QUERY_FIELDS = new Set(['category', 'search', 'page', 'limit']);
const BOOKMARK_QUERY_FIELDS = new Set(['page', 'limit']);

function createValidationError(message) {
  const error = new Error(message);
  error.status = 400;
  error.publicCode = 'VALIDATION_ERROR';
  error.publicMessage = message;
  return error;
}

function assertQueryObject(query) {
  if (!query || typeof query !== 'object' || Array.isArray(query)) {
    throw createValidationError('The query parameters are invalid.');
  }
}

function validateQueryFields(query, allowedFields) {
  assertQueryObject(query);

  const unknownField = Object.keys(query).find((field) => !allowedFields.has(field));
  if (unknownField) {
    throw createValidationError(`Unsupported query parameter: ${unknownField}.`);
  }

  for (const [field, value] of Object.entries(query)) {
    if (Array.isArray(value) || typeof value !== 'string') {
      throw createValidationError(`${field} must be supplied once as a string.`);
    }
  }
}

function parseBoundedPositiveInteger(value, fieldName, maximum) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw createValidationError(`${fieldName} must be a positive integer.`);
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw createValidationError(`${fieldName} must be a positive integer within the supported range.`);
  }

  return parsed;
}

function normalizeCategory(value) {
  if (typeof value !== 'string') {
    throw createValidationError('category must be a string.');
  }

  const category = value.trim();
  if (category.length < 1 || category.length > MAX_CATEGORY_LENGTH) {
    throw createValidationError(`category must be between 1 and ${MAX_CATEGORY_LENGTH} characters.`);
  }

  return category.toUpperCase();
}

function normalizeSearch(value) {
  if (typeof value !== 'string') {
    throw createValidationError('search must be a string.');
  }

  const search = value.trim();
  if (search.length < 1 || search.length > MAX_SEARCH_LENGTH) {
    throw createValidationError(`search must be between 1 and ${MAX_SEARCH_LENGTH} characters.`);
  }

  return search;
}

function parsePagination(query) {
  return {
    page: query.page === undefined ? 1 : parseBoundedPositiveInteger(query.page, 'page', MAX_PAGE),
    limit: query.limit === undefined ? 20 : parseBoundedPositiveInteger(query.limit, 'limit', 100),
  };
}

function validateTipListQuery(query) {
  validateQueryFields(query, TIP_QUERY_FIELDS);

  return {
    category: query.category === undefined ? null : normalizeCategory(query.category),
    search: query.search === undefined ? null : normalizeSearch(query.search),
    ...parsePagination(query),
  };
}

function validateBookmarkListQuery(query) {
  validateQueryFields(query, BOOKMARK_QUERY_FIELDS);
  return parsePagination(query);
}

function validateTipId(value) {
  return parseBoundedPositiveInteger(value, 'id', MAX_TIP_ID);
}

function validateEmptyTipActionBody(body) {
  if (body === undefined || body === null) {
    return;
  }

  if (typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length > 0) {
    throw createValidationError('This endpoint does not accept a request body.');
  }
}

module.exports = {
  MAX_CATEGORY_LENGTH,
  MAX_PAGE,
  MAX_SEARCH_LENGTH,
  MAX_TIP_ID,
  normalizeCategory,
  normalizeSearch,
  validateEmptyTipActionBody,
  validateBookmarkListQuery,
  validateTipId,
  validateTipListQuery,
};
