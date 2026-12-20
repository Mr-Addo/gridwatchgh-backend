function createGridwatchOutageRepository({ query, pool }) {
  if (typeof query !== 'function') {
    throw new TypeError('A database query function is required.');
  }

  if (!pool || typeof pool.connect !== 'function') {
    throw new TypeError('A database pool with connect() is required.');
  }

  async function createReport(input) {
    return query(
      `INSERT INTO outage_reports (
        user_id,
        city,
        neighborhood,
        status,
        estimated_duration_minutes,
        notes
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id, city, neighborhood, status, estimated_duration_minutes,
        notes, reported_at`,
      [
        input.userId,
        input.city,
        input.neighborhood,
        input.status,
        input.estimatedDurationMinutes,
        input.notes,
      ],
    );
  }

  function buildReportFilters(filters, startIndex = 1) {
    const clauses = ['r.removed_at IS NULL'];
    const values = [];
    let index = startIndex;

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

    if (filters.since) {
      clauses.push(`r.reported_at >= $${index}`);
      values.push(filters.since);
      index += 1;
    }

    return { clauses, values, nextIndex: index };
  }

  async function listReports(filters) {
    const reportFilters = buildReportFilters(filters);
    const whereClause = reportFilters.clauses.join(' AND ');
    const countResult = await query(
      `SELECT COUNT(*)::integer AS total_items
       FROM outage_reports r
       WHERE ${whereClause}`,
      reportFilters.values,
    );
    const listValues = [
      ...reportFilters.values,
      filters.limit,
      (filters.page - 1) * filters.limit,
    ];
    const limitIndex = reportFilters.nextIndex;
    const offsetIndex = reportFilters.nextIndex + 1;
    const listResult = await query(
      `SELECT r.id, r.user_id, r.city, r.neighborhood, r.status,
        r.estimated_duration_minutes, r.notes, r.reported_at,
        r.verified_at, u.full_name,
        COUNT(rc.user_id)::integer AS community_confirmation_count
       FROM outage_reports r
       INNER JOIN users u ON u.id = r.user_id
       LEFT JOIN report_confirmations rc ON rc.report_id = r.id
       WHERE ${whereClause}
       GROUP BY r.id, r.user_id, r.city, r.neighborhood, r.status,
        r.estimated_duration_minutes, r.notes, r.reported_at,
        r.verified_at, u.full_name
       ORDER BY r.reported_at DESC, r.id DESC
       LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
      listValues,
    );

    return {
      rows: listResult.rows,
      totalItems: Number(countResult.rows[0]?.total_items || 0),
    };
  }

  async function getAreaSummary({ city, neighborhood, limit }) {
    const result = await query(
      `WITH eligible_reports AS (
        SELECT r.id, r.status, r.reported_at, r.verified_at,
          COUNT(rc.user_id)::integer AS community_confirmation_count
        FROM outage_reports r
        LEFT JOIN report_confirmations rc ON rc.report_id = r.id
        WHERE r.removed_at IS NULL
          AND LOWER(BTRIM(r.city)) = LOWER(BTRIM($1))
          AND LOWER(BTRIM(r.neighborhood)) = LOWER(BTRIM($2))
          AND r.reported_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours'
          AND r.reported_at <= CURRENT_TIMESTAMP
        GROUP BY r.id, r.status, r.reported_at, r.verified_at
      ), enriched_reports AS (
        SELECT eligible_reports.*,
          (COUNT(*) OVER ())::integer AS total_recent_reports,
          (COUNT(*) FILTER (WHERE status = 'POWER_ON') OVER ())::integer AS power_on_count,
          (COUNT(*) FILTER (WHERE status = 'OUTAGE') OVER ())::integer AS outage_count,
          (COUNT(*) FILTER (WHERE status = 'LOW_VOLTAGE') OVER ())::integer AS low_voltage_count,
          FIRST_VALUE(status) OVER (ORDER BY reported_at DESC, id DESC) AS latest_status,
          FIRST_VALUE(reported_at) OVER (ORDER BY reported_at DESC, id DESC) AS latest_reported_at
        FROM eligible_reports
      )
      SELECT *
      FROM enriched_reports
      ORDER BY reported_at DESC, id DESC
      LIMIT $3`,
      [city, neighborhood, limit],
    );

    return result.rows;
  }

  async function confirmReport({ reportId, userId, assertEligible }) {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');
      const reportResult = await client.query(
        `SELECT id, user_id, city, neighborhood, reported_at, removed_at,
          CURRENT_TIMESTAMP AS server_now
         FROM outage_reports
         WHERE id = $1
         FOR UPDATE`,
        [reportId],
      );
      const report = reportResult.rows[0] || null;

      if (typeof assertEligible === 'function') {
        assertEligible(report);
      }

      const duplicateResult = await client.query(
        `SELECT 1
         FROM report_confirmations
         WHERE report_id = $1 AND user_id = $2`,
        [reportId, userId],
      );

      if (duplicateResult.rows[0]) {
        const error = new Error('This report has already been confirmed by the user.');
        error.status = 409;
        error.publicCode = 'CONFLICT';
        error.publicMessage = 'This report has already been confirmed by the user.';
        throw error;
      }

      await client.query(
        `INSERT INTO report_confirmations (report_id, user_id)
         VALUES ($1, $2)`,
        [reportId, userId],
      );
      const countResult = await client.query(
        `SELECT COUNT(*)::integer AS community_confirmation_count
         FROM report_confirmations
         WHERE report_id = $1`,
        [reportId],
      );

      await client.query('COMMIT');
      return Number(countResult.rows[0].community_confirmation_count);
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Preserve the original application error.
      }

      throw error;
    } finally {
      client.release();
    }
  }

  return {
    confirmReport,
    createReport,
    getAreaSummary,
    listReports,
  };
}

module.exports = {
  createGridwatchOutageRepository,
};
