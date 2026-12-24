export type Role = 'super_admin' | 'admin' | 'user';

export interface Person {
  id: string;
  given_name: string;
  surname: string;
  sex: 'M' | 'F' | 'U';
  birth_date: string | null;
  birth_place: string | null;
  death_date: string | null;
  death_place: string | null;
  is_living: boolean;
  notes: string | null;
  photo_url: string | null;
  user_id: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Family {
  id: string;
  husband_id: string | null;
  wife_id: string | null;
  marriage_date: string | null;
  marriage_place: string | null;
  marriage_status: string | null;
  notes: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface FamilyChild {
  family_id: string;
  child_id: string;
  child_order: number;
}

export interface ChangeRequest {
  id: string;
  requested_by: string;
  target_type: 'person' | 'family' | 'relationship';
  target_id: string | null;
  operation: 'create' | 'update' | 'delete' | 'claim';
  payload: Record<string, any>;
  summary: string | null;
  status: 'pending' | 'approved' | 'declined';
  reviewed_by: string | null;
  reviewed_at: string | null;
  decline_reason: string | null;
  created_at: string;
}

export type EditPermission = 'direct' | 'approval' | 'none';

export interface TreeNode {
  id: string;
  person: Person;
  spouses: Person[];
  notes?: Record<string, string>; // replaces the label above a partner's card
  otherId?: string; // the child's other parent
  children: TreeNode[];
}
