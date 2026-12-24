import { useState } from 'react';
import type { TreeNode } from '../lib/types';

export function levelsOf(root: TreeNode) {
  const levels: { node: TreeNode; parent?: TreeNode }[][] = [];
  const walk = (node: TreeNode, depth: number, parent?: TreeNode) => {
    (levels[depth] ??= []).push({ node, parent });
    node.children.forEach(c => walk(c, depth + 1, node));
  };
  walk(root, 0);
  return levels.map(l => l.filter(x => x.node.spouses.length || x.node.children.length)).filter(l => l.length);
}

const title = (n: TreeNode) => [n.person, ...n.spouses].map(p => p.given_name).join(' & ');

// chosen families with their parents above and their children (with spouses) below
export function generationTree(root: TreeNode, gen: number, picked: string[]): TreeNode {
  const units = levelsOf(root)[gen - 1].filter(u => !picked.length || picked.includes(u.node.id));
  const tops = new Map<string, TreeNode>();
  for (const { node, parent } of units) {
    const family = node;
    if (!parent) { tops.set(node.id, family); continue; }
    const top = tops.get(parent.id) ?? { ...parent, children: [] };
    top.children.push(family);
    tops.set(parent.id, top);
  }
  const list = [...tops.values()];
  if (list.length === 1) return list[0];
  const id = `__all${gen}-${picked.join()}`; // hidden holder for several separate families
  return { id, person: { ...root.person, id }, spouses: [], children: list };
}

export default function GenerationFilter({ root, gen, picked, onChange }:
  { root: TreeNode; gen: number; picked: string[]; onChange: (gen: number, picked: string[]) => void }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string[]>(picked);
  const levels = levelsOf(root);
  const units = gen ? levels[gen - 1].filter(u => title(u.node).toLowerCase().includes(q.trim().toLowerCase())) : [];
  return (
    <div className="card">
      <label>Generation</label>
      <select value={gen} onChange={e => { setQ(''); setDraft([]); setOpen(false); onChange(+e.target.value, []); }}>
        <option value={0}>Full tree</option>
        {levels.map((_, i) => <option key={i} value={i + 1}>Generation {i + 1}</option>)}
      </select>
      {gen > 0 && <>
        <button type="button" className="btn sm secondary" onClick={() => { setDraft(picked); setOpen(!open); }}>
          {open ? '▲ Close' : picked.length ? '✏️ Edit selection' : '▼ Choose family'}
        </button>
        {picked.length > 0 && <button type="button" className="btn sm secondary" onClick={() => { setDraft([]); setOpen(false); onChange(gen, []); }}>Clear</button>}
      </>}
      {gen > 0 && !open && picked.length > 0 && <div>
        {levels[gen - 1].filter(u => picked.includes(u.node.id)).map(({ node }) => (
          <button type="button" key={node.id} className="btn sm secondary"
            onClick={() => { const rest = picked.filter(x => x !== node.id); setDraft(rest); onChange(gen, rest); }}>
            {title(node)} ✕
          </button>
        ))}
      </div>}
      {gen > 0 && open && <div>
        <input placeholder="Search family" value={q} onChange={e => setQ(e.target.value)} />
        <button type="button" className="btn success" disabled={!draft.length && !picked.length}
          onClick={() => { setOpen(false); setQ(''); onChange(gen, draft); }}>🔍 Show</button>
        <div style={{ maxHeight: 220, overflowY: 'auto' }}>
          {[...units].sort((a, b) => Number(picked.includes(b.node.id)) - Number(picked.includes(a.node.id))).map(({ node }) => (
            <label key={node.id} className="row" style={{ display: 'block' }}>
              <input type="checkbox" style={{ width: 'auto', marginRight: 8 }} checked={draft.includes(node.id)}
                onChange={e => setDraft(e.target.checked ? [...draft, node.id] : draft.filter(x => x !== node.id))} />
              {title(node)}
            </label>
          ))}
        </div>
      </div>}
    </div>
  );
}

export function foldedIn(root: TreeNode, gen: number, picked: string[]): string[] {
  const ids: string[] = [];
  const walk = (n: TreeNode) => { if (n.children.length) ids.push(n.id); n.children.forEach(walk); };
  levelsOf(root)[gen - 1].filter(u => !picked.length || picked.includes(u.node.id)).forEach(u => u.node.children.forEach(walk));
  return ids;
}

// the chosen people and their husbands or wives
export function familyIds(root: TreeNode, picked: string[]): string[] {
  return levelsOf(root).flat().filter(u => picked.includes(u.node.id))
    .flatMap(u => [u.node.id, ...u.node.spouses.map(s => s.id)]);
}
