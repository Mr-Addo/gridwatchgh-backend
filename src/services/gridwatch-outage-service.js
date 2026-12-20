const { createGridwatchOutageRepository } = require('../repositories/gridwatch-outage-repository');

const CONFIRMATION_WINDOW_MILLISECONDS = 24 * 60 * 60 * 1000;

function createOutageError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.publicCode = code;
  error.publicMessage = message;
  return error;
}

function createNotFoundError() {
  return createOutageError(404, 'NOT_FOUND', 'The requested outage report was not found.');
}

function createBusinessRuleError(message) {
  return createOutageError(422, 'VALIDATION_ERROR', message);
}

function normalizeArea(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : null;
}

function serializeVerificationStatus(verifiedAt) {
  return verifiedAt ? 'VERIFIED' : 'PENDING';
}

function createReporterDisplayName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);

  if (parts.length < 2) {
    return parts[0] || 'Unknown';
  }

  return `${parts[0]} ${parts[parts.length - 1].charAt(0).toUpperCase()}.`;
}

function serializeReport(row) {
  return {
    id: Number(row.id),
    reporter: {
      id: Number(row.user_id),
      displayName: createReporterDisplayName(row.full_name),
    },
    city: row.city,
    neighborhood: row.neighborhood,
    status: row.status,
    estimatedDurationMinutes: row.estimated_duration_minutes === null
      ? null
      : Number(row.estimated_duration_minutes),
    notes: row.notes,
    reportedAt: new Date(row.reported_at).toISOString(),
    communityConfirmationCount: Number(row.community_confirmation_count || 0),
    verificationStatus: serializeVerificationStatus(row.verified_at),
  };
}

function serializeCreatedReport(row) {
  return {
    id: Number(row.id),
    city: row.city,
    neighborhood: row.neighborhood,
    status: row.status,
    estimatedDurationMinutes: row.estimated_duration_minutes === null
      ? null
      : Number(row.estimated_duration_minutes),
    notes: row.notes,
    reportedAt: new Date(row.reported_at).toISOString(),
    communityConfirmationCount: 0,
    verificationStatus: 'PENDING',
  };
}

function serializeSummaryReport(row) {
  return {
    id: Number(row.id),
    status: row.status,
    reportedAt: new Date(row.reported_at).toISOString(),
    communityConfirmationCount: Number(row.community_confirmation_count || 0),
    verificationStatus: serializeVerificationStatus(row.verified_at),
  };
}

function createGridwatchOutageService({ query, pool }) {
  const outageRepository = createGridwatchOutageRepository({ query, pool });

  async function createReport(input) {
    const result = await outageRepository.createReport(input);
    return serializeCreatedReport(result.rows[0]);
  }

  async function getReports(filters) {
    const result = await outageRepository.listReports(filters);
    const totalPages = result.totalItems === 0
      ? 0
      : Math.ceil(result.totalItems / filters.limit);

    return {
      items: result.rows.map(serializeReport),
      pagination: {
        page: filters.page,
        limit: filters.limit,
        totalItems: result.totalItems,
        totalPages,
      },
    };
  }

  async function confirmReport(reportId, user) {
    if (!user || !user.city || !user.neighborhood) {
      throw createBusinessRuleError('A city and neighborhood are required on the user profile to confirm reports.');
    }

    try {
      const communityConfirmationCount = await outageRepository.confirmReport({
        reportId,
        userId: user.id,
        assertEligible(report) {
          if (!report || report.removed_at) {
            throw createNotFoundError();
          }

          const serverTime = new Date(report.server_now).getTime();
          const reportedTime = new Date(report.reported_at).getTime();
          if (!Number.isFinite(serverTime) || !Number.isFinite(reportedTime) ||
              reportedTime < serverTime - CONFIRMATION_WINDOW_MILLISECONDS ||
              reportedTime > serverTime) {
            throw createBusinessRuleError('Only reports from the previous 24 hours can be confirmed.');
          }

          if (Number(report.user_id) === Number(user.id)) {
            throw createBusinessRuleError('The original reporter cannot confirm their own report.');
          }

          if (normalizeArea(report.city) !== normalizeArea(user.city) ||
              normalizeArea(report.neighborhood) !== normalizeArea(user.neighborhood)) {
            throw createBusinessRuleError('The user profile area must match the report area.');
          }
        },
      });

      return {
        outageId: reportId,
        confirmed: true,
        communityConfirmationCount,
      };
    } catch (error) {
      if (error && error.code === '23505') {
        throw createOutageError(409, 'CONFLICT', 'This report has already been confirmed by the user.');
      }

      throw error;
    }
  }

  async function getSummary(user, limit) {
    if (!user || !user.city || !user.neighborhood) {
      throw createBusinessRuleError('A city and neighborhood are required on the user profile for an area summary.');
    }

    const rows = await outageRepository.getAreaSummary({
      city: user.city,
      neighborhood: user.neighborhood,
      limit,
    });
    const firstRow = rows[0];

    return {
      area: {
        city: user.city,
        neighborhood: user.neighborhood,
      },
      windowHours: 24,
      latestStatus: firstRow ? firstRow.latest_status : null,
      latestReportedAt: firstRow ? new Date(firstRow.latest_reported_at).toISOString() : null,
      totalRecentReports: firstRow ? Number(firstRow.total_recent_reports) : 0,
      reports: rows.map(serializeSummaryReport),
      countsByStatus: {
        POWER_ON: firstRow ? Number(firstRow.power_on_count) : 0,
        OUTAGE: firstRow ? Number(firstRow.outage_count) : 0,
        LOW_VOLTAGE: firstRow ? Number(firstRow.low_voltage_count) : 0,
      },
    };
  }

  return {
    confirmReport,
    createReport,
    getReports,
    getSummary,
  };
}

module.exports = {
  CONFIRMATION_WINDOW_MILLISECONDS,
  createGridwatchOutageService,
  createReporterDisplayName,
  serializeReport,
};
