import { useEffect, useState } from 'react';
import { loadAllData, findRoots, findChildren } from '../lib/api';
import type { Person, Family, FamilyChild } from '../lib/types';

export default function ReportsPage() {
  const [data, setData] = useState<{ persons: Person[]; families: Family[]; familyChildren: FamilyChild[] } | null>(null);
  const [selectedRoot, setSelectedRoot] = useState<string>('');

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

  function exportGedcom() {
    const lines: string[] = [];
    lines.push('0 HEAD', '1 GEDC', '2 VERS 5.5.1', '2 FORM LINEAGE-LINKED', '1 CHAR UTF-8', '1 SOUR Family Tree App');
    lines.push('1 DATE ' + new Date().toISOString().slice(0, 10).toUpperCase());
    data!.persons.forEach(p => {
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
    data!.families.forEach(f => {
      lines.push(`0 @${f.id}@ FAM`);
      if (f.husband_id) lines.push(`1 HUSB @${f.husband_id}@`);
      if (f.wife_id) lines.push(`1 WIFE @${f.wife_id}@`);
      data!.familyChildren.filter(fc => fc.family_id === f.id).forEach(fc => lines.push(`1 CHIL @${fc.child_id}@`));
    });
    lines.push('0 TRLR');
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'family-tree-export.ged'; a.click();
    URL.revokeObjectURL(url);
  }

  function exportCsv() {
    const rows = [['id', 'given_name', 'surname', 'sex', 'birth_date', 'birth_place', 'death_date', 'death_place']];
    data!.persons.forEach(p => rows.push([p.id, p.given_name, p.surname, p.sex, p.birth_date ?? '', p.birth_place ?? '', p.death_date ?? '', p.death_place ?? '']));
    const csv = rows.map(r => r.map(v => `"${(v ?? '').toString().replace(/"/g, '""')}"`).join(',')).join('\n');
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
        <select value={selectedRoot} onChange={e => setSelectedRoot(e.target.value)}>
          {data.persons.map(p => <option key={p.id} value={p.id}>{p.given_name} {p.surname}</option>)}
        </select>
      </div>
      <div className="card">
        <h3>Generation summary</h3>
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
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" onClick={exportGedcom}>📄 Export GEDCOM</button>
          <button className="btn secondary" onClick={exportCsv}>📊 Export CSV</button>
          <button className="btn secondary" onClick={() => window.print()}>🖨️ Print / Save PDF</button>
        </div>
      </div>
    </div>
  );
}
