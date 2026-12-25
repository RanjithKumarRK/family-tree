import PersonSelect, { fullName } from '../components/PersonSelect';
import { familyOf, subset, generationsOf, Row } from '../lib/family';
import { findParents, findSpouses } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useEffect, useState } from 'react';
import { loadAllData, findRoots, findChildren } from '../lib/api';
import type { Person, Family, FamilyChild } from '../lib/types';

export default function ReportsPage() {
  const [data, setData] = useState<{ persons: Person[]; families: Family[]; familyChildren: FamilyChild[] } | null>(null);
  const [selectedRoot, setSelectedRoot] = useState<string>('');
  const [exportId, setExportId] = useState<string>('');
  const { ownPersonId, role } = useAuth();
  useEffect(() => { if (ownPersonId) setExportId(ownPersonId); }, [ownPersonId]);

  useEffect(() => {
    loadAllData().then(d => {
      setData(d);
      const roots = findRoots(d.persons, d.familyChildren);
      setSelectedRoot(roots[0]?.id ?? '');
    });
  }, []);

  if (!data) return <div>Loading...</div>;
  const personMap = new Map(data.persons.map(p => [p.id, p]));

  const depthMap = new Map<string, number>();
  const queue: [string, number][] = selectedRoot ? [[selectedRoot, 0]] : [];
  while (queue.length) {
    const [id, depth] = queue.shift()!;
    if (depthMap.has(id)) continue;
    depthMap.set(id, depth);
    findChildren(id, data.families, data.familyChildren, data.persons).forEach(c => queue.push([c.id, depth + 1]));
  }
  const generations: Record<number, Person[]> = {};
  depthMap.forEach((depth, id) => {
    if (!generations[depth]) generations[depth] = [];
    const p = personMap.get(id); if (p) generations[depth].push(p);
  });

  const descendants: { person: Person; depth: number }[] = [];
  const visited = new Set<string>();
  function walk(id: string, depth: number) {
    if (visited.has(id)) return;
    visited.add(id);
    const p = personMap.get(id); if (p) descendants.push({ person: p, depth });
    findChildren(id, data!.families, data!.familyChildren, data!.persons).forEach(c => walk(c.id, depth + 1));
  }
  if (selectedRoot) walk(selectedRoot, 0);

  const rows = exportId ? familyOf(exportId, data) : [];
  const out = exportId ? subset(rows, data) : data;
  const gen = generationsOf(out);
  const sheet: Row[] = exportId ? rows : [...data.persons].sort((a, b) => gen.get(a.id)! - gen.get(b.id)!)
    .map(person => ({ person, relation: '', depth: gen.get(person.id)! }));
  const namesOf = (list: Person[]) => list.map(x => fullName(x)).join('; ');
  const details = (p: Person) => ({
    spouse: namesOf(findSpouses(p.id, out.families, out.persons).map(x => x.spouse)),
    parents: namesOf(findParents(p.id, out.families, out.familyChildren, out.persons)),
  });

  function exportGedcom() {
    const lines: string[] = [];
    lines.push('0 HEAD', '1 GEDC', '2 VERS 5.5.1', '2 FORM LINEAGE-LINKED', '1 CHAR UTF-8', '1 SOUR Family Tree App');
    lines.push('1 DATE ' + new Date().toISOString().slice(0, 10).toUpperCase());
    out.persons.forEach(p => {
      lines.push(`0 @${p.id}@ INDI`, `1 NAME ${p.given_name} /${p.surname}/`, `1 SEX ${p.sex}`);
      if (p.birth_date || p.birth_place) {
        lines.push('1 BIRT');
        if (p.birth_date) lines.push(`2 DATE ${p.birth_date}`);
        if (p.birth_place) lines.push(`2 PLAC ${p.birth_place}`);
      }
      if (!p.is_living) lines.push('1 DEAT Y');
      if (p.death_date) lines.push(`2 DATE ${p.death_date}`);
      if (p.death_place) lines.push(`2 PLAC ${p.death_place}`);
    });
    out.families.forEach(f => {
      lines.push(`0 @${f.id}@ FAM`);
      if (f.husband_id) lines.push(`1 HUSB @${f.husband_id}@`);
      if (f.wife_id) lines.push(`1 WIFE @${f.wife_id}@`);
      out.familyChildren.filter(fc => fc.family_id === f.id).forEach(fc => lines.push(`1 CHIL @${fc.child_id}@`));
    });
    lines.push('0 TRLR');
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'family-tree-export.ged'; a.click();
    URL.revokeObjectURL(url);
  }

  function exportCsv() {
    const table = [['Generation', 'Relation', 'Name', 'Spouse', 'Parents', 'Gender', 'Born', 'Birth place', 'Died']];
    sheet.forEach(({ person: p, relation, depth }) => table.push([String(depth + 1), relation, fullName(p), details(p).spouse,
      details(p).parents, p.sex === 'M' ? 'Male' : p.sex === 'F' ? 'Female' : 'Unknown', p.birth_date ?? '', p.birth_place ?? '', p.death_date ?? '']));
    const csv = table.map(r => r.map(v => `"${(v ?? '').toString().replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'family-tree.csv'; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <h1 className="page-title">📊 Reports</h1>
      <div className="card">
        <h3>Select root person</h3>
        <PersonSelect data={data} value={selectedRoot} onChange={setSelectedRoot} />
      </div>
      <div className="card">
        <h3>Generation summary</h3>
        <small>Counts only the chosen root person and descendants, not everyone in the tree.</small>
        {Object.entries(generations).sort(([a], [b]) => +a - +b).map(([depth, people]) => (
          <div key={depth} style={{ marginBottom: 8 }}><strong>Generation {+depth + 1}</strong> — {people.length} people</div>
        ))}
      </div>
      <div className="card">
        <h3>Descendant report ({descendants.length} people)</h3>
        {descendants.slice(0, 100).map(d => (
          <div key={d.person.id} style={{ paddingLeft: d.depth * 16, marginBottom: 4, fontSize: '0.9rem' }}>
            {'└'.repeat(Math.min(d.depth, 3))} {d.person.given_name} {d.person.surname}
            {d.person.birth_date && <span style={{ color: '#94a3b8' }}> ({d.person.birth_date})</span>}
          </div>
        ))}
        {descendants.length > 100 && <div style={{ color: '#94a3b8', fontStyle: 'italic' }}>... and {descendants.length - 100} more</div>}
      </div>
      <div className="card">
        <h3>Export</h3>
        <label>Whose family? (leave empty for the whole tree)</label>
        <PersonSelect data={data} value={exportId} onChange={setExportId} />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {role === 'super_admin' && <button className="btn" onClick={exportGedcom}>📄 Export GEDCOM</button>}
          <button className="btn secondary" onClick={exportCsv}>📊 Export CSV</button>
          <button className="btn secondary" onClick={() => window.print()}>🖨️ Print / Save PDF</button>
        </div>
      </div>
      <div className="print-sheet">
        <h2>{exportId ? `Family of ${fullName(data.persons.find(p => p.id === exportId))}` : 'Family tree'}</h2>
        {sheet.map(({ person: p, relation, depth }) => (
          <div key={p.id} style={{ marginLeft: depth * 16, marginBottom: 6 }}>
            <strong>{fullName(p)}</strong> {relation && <em>({relation})</em>}
            <div>{[p.birth_date && `Born ${p.birth_date}`, p.birth_place, p.death_date && `Died ${p.death_date}`,
              details(p).spouse && `Spouse: ${details(p).spouse}`, details(p).parents && `Parents: ${details(p).parents}`].filter(Boolean).join(' · ')}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
