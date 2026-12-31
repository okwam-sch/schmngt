import { canAccess, type AccessLevel, type Role } from './access';
import { moduleIsEnabled } from './config';

/** UI and server share the module gate; record-level authorization remains in RLS and domain guards. */
export function assertModulePolicy(role: Role, level: AccessLevel, features: Record<string, unknown> | null, moduleId: string) {
  if (!canAccess(role, level, moduleId)) throw new Error('Your school permissions do not allow this module.');
  if (!moduleIsEnabled(features, moduleId)) throw new Error('This module is disabled in school configuration.');
}