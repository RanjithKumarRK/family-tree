import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { canApprove, canManageRoles } from '../lib/permissions';
import Language from './Language';
import SearchBar from './SearchBar';

export default function Layout() {
  const { user, role, ownPersonId, signOut } = useAuth();
  const go = useNavigate();
  useEffect(() => {
    if (!user) return;
    const key = `asked-claim-${user.id}`;
    supabase.from('persons').select('id').eq('user_id', user.id).limit(1).then(({ data, error }) => {
      if (error || data?.length || localStorage.getItem(key) || role === 'admin' || role === 'super_admin') return;
      localStorage.setItem(key, '1');
      go('/add-me');
    });
  }, [user?.id, role]);
  const location = useLocation();
  const navigate = useNavigate();
  const [pendingCount, setPendingCount] = useState(0);
  const [myPendingCount, setMyPendingCount] = useState(0);
  const isLoggedIn = !!user;

  async function loadCounts() {
    if (!user) return;
    if (canApprove(role)) {
      const { count } = await supabase.from('change_requests').select('*', { count: 'exact', head: true }).eq('status', 'pending');
      setPendingCount(count ?? 0);
    }
    const { count: mine } = await supabase.from('change_requests').select('*', { count: 'exact', head: true })
      .eq('requested_by', user.id).in('status', ['pending', 'declined']);
    setMyPendingCount(mine ?? 0);
  }

  useEffect(() => {
    loadCounts();
    const t = setInterval(loadCounts, 30000);
    return () => clearInterval(t);
  }, [location.pathname, role, user?.id]);

  async function handleSignOut() { await signOut(); navigate('/login'); }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand"><span>🌳</span><span className="brand-title">Family Tree</span></div>
        <SearchBar />
        <div className="header-user">
          <Language />
          {isLoggedIn && canApprove(role) && pendingCount > 0 && (
            <Link to="/change-requests" className="badge admin">{pendingCount}</Link>
          )}
          {isLoggedIn && myPendingCount > 0 && (
            <Link to="/home" className="badge">{myPendingCount}</Link>
          )}
          {isLoggedIn ? (
            <>
              <span style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.7)' }}>{user?.email}</span>
              <button onClick={handleSignOut}>Sign out</button>
            </>
          ) : (
            <Link to="/login" className="btn sm" style={{ background: '#3b82f6' }}>Sign in</Link>
          )}
        </div>
      </header>
      <div className="app-body">
        <nav className="sidebar">
          <NavLink to="/tree" className={({isActive}) => `nav-link ${isActive ? 'active' : ''}`}>🌳 Tree</NavLink>
          {isLoggedIn && (
            <>
              <NavLink to="/home" className={({isActive}) => `nav-link ${isActive ? 'active' : ''}`}>🏠 Home</NavLink>
              {!ownPersonId && <NavLink to="/add-me" className={({isActive}) => `nav-link ${isActive ? 'active' : ''}`}>👤 Add me</NavLink>}
              {ownPersonId && <NavLink to={`/person/${ownPersonId}`} className={({isActive}) => `nav-link ${isActive ? 'active' : ''}`}>👤 My profile</NavLink>}
              <NavLink to="/reports" className={({isActive}) => `nav-link ${isActive ? 'active' : ''}`}>📊 Reports</NavLink>
              {canApprove(role) && (
                <NavLink to="/change-requests" className={({isActive}) => `nav-link ${isActive ? 'active' : ''}`}>
                  ✅ Approvals{pendingCount > 0 && <span className="badge admin" style={{ marginLeft: 6 }}>{pendingCount}</span>}
                </NavLink>
              )}
              <NavLink to="/settings" className={({isActive}) => `nav-link ${isActive ? 'active' : ''}`}>⚙️ Settings</NavLink>
              {canManageRoles(role) && <NavLink to="/import" className={({isActive}) => `nav-link ${isActive ? 'active' : ''}`}>📥 Import</NavLink>}
            </>
          )}
        </nav>
        <main className="main-content"><Outlet /></main>
      </div>
    </div>
  );
}
