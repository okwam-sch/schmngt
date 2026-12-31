import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { readSchoolSettings, saveSchoolSettings, writeVersionedFeature } from '@/lib/config-store.server';

function fixture() {
  let row = { school_id: 'school-a', updated_at: 'revision-1', features: { __academic_rules: { version: 0 }, __people_rules: { version: 0 } } };
  let writes = 0;
  const db = {
    rpc: async () => ({ data: 'school-a', error: null }),
    from: (table: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: table === 'schools' ? { id: 'school-a' } : structuredClone(row), error: null }) }) }),
      update: (changes: object) => {
        const conditions: Record<string, unknown> = {};
        const query = {
          eq: (key: string, value: unknown) => { conditions[key] = value; return query; },
          select: async () => {
            if (conditions['school_id'] !== row.school_id || conditions['updated_at'] !== row.updated_at) return { data: [], error: null };
            writes += 1;
            row = { ...row, ...changes, updated_at: `revision-${writes + 1}` };
            return { data: [{ school_id: row.school_id }], error: null };
          },
        };
        return query;
      },
    }),
  } as unknown as SupabaseClient<Database>;
  return { db, row: () => row, writes: () => writes };
}

describe('centrally governed school configuration', () => {
  it('rejects reads for another school instead of returning configuration defaults', async () => {
    const { db } = fixture();
    await expect(readSchoolSettings(db, 'school-b')).rejects.toThrow('active membership');
  });
  it('rejects concurrent writes across different domains without losing the first update', async () => {
    const { db, row, writes } = fixture();
    const results = await Promise.allSettled([
      writeVersionedFeature(db, 'school-a', '__academic_rules', { version: 0, mark: 65 }, value => value as { version: number; mark: number }),
      writeVersionedFeature(db, 'school-a', '__people_rules', { version: 0 }, value => value as { version: number }),
    ]);
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter(r => r.status === 'rejected')).toHaveLength(1);
    expect(writes()).toBe(1);
    expect(row().features.__academic_rules).toEqual({ version: 1, mark: 65 });
    expect(row().features.__people_rules).toEqual({ version: 0 });
  });
  it('rejects stale domain versions before any write', async () => {
    const { db, writes } = fixture();
    await expect(writeVersionedFeature(db, 'school-a', '__academic_rules', { version: 2 }, value => value as { version: number })).rejects.toThrow('changed by someone else');
    expect(writes()).toBe(0);
  });
  it('rejects a system switch save after another domain changed the shared row', async () => {
    const { db, row } = fixture();
    const previous = await readSchoolSettings(db);
    await writeVersionedFeature(db, 'school-a', '__academic_rules', { version: 0 }, value => value as { version: number });
    await expect(saveSchoolSettings(db, 'school-a', previous, { features: { assessment: false } })).rejects.toThrow('changed by someone else');
    expect(row().features.__academic_rules.version).toBe(1);
  });
  it('rejects writing a snapshot from another tenant', async () => {
    const { db, writes } = fixture();
    const previous = await readSchoolSettings(db);
    await expect(saveSchoolSettings(db, 'school-b', previous, {})).rejects.toThrow('another school');
    expect(writes()).toBe(0);
  });
});