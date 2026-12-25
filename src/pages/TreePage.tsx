import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import GenerationFilter, { generationTree, foldedIn, familyIds } from '../components/GenerationFilter';
import { useAuth } from '../context/AuthContext';
import { loadAllData, findRoots, findParents, findSpouses, buildTreeFromDb, buildFamilyView } from '../lib/api';
import TreeView from '../components/TreeView';
import type { TreeNode, Person } from '../lib/types';

export default function TreePage() {
  const { rootId } = useParams<{ rootId?: string }>();
  const [tree, setTree] = useState<TreeNode | null>(null);
  const [error, setError] = useState('');
  const [pick, setPick] = useState<{ gen: number; ids: string[] }>({ gen: 0, ids: [] });
  const [main, setMain] = useState<TreeNode | null>(null);
  const [showGen, setShowGen] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const { session, ownPersonId, role } = useAuth();

  useEffect(() => {
    (async () => {
      try {
        const data = await loadAllData();
        if (data.persons.length === 0) { setError('No family data. An admin needs to import the GEDCOM file first.'); return; }
        let rid = rootId;
        let target = rootId ?? ownPersonId ?? null;
        if (!rid && ownPersonId) {
          // climb from me to my oldest ancestor, father's side first
          let cur: string = ownPersonId;
          const seen = new Set<string>();
          while (!seen.has(cur)) {
            seen.add(cur);
            const up: Person[] = findParents(cur, data.families, data.familyChildren, data.persons);
            const next: Person | undefined = up.find(x => x.sex === 'M') ?? up[0];
            if (next) { cur = next.id; continue; }
            // no parents: follow a married-in person to the spouse's side
            const mate: { spouse: Person } | undefined = findSpouses(cur, data.families, data.persons)
              .find(m => findParents(m.spouse.id, data.families, data.familyChildren, data.persons).length > 0);
            if (!mate) break;
            cur = mate.spouse.id;
          }
          rid = cur;
        }
        if (!rid) {
          // the top person is the root with the largest tree
          const size = (n: TreeNode): number => n.children.reduce((sum, c) => sum + size(c), 1);
          const sizes = findRoots(data.persons, data.familyChildren).map(r => {
            const tr = buildTreeFromDb(data.persons, data.families, data.familyChildren, r.id);
            return { id: r.id, n: tr ? size(tr) : 0 };
          }).sort((a, b) => b.n - a.n);
          rid = sizes[0]?.id;
        }
        setFocus(target ?? rid ?? null);
        // generations are counted from the top of the largest tree
        const roots = findRoots(data.persons, data.familyChildren)
          .map(r => buildTreeFromDb(data.persons, data.families, data.familyChildren, r.id))
          .filter((x): x is TreeNode => !!x);
        const count = (n: TreeNode): number => n.children.reduce((s, c) => s + count(c), 1);
        setMain(roots.sort((a, b) => count(b) - count(a))[0] ?? null);
        if (!rid) { setError('No root person found.'); return; }
        const t = (rootId ? buildFamilyView(data.persons, data.families, data.familyChildren, rootId)
          : buildTreeFromDb(data.persons, data.families, data.familyChildren, rid!));
        if (!t) { setError('Could not build tree from that person.'); return; }
        setTree(t);
      } catch (e: any) { setError(e.message ?? 'Failed to load'); }
    })();
  }, [rootId, ownPersonId]);

  const actions = (
    <div className="action-row">
      {session && <>
      {(role === 'admin' || role === 'super_admin') && <Link to="/add-person" className="btn sm">➕ Add person</Link>}
      {ownPersonId ? <Link to="/link-parents" className="btn sm success">👨‍👩‍👧 My family</Link>
        : <Link to="/add-me" className="btn sm success">👤 Add me</Link>}
      </>}
      {!rootId && main && <button type="button" className={`btn sm ${showGen || pick.gen ? '' : 'secondary'}`} onClick={() => setShowGen(!showGen)}>
        🔎 Generation view{pick.gen ? ` (${pick.gen})` : ''} {showGen ? '▲' : '▼'}
      </button>}
    </div>
  );
  if (error) return <div className="card">{error}{actions}</div>;
  if (!tree) return <div>Loading tree...</div>;

  return (
    <div>
      <h1 className="page-title">🌳 Family Tree</h1>
      {actions}
      {!rootId && main && <div style={{ display: showGen ? 'block' : 'none' }}>
        <GenerationFilter root={main} gen={pick.gen} picked={pick.ids} onChange={(gen, ids) => setPick({ gen, ids })} />
      </div>}
      <div ref={el => { if (el && pick.ids.length) el.scrollIntoView({ block: 'start' }); }} key={`${pick.gen}-${pick.ids.join()}`}>
        {!rootId && main && pick.gen > 0
          // only the chosen families (or the whole generation), folded so that + opens more
          ? <TreeView root={generationTree(main, pick.gen, pick.ids)} initialCollapsed={foldedIn(main, pick.gen, pick.ids)}
              focusId={pick.ids[0] ?? null} highlight={familyIds(main, pick.ids)} />
          : <TreeView root={tree} focusId={focus} />}
      </div>
    </div>
  );
}
