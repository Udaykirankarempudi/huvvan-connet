import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { normalizeBucketKey, toUtcDateKey } from '../backend/convex/lib/studentAggregates';

const rootDir = resolve(__dirname, '..');
const read = (rel: string) => readFileSync(resolve(rootDir, rel), 'utf8');

describe('Scalable O(1) Student Analytics Aggregates', () => {
  it('normalizes bucket keys and UTC date keys deterministically', () => {
    expect(normalizeBucketKey('  HUVVAN   Tech  ')).toBe('huvvan tech');
    expect(normalizeBucketKey('   ')).toBeNull();
    expect(normalizeBucketKey(undefined)).toBeNull();
    expect(toUtcDateKey(Date.UTC(2026, 11, 29, 10, 0, 0))).toBe('2026-12-29');
  });

  it('schema defines studentStatsBuckets with bounded per-dimension indexes', () => {
    const schema = read('backend/convex/schema.ts');
    expect(schema).toContain('studentStatsBuckets: defineTable({');
    expect(schema).toContain(".index('by_kind_key', ['kind', 'bucketKey'])");
    expect(schema).toContain(".index('by_kind_active', ['kind', 'active'])");
  });

  it('getStudentAnalytics reads studentStatsBuckets without full-table .collect() on users', () => {
    const src = read('backend/convex/studentAdmin.ts');
    const fnStart = src.indexOf('export const getStudentAnalytics');
    const fnEnd = src.indexOf('export const reconcileStudentAggregatesAdmin');
    const body = src.slice(fnStart, fnEnd);
    expect(body).toContain("studentStatsBuckets");
    expect(body).toContain("by_kind_key");
    expect(body).toContain("by_kind_active");
    expect(body).toContain(".take(8)");
    expect(body).not.toContain("query('users')");
  });

  it('wires transactional aggregate updates into signup, status change, and profile update', () => {
    expect(read('backend/convex/studentAuth.ts')).toContain('recordStudentCreatedAggregate');
    expect(read('backend/convex/studentAdmin.ts')).toContain('recordStudentStatusChangeAggregate');
    expect(read('backend/convex/studentAdmin.ts')).toContain('reconcileStudentAggregatesAdmin');
    expect(read('backend/convex/auth.ts')).toContain('recordStudentProfileChangeAggregate');
    expect(read('backend/convex/operations.ts')).toContain('recordStudentStatusChangeAggregate');
  });
});

