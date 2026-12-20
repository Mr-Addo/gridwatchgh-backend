const TIP_COLUMNS = `
  t.id,
  t.title,
  t.content,
  t.category,
  t.is_official,
  t.published_at`;

function createGridwatchTipRepository({ query, pool }) {
  if (typeof query !== 'function') {
    throw new TypeError('A database query function is required.');
  }

  if (!pool || typeof pool.connect !== 'function') {
    throw new TypeError('A database pool with connect() is required.');
  }

  function buildPublishedTipFilters(filters, startIndex = 1) {
    const clauses = ['t.is_published = TRUE'];
    const values = [];
    let index = startIndex;

    if (filters.category) {
      clauses.push(`t.category = $${index}`);
      values.push(filters.category);
      index += 1;
    }

    if (filters.search) {
      const escapedSearch = filters.search
        .replaceAll('\\', '\\\\')
        .replaceAll('%', '\\%')
        .replaceAll('_', '\\_');
      clauses.push(`(t.title ILIKE $${index} ESCAPE '\\' OR t.content ILIKE $${index} ESCAPE '\\')`);
      values.push(`%${escapedSearch}%`);
      index += 1;
    }

    return { clauses, values, nextIndex: index };
  }

  async function listPublishedTips(filters) {
    const tipFilters = buildPublishedTipFilters(filters);
    const whereClause = tipFilters.clauses.join(' AND ');
    const client = await pool.connect();
    let transactionStarted = false;

    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
      transactionStarted = true;

      const countResult = await client.query(
        `SELECT COUNT(*)::integer AS total_items
         FROM safety_tips t
         WHERE ${whereClause}`,
        tipFilters.values,
      );
      const listResult = await client.query(
        `SELECT ${TIP_COLUMNS}
         FROM safety_tips t
         WHERE ${whereClause}
         ORDER BY t.published_at DESC, t.id DESC
         LIMIT $${tipFilters.nextIndex} OFFSET $${tipFilters.nextIndex + 1}`,
        [...tipFilters.values, filters.limit, (filters.page - 1) * filters.limit],
      );

      await client.query('COMMIT');
      return {
        rows: listResult.rows,
        totalItems: Number(countResult.rows[0]?.total_items || 0),
      };
    } catch (error) {
      if (transactionStarted) {
        await client.query('ROLLBACK').catch(() => {});
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async function listBookmarkedTips({ userId, page, limit }) {
    const client = await pool.connect();
    let transactionStarted = false;

    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
      transactionStarted = true;

      const countResult = await client.query(
        `SELECT COUNT(*)::integer AS total_items
         FROM tip_bookmarks b
         INNER JOIN safety_tips t ON t.id = b.tip_id
         WHERE b.user_id = $1 AND t.is_published = TRUE`,
        [userId],
      );
      const listResult = await client.query(
        `SELECT ${TIP_COLUMNS}, b.created_at AS bookmarked_at
         FROM tip_bookmarks b
         INNER JOIN safety_tips t ON t.id = b.tip_id
         WHERE b.user_id = $1 AND t.is_published = TRUE
         ORDER BY b.created_at DESC, b.tip_id DESC
         LIMIT $2 OFFSET $3`,
        [userId, limit, (page - 1) * limit],
      );

      await client.query('COMMIT');
      return {
        rows: listResult.rows,
        totalItems: Number(countResult.rows[0]?.total_items || 0),
      };
    } catch (error) {
      if (transactionStarted) {
        await client.query('ROLLBACK').catch(() => {});
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async function createBookmark({ userId, tipId }) {
    const client = await pool.connect();
    let transactionStarted = false;

    try {
      await client.query('BEGIN');
      transactionStarted = true;

      const tipResult = await client.query(
        `SELECT id, is_official
         FROM safety_tips
         WHERE id = $1 AND is_published = TRUE
         FOR UPDATE`,
        [tipId],
      );

      if (!tipResult.rows[0]) {
        await client.query('ROLLBACK');
        transactionStarted = false;
        return null;
      }

      const bookmarkResult = await client.query(
        `INSERT INTO tip_bookmarks (user_id, tip_id)
         VALUES ($1, $2)
         ON CONFLICT (user_id, tip_id) DO NOTHING
         RETURNING tip_id, created_at`,
        [userId, tipId],
      );

      if (!bookmarkResult.rows[0]) {
        await client.query('ROLLBACK');
        transactionStarted = false;
        return { conflict: true };
      }

      await client.query('COMMIT');
      return {
        tip: tipResult.rows[0],
        bookmark: bookmarkResult.rows[0],
      };
    } catch (error) {
      if (transactionStarted) {
        await client.query('ROLLBACK').catch(() => {});
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async function removeBookmark({ userId, tipId }) {
    return query(
      `DELETE FROM tip_bookmarks
       WHERE user_id = $1 AND tip_id = $2
       RETURNING tip_id`,
      [userId, tipId],
    );
  }

  return {
    createBookmark,
    listBookmarkedTips,
    listPublishedTips,
    removeBookmark,
  };
}

module.exports = {
  TIP_COLUMNS,
  createGridwatchTipRepository,
};
