const { createGridwatchAdminRepository } = require('../repositories/gridwatch-admin-repository');

function createAdminError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.publicCode = code;
  error.publicMessage = message;
  return error;
}

function createNotFoundError(message) {
  return createAdminError(404, 'NOT_FOUND', message);
}

function createConflictError(message) {
  return createAdminError(409, 'CONFLICT', message);
}

function createReporterDisplayName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] || 'Unknown';
  return `${parts[0]} ${parts[parts.length - 1].charAt(0).toUpperCase()}.`;
}

function serializeAdminOutage(row) {
  return {
    id: Number(row.id),
    reporter: {
      id: Number(row.user_id),
      displayName: createReporterDisplayName(row.full_name),
    },
    city: row.city,
    neighborhood: row.neighborhood,
    status: row.status,
    notes: row.notes,
    reportedAt: new Date(row.reported_at).toISOString(),
    communityConfirmationCount: Number(row.community_confirmation_count || 0),
    verificationStatus: row.verified_at ? 'VERIFIED' : 'PENDING',
    removedAt: row.removed_at ? new Date(row.removed_at).toISOString() : null,
  };
}

function serializeAdminTip(row) {
  return {
    id: Number(row.id),
    title: row.title,
    content: row.content,
    category: row.category,
    isOfficial: row.is_official === true,
    isPublished: row.is_published === true,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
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

function createGridwatchAdminService({ query, pool }) {
  const repository = createGridwatchAdminRepository({ query, pool });

  async function getAdminOutages(filters) {
    return paginate(await repository.listAdminOutages(filters), filters, serializeAdminOutage);
  }

  async function verifyOutage(reportId, adminId) {
    const result = await repository.verifyReport({ reportId, adminId });
    if (result.missing) throw createNotFoundError('The requested outage report was not found.');
    if (result.removed) throw createConflictError('A removed outage report cannot be verified.');
    if (result.alreadyVerified) {
      throw createConflictError('The outage report has already been verified.');
    }
    if (!result.id || !result.verified_at) {
      throw createConflictError('The outage report could not be verified in its current state.');
    }

    return {
      id: Number(result.id),
      verificationStatus: 'VERIFIED',
      verifiedAt: new Date(result.verified_at).toISOString(),
    };
  }

  async function removeOutage(reportId, adminId) {
    const result = await repository.removeReport({ reportId, adminId });
    if (result.missing) throw createNotFoundError('The requested outage report was not found.');
    if (result.alreadyRemoved) {
      throw createConflictError('The outage report has already been removed.');
    }
    if (!result.id) throw createConflictError('The outage report could not be removed in its current state.');
  }

  async function getAdminTips(filters) {
    return paginate(await repository.listAdminTips(filters), filters, serializeAdminTip);
  }

  async function createOfficialTip(adminId, input) {
    const row = await repository.createOfficialTip({ adminId, ...input });
    return serializeAdminTip(row);
  }

  async function updateOfficialTip(tipId, updates) {
    const row = await repository.updateOfficialTip({ tipId, updates });
    if (!row) throw createNotFoundError('The requested official advisory was not found.');
    return serializeAdminTip(row);
  }

  async function getMetrics() {
    const result = await repository.getMetrics();
    return {
      totalReports: Number(result.totalReports || 0),
      activeOutageAreas: result.activeOutageAreas.map((area) => ({
        city: area.city,
        neighborhood: area.neighborhood,
      })),
      activeOutageAreaCount: result.activeOutageAreas.length,
      registeredUsers: Number(result.registeredUsers || 0),
      windowHours: 24,
    };
  }

  return {
    createOfficialTip,
    getAdminOutages,
    getAdminTips,
    getMetrics,
    removeOutage,
    updateOfficialTip,
    verifyOutage,
  };
}

module.exports = {
  createAdminError,
  createGridwatchAdminService,
  createReporterDisplayName,
  serializeAdminOutage,
  serializeAdminTip,
};
