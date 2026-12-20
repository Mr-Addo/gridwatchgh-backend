const ADMIN_OUTAGE_COLUMNS = `
  r.id,
  r.user_id,
  r.city,
  r.neighborhood,
  r.status,
  r.estimated_duration_minutes,
  r.notes,
  r.reported_at,
  r.verified_at,
  r.removed_at,
  u.full_name,
  COUNT(rc.user_id)::integer AS community_confirmation_count`;

const ADMIN_TIP_COLUMNS = `
  t.id,
  t.title,
  t.content,
  t.category,
  t.is_official,
  t.is_published,
  t.created_at,
  t.updated_at`;

function createGridwatchAdminRepository({ query, pool }) {
  if (typeof query !== 'function') {
    throw new TypeError('A database query function is required.');
  }

  if (!pool || typeof pool.connect !== 'function') {
    throw new TypeError('A database pool with connect() is required.');
  }

  function buildOutageFilters(filters, startIndex = 1) {
    const clauses = [];
    const values = [];
    let index = startIndex;

    if (!filters.includeRemoved) clauses.push('r.removed_at IS NULL');
    if (filters.city) {
      clauses.push(`LOWER(BTRIM(r.city)) = LOWER(BTRIM($${index}))`);
      values.push(filters.city);
      index += 1;
    }
    if (filters.neighborhood) {
      clauses.push(`LOWER(BTRIM(r.neighborhood)) = LOWER(BTRIM($${index}))`);
      values.push(filters.neighborhood);
      index += 1;
    }
    if (filters.status) {
      clauses.push(`r.status = $${index}`);
      values.push(filters.status);
      index += 1;
    }
    if (filters.verificationStatus) {
      clauses.push(filters.verificationStatus === 'VERIFIED'
        ? 'r.verified_at IS NOT NULL'
        : 'r.verified_at IS NULL');
    }

    return { clauses, values, nextIndex: index };
  }

  function buildTipFilters(filters, startIndex = 1) {
    const clauses = [];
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
    if (filters.published !== null) {
      clauses.push(`t.is_published = $${index}`);
      values.push(filters.published);
      index += 1;
    }

    return { clauses, values, nextIndex: index };
  }

  async function listAdminOutages(filters) {
    const outageFilters = buildOutageFilters(filters);
    const whereClause = outageFilters.clauses.length > 0 ? outageFilters.clauses.join(' AND ') : 'TRUE';
    const client = await pool.connect();
    let transactionStarted = false;

    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
      transactionStarted = true;

      const countResult = await client.query(
        `SELECT COUNT(*)::integer AS total_items
         FROM outage_reports r
         WHERE ${whereClause}`,
        outageFilters.values,
      );
      const listResult = await client.query(
        `SELECT ${ADMIN_OUTAGE_COLUMNS}
         FROM outage_reports r
         INNER JOIN users u ON u.id = r.user_id
         LEFT JOIN report_confirmations rc ON rc.report_id = r.id
         WHERE ${whereClause}
         GROUP BY r.id, r.user_id, r.city, r.neighborhood, r.status,
          r.estimated_duration_minutes, r.notes, r.reported_at,
          r.verified_at, r.removed_at, u.full_name
         ORDER BY r.reported_at DESC, r.id DESC
         LIMIT $${outageFilters.nextIndex} OFFSET $${outageFilters.nextIndex + 1}`,
        [...outageFilters.values, filters.limit, (filters.page - 1) * filters.limit],
      );

      await client.query('COMMIT');
      return {
        rows: listResult.rows,
        totalItems: Number(countResult.rows[0]?.total_items || 0),
      };
    } catch (error) {
      if (transactionStarted) await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  async function verifyReport({ reportId, adminId }) {
    const client = await pool.connect();
    let transactionStarted = false;

    try {
      await client.query('BEGIN');
      transactionStarted = true;
      const currentResult = await client.query(
        `SELECT id, verified_at, removed_at
         FROM outage_reports
         WHERE id = $1
         FOR UPDATE`,
        [reportId],
      );
      const current = currentResult.rows[0];

      if (!current) {
        await client.query('COMMIT');
        transactionStarted = false;
        return { missing: true };
      }
      if (current.removed_at) {
        await client.query('COMMIT');
        transactionStarted = false;
        return { removed: true };
      }
      if (current.verified_at) {
        await client.query('COMMIT');
        transactionStarted = false;
        return { alreadyVerified: true, verifiedAt: current.verified_at };
      }

      const updateResult = await client.query(
        `UPDATE outage_reports
         SET verified_at = CURRENT_TIMESTAMP, verified_by = $1
         WHERE id = $2 AND removed_at IS NULL AND verified_at IS NULL
         RETURNING id, verified_at`,
        [adminId, reportId],
      );
      await client.query('COMMIT');
      transactionStarted = false;
      return updateResult.rows[0] || { conflict: true };
    } catch (error) {
      if (transactionStarted) await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  async function removeReport({ reportId, adminId }) {
    const client = await pool.connect();
    let transactionStarted = false;

    try {
      await client.query('BEGIN');
      transactionStarted = true;
      const currentResult = await client.query(
        `SELECT id, removed_at
         FROM outage_reports
         WHERE id = $1
         FOR UPDATE`,
        [reportId],
      );
      const current = currentResult.rows[0];

      if (!current) {
        await client.query('COMMIT');
        transactionStarted = false;
        return { missing: true };
      }
      if (current.removed_at) {
        await client.query('COMMIT');
        transactionStarted = false;
        return { alreadyRemoved: true };
      }

      const updateResult = await client.query(
        `UPDATE outage_reports
         SET removed_at = CURRENT_TIMESTAMP, removed_by = $1
         WHERE id = $2 AND removed_at IS NULL
         RETURNING id, removed_at`,
        [adminId, reportId],
      );
      await client.query('COMMIT');
      transactionStarted = false;
      return updateResult.rows[0] || { conflict: true };
    } catch (error) {
      if (transactionStarted) await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  async function listAdminTips(filters) {
    const tipFilters = buildTipFilters(filters);
    const whereClause = tipFilters.clauses.length > 0 ? tipFilters.clauses.join(' AND ') : 'TRUE';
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
        `SELECT ${ADMIN_TIP_COLUMNS}
         FROM safety_tips t
         WHERE ${whereClause}
         ORDER BY t.created_at DESC, t.id DESC
         LIMIT $${tipFilters.nextIndex} OFFSET $${tipFilters.nextIndex + 1}`,
        [...tipFilters.values, filters.limit, (filters.page - 1) * filters.limit],
      );
      await client.query('COMMIT');
      return {
        rows: listResult.rows,
        totalItems: Number(countResult.rows[0]?.total_items || 0),
      };
    } catch (error) {
      if (transactionStarted) await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  async function createOfficialTip({ adminId, title, content, category, isPublished }) {
    const result = await query(
      `INSERT INTO safety_tips (
        title, content, category, is_official, is_published, author_id, published_at
      )
      VALUES ($1, $2, $3, TRUE, $4, $5,
        CASE WHEN $4 THEN CURRENT_TIMESTAMP ELSE NULL END)
      RETURNING id, title, content, category, is_official, is_published,
        created_at, updated_at`,
      [title, content, category, isPublished, adminId],
    );

    return result.rows[0];
  }

  async function updateOfficialTip({ tipId, updates }) {
    const client = await pool.connect();
    let transactionStarted = false;

    try {
      await client.query('BEGIN');
      transactionStarted = true;
      const currentResult = await client.query(
        `SELECT id, is_official, is_published, published_at
         FROM safety_tips
         WHERE id = $1
         FOR UPDATE`,
        [tipId],
      );
      const current = currentResult.rows[0];

      if (!current || current.is_official !== true) {
        await client.query('COMMIT');
        transactionStarted = false;
        return null;
      }

      const assignments = [];
      const values = [];
      const columnMap = { title: 'title', content: 'content', category: 'category' };
      for (const field of ['title', 'content', 'category']) {
        if (updates[field] !== undefined) {
          values.push(updates[field]);
          assignments.push(`${columnMap[field]} = $${values.length}`);
        }
      }

      if (updates.isPublished !== undefined) {
        values.push(updates.isPublished);
        const publishedIndex = values.length;
        assignments.push(`is_published = $${publishedIndex}`);
        assignments.push(
          `published_at = CASE WHEN $${publishedIndex}
             THEN CASE WHEN is_published THEN published_at ELSE CURRENT_TIMESTAMP END
             ELSE NULL END`,
        );
      }

      const updateResult = await client.query(
        `UPDATE safety_tips
         SET ${assignments.join(', ')}
         WHERE id = $${values.length + 1} AND is_official = TRUE
         RETURNING id, title, content, category, is_official, is_published,
           created_at, updated_at`,
        [...values, tipId],
      );
      await client.query('COMMIT');
      transactionStarted = false;
      return updateResult.rows[0] || null;
    } catch (error) {
      if (transactionStarted) await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  async function getMetrics() {
    const client = await pool.connect();
    let transactionStarted = false;

    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
      transactionStarted = true;
      const totalsResult = await client.query(
        `SELECT
           (SELECT COUNT(*) FROM outage_reports WHERE removed_at IS NULL)::bigint AS total_reports,
           (SELECT COUNT(*) FROM users)::bigint AS registered_users`,
      );
      const areasResult = await client.query(
        `WITH latest_area_reports AS (
           SELECT DISTINCT ON (LOWER(BTRIM(r.city)), LOWER(BTRIM(r.neighborhood)))
             LOWER(BTRIM(r.city)) AS city,
             LOWER(BTRIM(r.neighborhood)) AS neighborhood,
             r.status
           FROM outage_reports r
           WHERE r.removed_at IS NULL
             AND r.reported_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours'
             AND r.reported_at <= CURRENT_TIMESTAMP
           ORDER BY LOWER(BTRIM(r.city)), LOWER(BTRIM(r.neighborhood)),
             r.reported_at DESC, r.id DESC
         )
         SELECT city, neighborhood
         FROM latest_area_reports
         WHERE status = 'OUTAGE'
         ORDER BY city, neighborhood`,
      );

      await client.query('COMMIT');
      transactionStarted = false;
      const totals = totalsResult.rows[0] || {};
      return {
        totalReports: Number(totals.total_reports || 0),
        registeredUsers: Number(totals.registered_users || 0),
        activeOutageAreas: areasResult.rows,
      };
    } catch (error) {
      if (transactionStarted) await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  return {
    createOfficialTip,
    getMetrics,
    listAdminOutages,
    listAdminTips,
    removeReport,
    updateOfficialTip,
    verifyReport,
  };
}

module.exports = {
  ADMIN_OUTAGE_COLUMNS,
  ADMIN_TIP_COLUMNS,
  createGridwatchAdminRepository,
};
