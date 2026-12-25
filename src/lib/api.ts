import { ask } from './dialog';
import { supabase } from './supabase';
import type { Person, Family, FamilyChild, ChangeRequest, TreeNode } from './types';
const PERSON_COLUMNS = 'id,given_name,surname,sex,birth_date,birth_place,death_date,death_place,is_living,notes,photo_url,user_id,created_by,updated_by,created_at,updated_at';

// Supabase caps one response (1000 rows by default): page through tables
// so people are not silently lost once the tree grows past that.
async function fetchAll<T>(table: string, columns: string): Promise<T[]> {
  const pageSize = 1000;
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase.from(table).select(columns).order(table === 'family_children' ? 'family_id' : 'id').order(table === 'family_children' ? 'child_id' : 'id').range(from, from + pageSize - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < pageSize) return rows;
  }
}

export async function loadAllData(): Promise<{ persons: Person[]; families: Family[]; familyChildren: FamilyChild[]; }> {
  const [persons, families, familyChildren] = await Promise.all([
    fetchAll<Person>('persons', PERSON_COLUMNS),
    fetchAll<Family>('families', '*'),
    fetchAll<FamilyChild>('family_children', '*'),
  ]);
  const chosen = new Map(familyChildren.map((c: any) => [c.child_id, c.sort_order]));
  persons.forEach((p: any) => { p.manual_order = chosen.get(p.id) ?? null; });
  return { persons, families: orderFamilies(families), familyChildren };
}

// marriages in the order added, dated ones oldest first; a manual order overrides both
function orderFamilies(list: Family[]): Family[] {
  const added = [...list].sort((a: any, b: any) => String(a.created_at).localeCompare(String(b.created_at)));
  const key = (f: Family) => {
    const m = f.marriage_date?.toUpperCase().match(/(?:(\d{1,2}) )?(?:([A-Z]{3}) )?(\d{4})/);
    return m ? +m[3] * 10000 + ('JANFEBMARAPRMAYJUNJULAUGSEPOCTNOVDEC'.indexOf(m[2] ?? 'JAN') / 3 + 1) * 100 + +(m[1] ?? 0) : null;
  };
  const dated = added.filter(f => key(f) !== null).sort((a, b) => key(a)! - key(b)!);
  let i = 0;
  const manual = (f: any) => f.spouse_order ?? 999;
  return added.map(f => key(f) === null ? f : dated[i++]).sort((a, b) => manual(a) - manual(b));
}

// Import placeholders ("Unknown", "Unkoown", "unknown 3") shown one way.
export function displayName(p: { given_name: string; surname?: string }): string {
  const given = (p.given_name ?? '').trim();
  if (/^un+k?nown/i.test(given) || /^unkoown/i.test(given)) return 'Name theriyala';
  return [given, (p.surname ?? '').trim()].filter(Boolean).join(' ') || 'Name theriyala';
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
    const node: TreeNode = { id: personId, person, spouses: [], children: [] };
    const otherOf = (f: Family) => (f.husband_id === personId ? f.wife_id : f.husband_id) ?? undefined;
    // unknown partner first, so its lines start at the person's own card
    for (const f of [...myFams].sort((a, b) => Number(!!otherOf(a)) - Number(!!otherOf(b)))) {
      const otherId = otherOf(f);
      const partner = otherId ? personMap.get(otherId) : undefined;
      if (partner && !node.spouses.some(s => s.id === partner.id)) node.spouses.push(partner);
      const kids = (childrenByFamily.get(f.id) ?? []).sort((a, b) => a.child_order - b.child_order)
        .map(fc => personMap.get(fc.child_id)).filter((p): p is Person => !!p);
      for (const kid of byAge(kids)) {
        const cnode = build(kid.id);
        if (cnode) node.children.push({ ...cnode, otherId });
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

// everyone who shares a father or a mother
export function findSiblings(personId: string, families: Family[], familyChildren: FamilyChild[], persons: Person[]): Person[] {
  const parentIds = findParents(personId, families, familyChildren, persons).map(p => p.id);
  const mine = familyChildren.filter(c => c.child_id === personId).map(c => c.family_id);
  const famIds = families.filter(f => mine.includes(f.id) || parentIds.includes(f.husband_id ?? '') || parentIds.includes(f.wife_id ?? '')).map(f => f.id);
  const ids = familyChildren.filter(c => famIds.includes(c.family_id) && c.child_id !== personId)
    .sort((a, b) => a.child_order - b.child_order).map(c => c.child_id);
  return byAge(Array.from(new Set(ids)).map(id => persons.find(p => p.id === id)).filter((p): p is Person => !!p));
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
  const ids = familyChildren.filter(fc => myFamIds.includes(fc.family_id)).sort((a, b) => a.child_order - b.child_order).map(fc => fc.child_id);
  return byAge(Array.from(new Set(ids)).map(id => personMap.get(id)).filter((p): p is Person => Boolean(p)));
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

// keeps entry order, but children with birth dates are arranged oldest first
export function byAge(list: Person[]): Person[] {
  // start from the Up / Down order, so a child with no birth date stays where it was placed
  const rank = (p: any) => p.manual_order ?? 999;
  list = [...list].sort((a, b) => rank(a) - rank(b));
  const key = (p: Person) => {
    const m = p.birth_date?.toUpperCase().match(/(?:(\d{1,2}) )?(?:([A-Z]{3}) )?(\d{4})/);
    return m ? +m[3] * 10000 + ('JANFEBMARAPRMAYJUNJULAUGSEPOCTNOVDEC'.indexOf(m[2] ?? 'JAN') / 3 + 1) * 100 + +(m[1] ?? 0) : null;
  };
  const dated = list.filter(p => key(p) !== null).sort((a, b) => key(a)! - key(b)!);
  let i = 0;
  return list.map(p => key(p) === null ? p : dated[i++]);
}

// "View as tree root": start one level up, so parents, brothers and sisters show too
export function buildFamilyView(persons: Person[], families: Family[], familyChildren: FamilyChild[], personId: string): TreeNode | null {
  const parents = findParents(personId, families, familyChildren, persons);
  const mother = parents.find(p => p.sex === 'F');
  const head = parents.find(p => p !== mother) ?? mother;
  if (!head) return buildTreeFromDb(persons, families, familyChildren, personId);
  const tree = buildTreeFromDb(persons, families, familyChildren, head.id);
  if (!tree || !mother || mother.id === head.id) return tree;
  // the mother's children with anyone else, which the father's side cannot reach
  const hers = buildTreeFromDb(persons, families, familyChildren, mother.id)!;
  for (const child of hers.children) {
    if (tree.children.some(c => c.id === child.id)) continue;
    const partner = hers.spouses.find(p => p.id === child.otherId);
    const otherId = partner?.id ?? mother.id;
    if (!tree.spouses.some(p => p.id === otherId)) {
      const add: Person = partner ?? mother;
      tree.spouses.push(add);
      if (add !== mother) tree.notes = { ...tree.notes, [add.id]: `${add.sex === 'F' ? 'wife' : 'husband'} of ${mother.given_name}` };
    }
    tree.children.push({ ...child, otherId });
  }
  return tree;
}

// asks before creating someone whose name is already in the tree
export async function okToCreate(names: string[]): Promise<boolean> {
  const { data } = await supabase.from('persons').select('given_name,surname,birth_date');
  const norm = (t: string) => t.toLowerCase().replace(/[^a-z\u0b80-\u0bff]/g, '');
  const found = (data ?? []).filter((p: any) => names.some(n => n.trim() &&
    [norm(`${p.given_name}${p.surname ?? ''}`), norm(p.given_name)].includes(norm(n))));
  return !found.length || ask(`A person with this name already exists:\n${found.slice(0, 5)
    .map((p: any) => `- ${p.given_name} ${p.surname ?? ''} ${p.birth_date ?? ''}`).join('\n')}\n\nCreate anyway? (Cancel, then use the search to open the existing one.)`, '', 'Create anyway');
}
