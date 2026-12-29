import type { MutationCtx } from '../_generated/server';

export type StudentBucketKind = 'global' | 'institution' | 'department' | 'daily_signup';
export type StudentStatusKey = 'active' | 'suspended' | 'pending_verification';

export function toUtcDateKey(timestampMs: number): string {
  return new Date(timestampMs).toISOString().slice(0, 10);
}

export function normalizeBucketKey(raw?: string | null): string | null {
  const cleaned = raw?.trim().replace(/\s+/g, ' ');
  if (!cleaned) return null;
  return cleaned.toLowerCase().slice(0, 80);
}

export async function applyBucketDelta(
  ctx: MutationCtx,
  kind: StudentBucketKind,
  bucketKey: string,
  displayLabel: string,
  delta: { total?: number; active?: number; suspended?: number; pending?: number },
  now: number
): Promise<void> {
  const existing = await ctx.db
    .query('studentStatsBuckets')
    .withIndex('by_kind_key', (q) => q.eq('kind', kind).eq('bucketKey', bucketKey))
    .unique();

  if (!existing) {
    const nextTotal = Math.max(0, delta.total ?? 0);
    const nextActive = Math.max(0, delta.active ?? 0);
    const nextSuspended = Math.max(0, delta.suspended ?? 0);
    const nextPending = Math.max(0, delta.pending ?? 0);
    if (nextTotal === 0 && nextActive === 0 && nextSuspended === 0 && nextPending === 0) {
      return;
    }
    await ctx.db.insert('studentStatsBuckets', {
      kind,
      bucketKey,
      displayLabel: displayLabel.trim().slice(0, 100),
      total: nextTotal,
      active: nextActive,
      suspended: nextSuspended,
      pending: nextPending,
      updatedAt: now,
    });
    return;
  }

  await ctx.db.patch(existing._id, {
    displayLabel: displayLabel.trim().slice(0, 100) || existing.displayLabel,
    total: Math.max(0, existing.total + (delta.total ?? 0)),
    active: Math.max(0, existing.active + (delta.active ?? 0)),
    suspended: Math.max(0, existing.suspended + (delta.suspended ?? 0)),
    pending: Math.max(0, existing.pending + (delta.pending ?? 0)),
    updatedAt: now,
  });
}

function statusFieldDelta(status: StudentStatusKey, sign: 1 | -1) {
  if (status === 'active') return { total: sign, active: sign };
  if (status === 'suspended') return { total: sign, suspended: sign };
  return { total: sign, pending: sign };
}

export async function recordStudentCreatedAggregate(
  ctx: MutationCtx,
  params: {
    status: StudentStatusKey;
    createdAt: number;
    institution?: string;
    department?: string;
  }
): Promise<void> {
  const now = params.createdAt;
  const delta = statusFieldDelta(params.status, 1);
  await applyBucketDelta(ctx, 'global', 'all', 'All Students', delta, now);
  await applyBucketDelta(ctx, 'daily_signup', toUtcDateKey(now), toUtcDateKey(now), { total: 1 }, now);

  const instKey = normalizeBucketKey(params.institution);
  if (instKey && params.institution) {
    await applyBucketDelta(ctx, 'institution', instKey, params.institution, delta, now);
  }
  const deptKey = normalizeBucketKey(params.department);
  if (deptKey && params.department) {
    await applyBucketDelta(ctx, 'department', deptKey, params.department, delta, now);
  }
}

export async function recordStudentStatusChangeAggregate(
  ctx: MutationCtx,
  params: {
    oldStatus: StudentStatusKey;
    newStatus: StudentStatusKey;
    institution?: string;
    department?: string;
  }
): Promise<void> {
  if (params.oldStatus === params.newStatus) return;
  const now = Date.now();
  const delta = {
    active:
      (params.newStatus === 'active' ? 1 : 0) - (params.oldStatus === 'active' ? 1 : 0),
    suspended:
      (params.newStatus === 'suspended' ? 1 : 0) - (params.oldStatus === 'suspended' ? 1 : 0),
    pending:
      (params.newStatus === 'pending_verification' ? 1 : 0) -
      (params.oldStatus === 'pending_verification' ? 1 : 0),
  };
  await applyBucketDelta(ctx, 'global', 'all', 'All Students', delta, now);

  const instKey = normalizeBucketKey(params.institution);
  if (instKey && params.institution) {
    await applyBucketDelta(ctx, 'institution', instKey, params.institution, delta, now);
  }
  const deptKey = normalizeBucketKey(params.department);
  if (deptKey && params.department) {
    await applyBucketDelta(ctx, 'department', deptKey, params.department, delta, now);
  }
}

export async function recordStudentProfileChangeAggregate(
  ctx: MutationCtx,
  params: {
    status: StudentStatusKey;
    oldInstitution?: string;
    newInstitution?: string;
    oldDepartment?: string;
    newDepartment?: string;
  }
): Promise<void> {
  const now = Date.now();
  const oldInst = normalizeBucketKey(params.oldInstitution);
  const newInst = normalizeBucketKey(params.newInstitution);
  if (oldInst !== newInst) {
    if (oldInst && params.oldInstitution) {
      await applyBucketDelta(
        ctx,
        'institution',
        oldInst,
        params.oldInstitution,
        statusFieldDelta(params.status, -1),
        now
      );
    }
    if (newInst && params.newInstitution) {
      await applyBucketDelta(
        ctx,
        'institution',
        newInst,
        params.newInstitution,
        statusFieldDelta(params.status, 1),
        now
      );
    }
  }

  const oldDept = normalizeBucketKey(params.oldDepartment);
  const newDept = normalizeBucketKey(params.newDepartment);
  if (oldDept !== newDept) {
    if (oldDept && params.oldDepartment) {
      await applyBucketDelta(
        ctx,
        'department',
        oldDept,
        params.oldDepartment,
        statusFieldDelta(params.status, -1),
        now
      );
    }
    if (newDept && params.newDepartment) {
      await applyBucketDelta(
        ctx,
        'department',
        newDept,
        params.newDepartment,
        statusFieldDelta(params.status, 1),
        now
      );
    }
  }
}

