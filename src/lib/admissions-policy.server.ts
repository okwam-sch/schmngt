import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { readSchoolSettings } from './config-store.server';
import { OPS_FEATURE_KEY, parseOpsRules, opsList, admissionAgeReason } from './operations-rules';
import { assertConfiguredOption } from './configured-options';

/** Both admission creation and editing validate the same authoritative school policy. */
export async function assertAdmissionPolicy(db: SupabaseClient<Database>, data: { classAdmitted: string; gender: string; dob?: string | null }) {
  const settings = await readSchoolSettings(db);
  const rules = parseOpsRules(settings?.features[OPS_FEATURE_KEY]);
  assertConfiguredOption('Gender', data.gender, opsList(rules, 'genders'));
  const age = admissionAgeReason(rules, data.dob, new Date().toISOString().slice(0, 10));
  if (age) throw new Error(age);
  const { data: classes, error } = await db.from('school_classes').select('name').eq('active', true);
  if (error) throw new Error('Could not verify school class configuration.');
  assertConfiguredOption('Class', data.classAdmitted, (classes ?? []).map(c => c.name));
}