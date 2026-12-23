import { supabase } from './supabase';
import type { Person, Family, FamilyChild, ChangeRequest, TreeNode } from './types';

export async function loadAllData(): Promise<{ persons: Person[]; families: Family[]; familyChildren: FamilyChild[]; }> {
  const [pr, fr, frc] = await Promise.all([
    supabase.from('persons').select('*'),
    supabase.from('families').select('*'),
    supabase.from('family_children').select('*'),
  ]);
  if (pr.error) throw pr.error;
  if (fr.error) throw fr.error;
  if (frc.error) throw frc.error;
  return {
    persons: (pr.data ?? []) as Person[],
    families: (fr.data ?? []) as Family[],
    familyChildren: (frc.data ?? []) as FamilyChild[],
  };
}

export function findRoots(persons: Person[], familyChildren: FamilyChild[]): Person[] {
  const childIds = new Set(familyChildren.map(fc => fc.child_id));
  const candidates = persons.filter(p => !childIds.has(p.id));
  if (candidates.length === 0) return persons.slice(0, 1);
  candidates.sort((a, b) => {
    const ya = parseInt((a.birth_date ?? '').match(/\d{4}/)?.[0] ?? '9999', 10);
    const yb = parseInt((b.birth_date ?? '').match(/\d{4}/)?.[0] ?? '9999', 10);
    return ya - yb;
  });
  return candidates;
}

export function buildTreeFromDb(persons: Person[], families: Family[], familyChildren: FamilyChild[], rootId: string): TreeNode | null {
  const personMap = new Map(persons.map(p => [p.id, p]));
  const childrenByFamily = new Map<string, FamilyChild[]>();
  familyChildren.forEach(fc => {
    if (!childrenByFamily.has(fc.family_id)) childrenByFamily.set(fc.family_id, []);
    childrenByFamily.get(fc.family_id)!.push(fc);
  });
  const visited = new Set<string>();

  function build(personId: string): TreeNode | null {
    if (visited.has(personId)) return null;
    visited.add(personId);
    const person = personMap.get(personId);
    if (!person) return null;
    const myFams = families.filter(f => f.husband_id === personId || f.wife_id === personId);
    const node: TreeNode = { id: personId, person, children: [] };
    if (myFams.length > 0) {
      const first = myFams[0];
      const spouseId = first.husband_id === personId ? first.wife_id : first.husband_id;
      if (spouseId) { const sp = personMap.get(spouseId); if (sp) node.spouse = sp; }
      if (myFams.length > 1) {
        node.otherSpouses = myFams.slice(1).map(f => {
          const sid = f.husband_id === personId ? f.wife_id : f.husband_id;
          return sid ? personMap.get(sid) : undefined;
        }).filter((p): p is Person => Boolean(p));
      }
      const famChildren = (childrenByFamily.get(first.id) ?? []).sort((a, b) => a.child_order - b.child_order);
      for (const fc of famChildren) {
        const cnode = build(fc.child_id);
        if (cnode) node.children.push(cnode);
      }
    }
    return node;
  }
  return build(rootId);
}

export function findParents(personId: string, families: Family[], familyChildren: FamilyChild[], persons: Person[]): Person[] {
  const personMap = new Map(persons.map(p => [p.id, p]));
  const fams = familyChildren.filter(fc => fc.child_id === personId).map(fc => families.find(f => f.id === fc.family_id)).filter((f): f is Family => Boolean(f));
  const parents: Person[] = [];
  for (const fam of fams) {
    if (fam.husband_id) { const p = personMap.get(fam.husband_id); if (p) parents.push(p); }
    if (fam.wife_id) { const p = personMap.get(fam.wife_id); if (p) parents.push(p); }
  }
  return parents;
}

export function findSiblings(personId: string, families: Family[], familyChildren: FamilyChild[], persons: Person[]): Person[] {
  const personMap = new Map(persons.map(p => [p.id, p]));
  const myFamIds = familyChildren.filter(fc => fc.child_id === personId).map(fc => fc.family_id);
  const ids = new Set<string>();
  familyChildren.filter(fc => myFamIds.includes(fc.family_id) && fc.child_id !== personId).forEach(fc => ids.add(fc.child_id));
  return Array.from(ids).map(id => personMap.get(id)).filter((p): p is Person => Boolean(p));
}

export function findSpouses(personId: string, families: Family[], persons: Person[]): { spouse: Person; family: Family }[] {
  const personMap = new Map(persons.map(p => [p.id, p]));
  const result: { spouse: Person; family: Family }[] = [];
  families.forEach(fam => {
    if (fam.husband_id === personId && fam.wife_id) {
      const sp = personMap.get(fam.wife_id);
      if (sp) result.push({ spouse: sp, family: fam });
    } else if (fam.wife_id === personId && fam.husband_id) {
      const sp = personMap.get(fam.husband_id);
      if (sp) result.push({ spouse: sp, family: fam });
    }
  });
  return result;
}

export function findChildren(personId: string, families: Family[], familyChildren: FamilyChild[], persons: Person[]): Person[] {
  const personMap = new Map(persons.map(p => [p.id, p]));
  const myFamIds = families.filter(f => f.husband_id === personId || f.wife_id === personId).map(f => f.id);
  const ids = familyChildren.filter(fc => myFamIds.includes(fc.family_id)).map(fc => fc.child_id);
  return Array.from(new Set(ids)).map(id => personMap.get(id)).filter((p): p is Person => Boolean(p));
}

export async function submitChangeRequest(params: {
  operation: 'create' | 'update' | 'delete' | 'claim';
  targetType: 'person' | 'family' | 'relationship';
  targetId: string | null;
  payload: Record<string, any>;
  summary: string;
}): Promise<{ error: any }> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return { error: new Error('Not signed in') };
  const { error } = await supabase.from('change_requests').insert({
    requested_by: userData.user.id,
    target_type: params.targetType,
    target_id: params.targetId,
    operation: params.operation,
    payload: params.payload,
    summary: params.summary,
  });
  return { error };
}

export async function approveRequest(id: string): Promise<{ error: any }> {
  const { error } = await supabase.rpc('approve_change_request', { request_id: id });
  return { error };
}

export async function declineRequest(id: string, reason: string): Promise<{ error: any }> {
  const { error } = await supabase.rpc('decline_change_request', { request_id: id, reason });
  return { error };
}

export async function getPendingRequests(): Promise<ChangeRequest[]> {
  const { data, error } = await supabase.from('change_requests').select('*').eq('status', 'pending').order('created_at', { ascending: false });
  if (error) return [];
  return (data ?? []) as ChangeRequest[];
}

export async function getMyRequests(userId: string): Promise<ChangeRequest[]> {
  const { data, error } = await supabase.from('change_requests').select('*').eq('requested_by', userId).order('created_at', { ascending: false }).limit(50);
  if (error) return [];
  return (data ?? []) as ChangeRequest[];
}

export async function deletePersonDirect(id: string): Promise<{ error: any }> {
  return { error: (await supabase.from('persons').delete().eq('id', id)).error };
}

export async function updatePersonDirect(id: string, changes: Partial<Person>): Promise<{ error: any }> {
  return { error: (await supabase.from('persons').update(changes).eq('id', id)).error };
}

export async function createPersonDirect(person: Partial<Person>): Promise<{ data: Person | null; error: any }> {
  const { data, error } = await supabase.from('persons').insert(person).select().single();
  return { data: data as Person | null, error };
}

export async function uploadPhoto(personId: string, file: File): Promise<{ url: string | null; error: any }> {
  const ext = file.name.split('.').pop() ?? 'jpg';
  const fileName = `${personId}-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('photos').upload(fileName, file, { upsert: true });
  if (error) return { url: null, error };
  const { data } = supabase.storage.from('photos').getPublicUrl(fileName);
  return { url: data.publicUrl, error: null };
}
