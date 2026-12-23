import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { loadAllData, findRoots, buildTreeFromDb } from '../lib/api';
import TreeView from '../components/TreeView';
import type { TreeNode } from '../lib/types';

export default function TreePage() {
  const { rootId } = useParams<{ rootId?: string }>();
  const [tree, setTree] = useState<TreeNode | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const data = await loadAllData();
        if (data.persons.length === 0) { setError('No family data. An admin needs to import the GEDCOM file first.'); return; }
        let rid = rootId;
        if (!rid) { const roots = findRoots(data.persons, data.familyChildren); rid = roots[0]?.id; }
        if (!rid) { setError('No root person found.'); return; }
        const t = buildTreeFromDb(data.persons, data.families, data.familyChildren, rid);
        if (!t) { setError('Could not build tree from that person.'); return; }
        setTree(t);
      } catch (e: any) { setError(e.message ?? 'Failed to load'); }
    })();
  }, [rootId]);

  if (error) return <div className="card">{error}</div>;
  if (!tree) return <div>Loading tree...</div>;

  return (
    <div>
      <h1 className="page-title">🌳 Family Tree</h1>
      <TreeView root={tree} />
    </div>
  );
}
