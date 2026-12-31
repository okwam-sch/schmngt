import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/integrations/supabase/types';
import { resolveProvisionedSchool } from './school.server';

export const STALE_SETTINGS_MESSAGE = 'These settings were changed by someone else. Reload and try again.';
type Settings = Omit<Database['public']['Tables']['tenant_settings']['Row'], 'features'> & { features: Record<string, Json | undefined> };
type SettingsUpdate = Database['public']['Tables']['tenant_settings']['Update'];

/** All configuration reads use the same database-authorized school context. */
export async function readSchoolSettings(db: SupabaseClient<Database>, schoolId?: string): Promise<Settings | null> {
  const school = await resolveProvisionedSchool(db);
  if (!school || (schoolId && school.id !== schoolId)) throw new Error('An active membership in the selected school is required.');
  const { data, error } = await db.from('tenant_settings').select('*').eq('school_id', school.id).maybeSingle();
  if (error) throw new Error('Could not load school configuration.');
  return data as Settings | null;
}

/** Compare the entire row revision: even simultaneous writes to different domains must not lose data. */
export async function saveSchoolSettings(db: SupabaseClient<Database>, schoolId: string, previous: Settings | null, changes: SettingsUpdate) {
  if (previous && previous.school_id !== schoolId) throw new Error('Configuration belongs to another school.');
  if (!previous) {
    const { error } = await db.from('tenant_settings').insert({ ...changes, school_id: schoolId });
    if (error) throw new Error(error.code === '23505' ? STALE_SETTINGS_MESSAGE : 'Could not save school configuration.');
    return;
  }
  const { data, error } = await db.from('tenant_settings').update(changes)
    .eq('school_id', schoolId).eq('updated_at', previous.updated_at).select('school_id');
  if (error) throw new Error('Could not save school configuration.');
  if (!data?.length) throw new Error(STALE_SETTINGS_MESSAGE);
}

export async function writeVersionedFeature<T extends { version: number }>(
  db: SupabaseClient<Database>, schoolId: string, key: string, incoming: T,
  parse: (raw: unknown) => T, columns: SettingsUpdate = {},
): Promise<T> {
  const row = await readSchoolSettings(db, schoolId);
  const features = (row?.features ?? {}) as Record<string, Json | undefined>;
  const current = parse(features[key]);
  if (current.version !== incoming.version) throw new Error(STALE_SETTINGS_MESSAGE);
  const next = { ...incoming, version: current.version + 1 };
  await saveSchoolSettings(db, schoolId, row, { ...columns, features: { ...features, [key]: next as unknown as Json } });
  return next;
}