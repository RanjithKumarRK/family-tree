import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { clearEditableCache, loadEditableIds } from '../lib/permissions';
import type { Role } from '../lib/types';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  role: Role;
  ownPersonId: string | null;
  editableIds: Set<string>;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshRole: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<Role>('user');
  const [ownPersonId, setOwnPersonId] = useState<string | null>(null);
  const [editableIds, setEditableIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  async function loadUserMeta() {
    const { data: auth } = await supabase.auth.getSession();
    const [roleRes, personRes, editable] = await Promise.all([
      supabase.from('user_roles').select('role').eq('user_id', auth.session?.user.id ?? '00000000-0000-0000-0000-000000000000').maybeSingle(),
      supabase.rpc('get_my_person_id'),
      loadEditableIds(),
    ]);
    setRole(((roleRes.data as { role?: Role } | null)?.role ?? 'user') as Role);
    setOwnPersonId((personRes.data as string | null) ?? null);
    setEditableIds(editable);
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      if (data.session) await loadUserMeta();
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange(async (_e, s) => {
      setSession(s);
      if (s) { clearEditableCache(); await loadUserMeta(); }
      else { setRole('user'); setOwnPersonId(null); setEditableIds(new Set()); }
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function signOut() { await supabase.auth.signOut(); clearEditableCache(); }
  async function refreshRole() { await loadUserMeta(); }

  return (
    <AuthContext.Provider value={{ session, user: session?.user ?? null, role, ownPersonId, editableIds, loading, signOut, refreshRole }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
