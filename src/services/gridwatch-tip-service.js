const { createGridwatchTipRepository } = require('../repositories/gridwatch-tip-repository');

function createTipError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.publicCode = code;
  error.publicMessage = message;
  return error;
}

function createNotFoundError(message = 'The requested safety tip was not found.') {
  return createTipError(404, 'NOT_FOUND', message);
}

function serializeTip(row) {
  return {
    id: Number(row.id),
    title: row.title,
    content: row.content,
    category: row.category,
    isOfficial: row.is_official === true,
    publishedAt: new Date(row.published_at).toISOString(),
  };
}

function serializeBookmarkedTip(row) {
  return {
    ...serializeTip(row),
    bookmarkedAt: new Date(row.bookmarked_at).toISOString(),
  };
}

function paginate(result, filters, serializer) {
  const totalItems = Number(result.totalItems || 0);
  return {
    items: result.rows.map(serializer),
    pagination: {
      page: filters.page,
      limit: filters.limit,
      totalItems,
      totalPages: totalItems === 0 ? 0 : Math.ceil(totalItems / filters.limit),
    },
  };
}

function createGridwatchTipService({ query, pool }) {
  const tipRepository = createGridwatchTipRepository({ query, pool });

  async function getTips(filters) {
    const result = await tipRepository.listPublishedTips(filters);
    return paginate(result, filters, serializeTip);
  }

  async function getBookmarks(userId, filters) {
    const result = await tipRepository.listBookmarkedTips({ userId, ...filters });
    return paginate(result, filters, serializeBookmarkedTip);
  }

  async function createBookmark(userId, tipId) {
    try {
      const result = await tipRepository.createBookmark({ userId, tipId });

      if (!result) {
        throw createNotFoundError();
      }

      if (result.conflict) {
        throw createTipError(409, 'CONFLICT', 'This tip has already been bookmarked by the user.');
      }

      return {
        tipId: Number(result.bookmark.tip_id),
        bookmarked: true,
        isOfficial: result.tip.is_official === true,
        bookmarkedAt: new Date(result.bookmark.created_at).toISOString(),
      };
    } catch (error) {
      if (error && error.code === '23505') {
        throw createTipError(409, 'CONFLICT', 'This tip has already been bookmarked by the user.');
      }

      throw error;
    }
  }

  async function removeBookmark(userId, tipId) {
    const result = await tipRepository.removeBookmark({ userId, tipId });

    if (!result.rowCount) {
      throw createNotFoundError('The bookmark was not found.');
    }
  }

  return {
    createBookmark,
    getBookmarks,
    getTips,
    removeBookmark,
  };
}

module.exports = {
  createGridwatchTipService,
  createNotFoundError,
  serializeBookmarkedTip,
  serializeTip,
};
