import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { getRoles } from './admin.server';
import { readSchoolSettings } from './config-store.server';
import { assertModulePolicy } from './module-policy';
import { ROLES, type Role } from './access';

export async function assertSchoolModuleAccess(db: SupabaseClient<Database>, userId: string, moduleId: string) {
  const [settings, roles] = await Promise.all([readSchoolSettings(db), getRoles(db, userId)]);
  const role = roles.find((r): r is Role => ROLES.includes(r as Role));
  if (!role) throw new Error('An active school role is required.');
  if (role === 'super_admin') {
    assertModulePolicy(role, 'super_administrator', settings?.features ?? null, moduleId);
    return;
  }
  const { data: schoolId, error: schoolError } = await db.rpc('active_school_id');
  if (schoolError || !schoolId) throw new Error('Could not verify school access.');
  const { data: member, error } = await db.from('school_memberships').select('access_level')
    .eq('school_id', schoolId).eq('user_id', userId).eq('status', 'active').maybeSingle();
  if (error || !member) throw new Error('Could not verify school permissions.');
  assertModulePolicy(role, member.access_level, settings?.features ?? null, moduleId);
}