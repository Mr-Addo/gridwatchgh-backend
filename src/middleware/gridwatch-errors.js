function sendError(res, status, code, message) {
  return res.status(status).json({
    error: {
      code,
      message,
    },
  });
}

function gridwatchNotFoundHandler(req, res) {
  return sendError(res, 404, 'NOT_FOUND', 'The requested route was not found.');
}

function gridwatchErrorHandler(error, req, res, next) { // eslint-disable-line no-unused-vars
  if (res.headersSent) {
    return next(error);
  }

  if (error.type === 'entity.parse.failed') {
    return sendError(res, 400, 'MALFORMED_JSON', 'The request body contains malformed JSON.');
  }

  if (error.type === 'entity.too.large') {
    return sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'The request body is too large.');
  }

  if (error.code === 'CORS_ORIGIN_NOT_ALLOWED') {
    return sendError(res, 403, error.code, error.message);
  }

  if (error.status && error.publicCode && error.publicMessage) {
    return sendError(res, error.status, error.publicCode, error.publicMessage);
  }

  return sendError(res, 500, 'INTERNAL_ERROR', 'An unexpected internal error occurred.');
}

module.exports = {
  gridwatchErrorHandler,
  gridwatchNotFoundHandler,
  sendError,
};
