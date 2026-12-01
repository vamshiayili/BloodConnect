import AuditLog from '../models/AuditLog.js';

export async function recordAuditLog({
  actor,
  action,
  targetType,
  targetId = null,
  details = {},
  req = null
}) {
  try {
    await AuditLog.create({
      actor: actor._id || actor,
      actorRole: actor.role || 'system',
      action,
      targetType,
      targetId,
      details,
      ipAddress: req?.ip || req?.headers?.['x-forwarded-for'] || 'unknown',
      userAgent: req?.headers?.['user-agent'] || 'unknown'
    });
  } catch (err) {
    console.error('[AuditLog] Failed to record audit entry:', err.message);
  }
}
