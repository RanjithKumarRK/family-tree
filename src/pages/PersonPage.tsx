import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { canEditPerson, clearEditableCache } from '../lib/permissions';
import { loadAllData, findParents, findSiblings, findSpouses, findChildren, submitChangeRequest, deletePersonDirect } from '../lib/api';
import type { Person, Family, FamilyChild } from '../lib/types';

function PersonLink({ p }: { p: Person }) {
  return (
    <Link to={`/person/${p.id}`} className="person-link">
      <span className={p.sex === 'M' ? 'sex-m' : p.sex === 'F' ? 'sex-f' : ''}>
        {p.sex === 'M' ? '♂' : p.sex === 'F' ? '♀' : '·'}
      </span>
      {p.given_name} {p.surname}
      {p.birth_date && <span style={{ color: '#94a3b8', fontSize: '0.8rem', marginLeft: 6 }}>({p.birth_date})</span>}
    </Link>
  );
}

export default function PersonPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { role, ownPersonId, editableIds, user } = useAuth();
  const [person, setPerson] = useState<Person | null>(null);
  const [data, setData] = useState<{ persons: Person[]; families: Family[]; familyChildren: FamilyChild[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data: p } = await supabase.from('persons').select('*').eq('id', id).single();
      setPerson(p as Person);
      setData(await loadAllData());
    })();
  }, [id]);

  if (!person || !data) return <div>Loading...</div>;

  const parents = findParents(person.id, data.families, data.familyChildren, data.persons);
  const siblings = findSiblings(person.id, data.families, data.familyChildren, data.persons);
  const spouses = findSpouses(person.id, data.families, data.persons);
  const children = findChildren(person.id, data.families, data.familyChildren, data.persons);
  const perm = canEditPerson(person.id, ownPersonId, editableIds, role);
  const canClaim = !person.user_id && !ownPersonId && !!user;

  async function handleDelete() {
    if (!person) return;
    const m = `Delete "${person.given_name} ${person.surname}"?\n\nThis person is:\n- Spouse of ${spouses.length} partner(s)\n- Parent of ${children.length} child(ren)\n- Child of ${parents.length} parent(s)\n\nDescendants stay in the tree. Type DELETE to confirm:`;
    if (prompt(m) !== 'DELETE') return;
    setBusy(true);
    const { error } = await deletePersonDirect(person.id);
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    navigate('/tree');
  }

  async function handleProposeDelete() {
    if (!person) return;
    if (!confirm(`Propose deletion of "${person.given_name} ${person.surname}"?`)) return;
    setBusy(true);
    const { error } = await submitChangeRequest({ operation: 'delete', targetType: 'person', targetId: person.id, payload: { id: person.id }, summary: `Delete person: ${person.given_name} ${person.surname}` });
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    setMsg('Submitted for admin approval');
  }

  async function handleClaim() {
    if (!person) return;
    if (!confirm(`Claim "${person.given_name} ${person.surname}" as yourself?`)) return;
    setBusy(true);
    const { error } = await submitChangeRequest({ operation: 'claim', targetType: 'person', targetId: person.id, payload: { person_id: person.id }, summary: `Claim: ${person.given_name} ${person.surname} is me` });
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    setMsg('Claim submitted for admin approval');
  }

  return (
    <div>
      <div className="person-header">
        {person.photo_url && <img src={person.photo_url} alt="" className="person-photo" />}
        <div>
          <h1>{person.given_name} {person.surname}</h1>
          <div className="sex-tag">
            {person.sex === 'M' ? 'Male' : person.sex === 'F' ? 'Female' : 'Unknown sex'}
            {!person.is_living && ' · deceased'}{person.user_id && ' · claimed'}
          </div>
        </div>
      </div>
      {user && (
        <div className="action-row">
          {perm === 'direct' && (
            <>
              <Link to={`/person/${person.id}/edit`} className="btn">✏️ Edit</Link>
              <Link to={`/person/${person.id}/add-relative`} className="btn secondary">➕ Add relative</Link>
              <button className="btn danger" onClick={handleDelete} disabled={busy}>🗑️ Delete</button>
            </>
          )}
          {perm === 'approval' && (
            <>
              <Link to={`/person/${person.id}/edit?propose=1`} className="btn">📝 Propose edit</Link>
              <Link to={`/person/${person.id}/add-relative`} className="btn secondary">➕ Propose add relative</Link>
              <button className="btn secondary" onClick={handleProposeDelete} disabled={busy}>🗑️ Propose delete</button>
            </>
          )}
          {canClaim && <button className="btn success" onClick={handleClaim} disabled={busy}>👤 This is me</button>}
          <Link to={`/tree/${person.id}`} className="btn secondary">🌳 View as tree root</Link>
        </div>
      )}
      {msg && <div className="card" style={{ background: '#dcfce7', borderColor: '#16a34a' }}>{msg}</div>}
      {(person.birth_date || person.birth_place || person.death_date || person.death_place || person.notes) && (
        <div className="detail-section">
          <h3>Life</h3>
          <div className="detail-grid">
            {person.birth_date && <><dt>Born</dt><dd>{person.birth_date}</dd></>}
            {person.birth_place && <><dt>Birth place</dt><dd>{person.birth_place}</dd></>}
            {person.death_date && <><dt>Died</dt><dd>{person.death_date}</dd></>}
            {person.death_place && <><dt>Death place</dt><dd>{person.death_place}</dd></>}
            {person.notes && <><dt>Notes</dt><dd>{person.notes}</dd></>}
          </div>
        </div>
      )}
      {parents.length > 0 && (
        <div className="detail-section">
          <h3>Parents</h3>
          {parents.map(p => <PersonLink key={p.id} p={p} />)}
        </div>
      )}
      {siblings.length > 0 && (
        <div className="detail-section">
          <h3>Siblings ({siblings.length})</h3>
          {siblings.map(p => <PersonLink key={p.id} p={p} />)}
        </div>
      )}
      {spouses.length > 0 && (
        <div className="detail-section">
          <h3>Spouse{spouses.length > 1 ? 's' : ''} ({spouses.length})</h3>
          {spouses.map(({ spouse, family }) => (
            <div key={family.id}>
              <PersonLink p={spouse} />
              {family.marriage_date && <div style={{ fontSize: '0.8rem', color: '#64748b', padding: '0 10px' }}>Married {family.marriage_date}{family.marriage_place && `, ${family.marriage_place}`}</div>}
            </div>
          ))}
        </div>
      )}
      {children.length > 0 && (
        <div className="detail-section">
          <h3>Children ({children.length})</h3>
          {children.map(p => <PersonLink key={p.id} p={p} />)}
        </div>
      )}
      {parents.length === 0 && siblings.length === 0 && spouses.length === 0 && children.length === 0 && (
        <div className="card">No family links recorded yet.</div>
      )}
    </div>
  );
}
