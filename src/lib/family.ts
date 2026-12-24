import { findParents, findSiblings, findSpouses, findChildren } from './api';
import { Data, fullName } from '../components/PersonSelect';
import type { Person } from './types';

// generation number: children are one below parents, spouses share a level
export function generationsOf(d: Data): Map<string, number> {
  const g = new Map<string, number>(d.persons.map(p => [p.id, 0]));
  for (let pass = 0; pass < 20; pass++) {
    let changed = false;
    const raise = (id: string | null, n: number) => { if (id && (g.get(id) ?? 0) < n) { g.set(id, n); changed = true; } };
    d.families.forEach(f => {
      const level = Math.max(g.get(f.husband_id ?? '') ?? 0, g.get(f.wife_id ?? '') ?? 0);
      raise(f.husband_id, level); raise(f.wife_id, level);
      d.familyChildren.filter(c => c.family_id === f.id).forEach(c => raise(c.child_id, level + 1));
    });
    if (!changed) break;
  }
  return g;
}

export type Row = { person: Person; relation: string; depth: number };

// parents, siblings and their spouses, me and my spouse, then all my descendants with spouses
export function familyOf(id: string, d: Data): Row[] {
  const rows: Row[] = [];
  const seen = new Set<string>();
  const add = (person: Person, relation: string, depth: number) => {
    if (seen.has(person.id)) return false;
    seen.add(person.id); rows.push({ person, relation, depth }); return true;
  };
  const spouses = (p: Person, depth: number) =>
    findSpouses(p.id, d.families, d.persons).forEach(s => add(s.spouse, `Spouse of ${fullName(p)}`, depth));
  const down = (p: Person, depth: number) =>
    findChildren(p.id, d.families, d.familyChildren, d.persons).forEach(c => {
      if (add(c, `Child of ${fullName(p)}`, depth)) { spouses(c, depth); down(c, depth + 1); }
    });
  const me = d.persons.find(p => p.id === id);
  if (!me) return rows;
  findParents(id, d.families, d.familyChildren, d.persons).forEach(p => add(p, p.sex === 'F' ? 'Mother' : 'Father', 0));
  add(me, 'Selected person', 1); spouses(me, 1); down(me, 2);
  findSiblings(id, d.families, d.familyChildren, d.persons).forEach(s => { add(s, 'Sibling', 1); spouses(s, 1); });
  return rows;
}

export function subset(rows: Row[], d: Data): Data {
  const ids = new Set(rows.map(r => r.person.id));
  const keep = (x: string | null) => x && ids.has(x) ? x : null;
  const familyChildren = d.familyChildren.filter(c => ids.has(c.child_id));
  const families = d.families.map(f => ({ ...f, husband_id: keep(f.husband_id), wife_id: keep(f.wife_id) }))
    .filter(f => f.husband_id || f.wife_id);
  const famIds = new Set(families.map(f => f.id));
  return { persons: rows.map(r => r.person), families, familyChildren: familyChildren.filter(c => famIds.has(c.family_id)) };
}
