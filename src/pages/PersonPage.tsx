import { ask } from '../lib/dialog';
import MarriageDate from '../components/MarriageDate';
import TamilName from '../components/TamilName';
import { avatarOf } from '../lib/avatar';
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
  const year = (v?: string | null) => Number(v?.match(/\d{4}/)?.[0]) || null;
  const born = year(person.birth_date);
  const end = person.is_living ? new Date().getFullYear() : year(person.death_date);
  const age = born && end ? end - born : null;
  const below: Person[][] = [];
  const seen = new Set<string>([person.id]);
  for (let level = children; level.length && below.length < 10;) {
    level.forEach(p => seen.add(p.id));
    level = level.flatMap(p => findChildren(p.id, data.families, data.familyChildren, data.persons)).filter(p => !seen.has(p.id));
    if (level.length) below.push(level);
  }
  const perm = canEditPerson(person.id, ownPersonId, editableIds, role);
  const canClaim = !person.user_id && !ownPersonId && !!user;

  const isAdmin = role === 'admin' || role === 'super_admin';
  const canRemove = !!user && isAdmin;

  async function removeRelative(p: Person, what: string) {
    const label = (x: Person) => `${x.given_name} ${x.surname}`.trim();
    // deleting a wife or husband also deletes the children of that couple
    const partner = ['wife', 'husband', 'spouse'].includes(what);
    const ids = data!.families.filter(f => [f.husband_id, f.wife_id].includes(person!.id) && [f.husband_id, f.wife_id].includes(p.id)).map(f => f.id);
    const kids = partner ? data!.persons.filter(c => data!.familyChildren.some(l => l.child_id === c.id && ids.includes(l.family_id))) : [];
    const all = [p, ...kids];
    const text = `Delete ${what} "${label(p)}"?`
      + (kids.length ? `\n\nThese ${kids.length} children will ALSO be deleted:\n${kids.map(k => '- ' + label(k)).join('\n')}` : '')
      + (all.some(x => x.user_id) ? '\n\nWarning: a login account is linked to someone in this list.' : '')
      + '\n\nThis cannot be undone. Type DELETE to confirm:';
    if (!(await ask(text, 'DELETE', 'Delete'))) return;
    setBusy(true); setMsg('');
    const { error } = await supabase.from('persons').delete().in('id', all.map(x => x.id));
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    setData(await loadAllData());
    setMsg(`Deleted: ${all.map(label).join(', ')}`);
  }

  const editButton = (p: Person) => !!user && canEditPerson(p.id, ownPersonId, editableIds, role) === 'direct' && (
    <Link to={`/person/${p.id}/edit`} className="btn sm secondary">✏️ Edit</Link>
  );

  async function move(at: number, by: number) {
    const ids = spouses.map(s => s.family.id);
    [ids[at], ids[at + by]] = [ids[at + by], ids[at]];
    setBusy(true); setMsg('');
    const { error } = await supabase.rpc('set_spouse_order', { p_person: person!.id, p_families: ids });
    setBusy(false);
    if (error) setMsg(error.message); else setData(await loadAllData());
  }

  async function moveChild(at: number, by: number) {
    const ids = children.map(c => c.id);
    [ids[at], ids[at + by]] = [ids[at + by], ids[at]];
    setBusy(true); setMsg('');
    const { error } = await supabase.rpc('set_child_order', { p_person: person!.id, p_children: ids });
    setBusy(false);
    if (error) setMsg(error.message); else setData(await loadAllData());
  }

  async function unlink(p: Person, what: string) {
    if (!(await ask(`Unlink ${what} "${p.given_name} ${p.surname}"?\n\nOnly the connection is removed. Both people stay in the tree.`, '', 'Unlink'))) return;
    setBusy(true); setMsg('');
    const { error } = await supabase.rpc('unlink_relative', { p_person: person!.id, p_other: p.id });
    setBusy(false);
    if (error) setMsg(error.message); else setData(await loadAllData());
  }

  const removeButton = (p: Person, what: string) => canRemove && (<>
    <button type="button" className="btn sm secondary" disabled={busy} onClick={() => unlink(p, what)}>🔗 Unlink {what}</button>{' '}
    <button className="btn danger sm" disabled={busy} onClick={() => removeRelative(p, what)}>🗑️ Delete person</button>
  </>  );

  async function handleDelete() {
    if (!person) return;
    const m = `Delete "${person.given_name} ${person.surname}"?\n\nThis person is:\n- Spouse of ${spouses.length} partner(s)\n- Parent of ${children.length} child(ren)\n- Child of ${parents.length} parent(s)\n\nDescendants stay in the tree. Type DELETE to confirm:`;
    if (!(await ask(m, 'DELETE', 'Delete'))) return;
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
    const { error } = await supabase.rpc('claim_person', { p_id: person.id });
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    window.location.reload();
  }

  return (
    <div>
      <div className="person-header">
        {<img src={avatarOf(person)} alt="" className="person-photo" />}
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
              {(role === 'admin' || role === 'super_admin' || person.id === ownPersonId) && <Link to={`/family/${person.id}`} className="btn success">👨‍👩‍👧 Add parents / spouse / children</Link>}
              {(role === 'admin' || role === 'super_admin') && <button className="btn danger" onClick={handleDelete} disabled={busy}>🗑️ Delete</button>}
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
      {!user && (
        <div className="action-row">
          <Link to={`/tree/${person.id}`} className="btn secondary">🌳 View as tree root</Link>
        </div>
      )}
      <button type="button" className="btn sm secondary" onClick={() => window.history.back()}>← Back</button>
      <TamilName person={person} />
      {msg && <div className="card" style={{ background: '#dcfce7', borderColor: '#16a34a' }}>{msg}</div>}
      {(age !== null || person.birth_date || person.birth_place || person.death_date || person.death_place || person.notes) && (
        <div className="detail-section">
          <h3>Life</h3>
          <div className="detail-grid">
            {age !== null && <><dt>{person.is_living ? 'Age' : 'Age at death'}</dt><dd>About {age}</dd></>}
            {person.birth_date && <><dt>Born</dt><dd>{person.birth_date}</dd></>}
            {person.birth_place && <><dt>Birth place</dt><dd>{person.birth_place}</dd></>}
            {person.death_date && <><dt>Died</dt><dd>{person.death_date}</dd></>}
            {person.death_place && <><dt>Death place</dt><dd>{person.death_place}</dd></>}
            {person.notes && <><dt>Notes</dt><dd>{person.notes}</dd></>}
          </div>
        </div>
      )}
      {user && (isAdmin || person.id === ownPersonId) && parents.length < 2 && (
        <Link to={`/family/${person.id}`} className="btn success">➕ Add {parents.length === 0 ? 'father / mother' : parents[0].sex === 'M' ? 'mother' : parents[0].sex === 'F' ? 'father' : 'other parent'}</Link>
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
          {siblings.map(p => {
            const their = findParents(p.id, data.families, data.familyChildren, data.persons);
            return (
              <div key={p.id}>
                <PersonLink p={p} />
                <div style={{ fontSize: '0.8rem', color: '#64748b', padding: '0 10px' }}>
                  {their.map(x => `${x.sex === 'M' ? 'Father' : x.sex === 'F' ? 'Mother' : 'Parent'}: ${x.given_name} ${x.surname}`).join(' · ')}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {spouses.length > 0 && (
        <div className="detail-section">
          <h3>Spouse{spouses.length > 1 ? 's' : ''} ({spouses.length})</h3>
          {spouses.map(({ spouse, family }, at) => (
            <div key={family.id}>
              <PersonLink p={spouse} />
              {removeButton(spouse, spouse.sex === 'F' ? 'wife' : spouse.sex === 'M' ? 'husband' : 'spouse')}
              {editButton(spouse)}
              {spouses.length > 1 && !!user && (isAdmin || person.id === ownPersonId) && <div>
                <small>Order {at + 1} </small>
                <button type="button" className="btn sm secondary" disabled={busy || at === 0} onClick={() => move(at, -1)}>▲ Up</button>{' '}
                <button type="button" className="btn sm secondary" disabled={busy || at === spouses.length - 1} onClick={() => move(at, 1)}>▼ Down</button>
              </div>}
              <MarriageDate personId={person.id} spouseId={spouse.id} value={family.marriage_date}
                canEdit={!!user && (role === 'admin' || role === 'super_admin' || person.id === ownPersonId)} />
            </div>
          ))}
        </div>
      )}
      {children.length > 0 && (
        <div className="detail-section">
          <h3>Children ({children.length})</h3>
          {children.map((p, i) => {
            // name the other parent only when there is more than one spouse
            const other = spouses.length > 1 ? findParents(p.id, data.families, data.familyChildren, data.persons).find(x => x.id !== person.id) : undefined;
            return (
              <div key={p.id} className="child-row"><small>{i + 1}.</small> <PersonLink p={p} />
                <span className="child-break" />
                {other && <small> {`${p.sex === 'M' ? 'Son' : p.sex === 'F' ? 'Daughter' : 'Child'} of ${other.given_name} ${other.surname}`}</small>}
                {' '}{editButton(p)}
                {children.length > 1 && !!user && (isAdmin || person.id === ownPersonId) && <>
                  {' '}<button type="button" className="btn sm secondary" aria-label="Move up" disabled={busy || i === 0 || (!!p.birth_date && !!children[i - 1].birth_date)} onClick={() => moveChild(i, -1)}>▲</button>
                  {' '}<button type="button" className="btn sm secondary" aria-label="Move down" disabled={busy || i === children.length - 1 || (!!p.birth_date && !!children[i + 1].birth_date)} onClick={() => moveChild(i, 1)}>▼</button>
                </>}
                {' '}{removeButton(p, p.sex === 'M' ? 'son' : p.sex === 'F' ? 'daughter' : 'child')}
              </div>
            );
          })}
        </div>
      )}
      {below.map((list, i) => (
        <div key={i} className="detail-section">
          <h3>{'Great-'.repeat(i)}{i ? 'grandchildren' : 'Grandchildren'} ({list.length})</h3>
          {list.map(p => (
            <div key={p.id}>
              <PersonLink p={p} />
              <div style={{ fontSize: '0.8rem', color: '#64748b', padding: '0 10px' }}>
                {findParents(p.id, data.families, data.familyChildren, data.persons)
                  .map(x => `${x.sex === 'M' ? 'Father' : x.sex === 'F' ? 'Mother' : 'Parent'}: ${x.given_name} ${x.surname}`).join(' · ')}
              </div>
            </div>
          ))}
        </div>
      ))}
      {parents.length === 0 && siblings.length === 0 && spouses.length === 0 && children.length === 0 && (
        <div className="card">No family links recorded yet.</div>
      )}
    </div>
  );
}
