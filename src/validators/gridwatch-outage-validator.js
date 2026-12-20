const OUTAGE_STATUSES = Object.freeze(['POWER_ON', 'OUTAGE', 'LOW_VOLTAGE']);
const OUTAGE_STATUS_SET = new Set(OUTAGE_STATUSES);
const OUTAGE_FIELDS = new Set([
  'city',
  'neighborhood',
  'status',
  'estimatedDurationMinutes',
  'notes',
]);
const OUTAGE_QUERY_FIELDS = new Set([
  'city',
  'neighborhood',
  'status',
  'since',
  'page',
  'limit',
]);
const SUMMARY_QUERY_FIELDS = new Set(['limit']);
const MAX_INTEGER_DURATION = 2_147_483_647;
const MAX_PAGE = Math.floor(Number.MAX_SAFE_INTEGER / 100);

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

function rejectUnknownFields(value, allowedFields, status = 422) {
  const unknownField = Object.keys(value).find((field) => !allowedFields.has(field));

  if (unknownField) {
    throw createValidationError(`The request contains an unknown field: ${unknownField}.`, status);
  }
}

function normalizeArea(value, fieldName) {
  if (typeof value !== 'string') {
    throw createValidationError(`${fieldName} must be a string.`);
  }

  const normalized = value.trim();

  if (normalized.length < 1 || normalized.length > 120) {
    throw createValidationError(`${fieldName} must be between 1 and 120 characters.`);
  }

  return normalized;
}

function normalizeNotes(value) {
  if (typeof value !== 'string') {
    throw createValidationError('notes must be a string.');
  }

  const normalized = value.trim();

  if (normalized.length < 1 || normalized.length > 5000) {
    throw createValidationError('notes must be between 1 and 5000 characters.');
  }

  return normalized;
}

function validateDuration(value) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) ||
      value < 0 || value > MAX_INTEGER_DURATION) {
    throw createValidationError(
      `estimatedDurationMinutes must be a non-negative integer no greater than ${MAX_INTEGER_DURATION}.`,
    );
  }

  return value;
}

function validateOutageReportInput(body) {
  assertPlainObject(body, 'The request body must be a JSON object.');
  rejectUnknownFields(body, OUTAGE_FIELDS);

  if (body.city === undefined || body.neighborhood === undefined || body.status === undefined) {
    throw createValidationError('city, neighborhood, and status are required.');
  }

  if (typeof body.status !== 'string' || !OUTAGE_STATUS_SET.has(body.status)) {
    throw createValidationError('status must be POWER_ON, OUTAGE, or LOW_VOLTAGE.');
  }

  const estimatedDurationMinutes = body.estimatedDurationMinutes === undefined
    ? null
    : validateDuration(body.estimatedDurationMinutes);
  const notes = body.notes === undefined ? null : normalizeNotes(body.notes);

  if (estimatedDurationMinutes === null && notes === null) {
    throw createValidationError('Provide estimatedDurationMinutes or non-empty notes.');
  }

  return {
    city: normalizeArea(body.city, 'city'),
    neighborhood: normalizeArea(body.neighborhood, 'neighborhood'),
    status: body.status,
    estimatedDurationMinutes,
    notes,
  };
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

function parseStrictIsoTimestamp(value) {
  const match = typeof value === 'string'
    ? /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|[+-]\d{2}:?\d{2})$/.exec(value)
    : null;

  if (!match) {
    throw createValidationError('since must be a valid ISO 8601 timestamp.', 400);
  }

  const [, year, month, day, hour, minute, second, zone] = match;
  const monthNumber = Number(month);
  const dayNumber = Number(day);
  const hourNumber = Number(hour);
  const minuteNumber = Number(minute);
  const secondNumber = Number(second);
  const zoneHour = zone === 'Z' ? 0 : Number(zone.slice(1, 3));
  const zoneMinuteNumber = zone === 'Z' ? 0 : Number(zone.slice(-2));
  const daysInMonth = new Date(Date.UTC(Number(year), monthNumber, 0)).getUTCDate();

  if (monthNumber < 1 || monthNumber > 12 || dayNumber < 1 || dayNumber > daysInMonth ||
      hourNumber > 23 || minuteNumber > 59 || secondNumber > 59 ||
      zoneHour > 23 || zoneMinuteNumber > 59) {
    throw createValidationError('since must be a valid ISO 8601 timestamp.', 400);
  }

  const timestamp = new Date(value);

  if (Number.isNaN(timestamp.getTime())) {
    throw createValidationError('since must be a valid ISO 8601 timestamp.', 400);
  }

  return timestamp.toISOString();
}

function validateQueryObject(query, allowedFields) {
  assertPlainObject(query, 'The query parameters are invalid.');
  rejectUnknownFields(query, allowedFields, 400);

  for (const [field, value] of Object.entries(query)) {
    if (Array.isArray(value) || typeof value !== 'string') {
      throw createValidationError(`${field} must be supplied once as a string.`, 400);
    }
  }
}

function validateOutageListQuery(query) {
  validateQueryObject(query, OUTAGE_QUERY_FIELDS);

  return {
    city: query.city === undefined ? null : normalizeArea(query.city, 'city'),
    neighborhood: query.neighborhood === undefined
      ? null
      : normalizeArea(query.neighborhood, 'neighborhood'),
    status: query.status === undefined ? null : validateOutageStatus(query.status),
    since: query.since === undefined ? null : parseStrictIsoTimestamp(query.since),
    page: query.page === undefined ? 1 : parseBoundedPositiveInteger(query.page, 'page', MAX_PAGE),
    limit: query.limit === undefined ? 20 : parseBoundedPositiveInteger(query.limit, 'limit', 100),
  };
}

function validateSummaryQuery(query) {
  validateQueryObject(query, SUMMARY_QUERY_FIELDS);

  return {
    limit: query.limit === undefined ? 20 : parseBoundedPositiveInteger(query.limit, 'limit', 100),
  };
}

function validateOutageStatus(status) {
  if (!OUTAGE_STATUS_SET.has(status)) {
    throw createValidationError('status must be POWER_ON, OUTAGE, or LOW_VOLTAGE.', 400);
  }

  return status;
}

function validateOutageId(value) {
  return parseBoundedPositiveInteger(value, 'id', 2_147_483_647, 400);
}

module.exports = {
  MAX_INTEGER_DURATION,
  OUTAGE_STATUSES,
  validateOutageId,
  validateOutageListQuery,
  validateOutageReportInput,
  validateOutageStatus,
  validateSummaryQuery,
};
