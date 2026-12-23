import { supabase } from './supabase';
import type { EditPermission, Role } from './types';

let cachedEditableIds: Set<string> | null = null;

export async function loadEditableIds(): Promise<Set<string>> {
  if (cachedEditableIds) return cachedEditableIds;
  const { data, error } = await supabase.rpc('get_editable_person_ids');
  if (error) { cachedEditableIds = new Set(); }
  else { cachedEditableIds = new Set<string>((data ?? []) as string[]); }
  return cachedEditableIds;
}

export function clearEditableCache() { cachedEditableIds = null; }

export function canEditPerson(
  targetId: string, ownPersonId: string | null,
  editableIds: Set<string>, role: Role
): EditPermission {
  if (role === 'admin' || role === 'super_admin') return 'direct';
  if (targetId === ownPersonId) return 'direct';
  if (editableIds.has(targetId)) return 'approval';
  return 'none';
}

export function canApprove(role: Role): boolean { return role === 'admin' || role === 'super_admin'; }
export function canManageRoles(role: Role): boolean { return role === 'super_admin'; }
