import { describe, expect, it } from 'vitest';
import { assertModulePolicy } from '@/lib/module-policy';
import { assertConfiguredOption } from '@/lib/configured-options';
import { scheduleSchema } from '@/lib/staff.schemas';
import { tenantSettingsSchema } from '@/lib/config.schemas';

describe('central module policy', () => {
  it('rejects reserved configuration keys and unknown module switches', () => {
    const input = { schoolId: '00000000-0000-4000-8000-000000000001', weekStartsOn: 'monday' };
    expect(tenantSettingsSchema.safeParse({ ...input, features: { __academic_rules: false } }).success).toBe(false);
    expect(tenantSettingsSchema.safeParse({ ...input, features: { invented: true } }).success).toBe(false);
    expect(tenantSettingsSchema.safeParse({ ...input, features: { assessment: false } }).success).toBe(true);
  });
  it('denies a disabled assessment module even to Super Admin', () => {
    expect(() => assertModulePolicy('super_admin', 'super_administrator', { assessment: false }, 'assessment')).toThrow('disabled');
  });
  it('does not let a high access level override a disallowed school role', () => {
    expect(() => assertModulePolicy('parent', 'administrator', {}, 'assessment')).toThrow('permissions');
  });
  it('enforces membership access level as well as role', () => {
    expect(() => assertModulePolicy('staff', 'basic', {}, 'assessment')).toThrow('permissions');
  });
  it('keeps System Configuration available for recovery', () => {
    expect(() => assertModulePolicy('super_admin', 'super_administrator', { 'system-configuration': false }, 'system-configuration')).not.toThrow();
  });
  it('allows configured assessment access and rejects unknown module ids', () => {
    expect(() => assertModulePolicy('staff', 'standard', {}, 'assessment')).not.toThrow();
    expect(() => assertModulePolicy('super_admin', 'super_administrator', {}, 'unknown')).toThrow('permissions');
  });
});

describe('configured staff schedule types', () => {
  it('accepts the school-specific schedule label in the request contract', () => {
    expect(scheduleSchema.parse({ staffId: '00000000-0000-4000-8000-000000000001', scheduleDate: '2026-11-09', startTime: '08:00', endTime: '09:00', scheduleType: 'Laboratory supervision' }).scheduleType).toBe('Laboratory supervision');
  });
  it('permits only the supplied authoritative schedule list', () => {
    expect(() => assertConfiguredOption('Schedule type', 'Laboratory supervision', ['Laboratory supervision'])).not.toThrow();
    expect(() => assertConfiguredOption('Schedule type', 'regular', ['Laboratory supervision'])).toThrow('not enabled');
  });
});