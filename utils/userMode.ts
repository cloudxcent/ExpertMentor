import { doc, setDoc } from 'firebase/firestore';
import { auth, db } from '../config/firebase';

/**
 * A person can seek advice ("client"), offer it ("expert"), or both — like
 * Airbnb guests/hosts or Fiverr buyers/sellers. The profile stores:
 *   - roles:      what the person signed up for, e.g. ['client', 'expert']
 *   - activeMode: which side of the app they are using right now
 *   - userType:   'expert' if they are an expert at all (keeps them listed in
 *                 expert search), otherwise 'client'
 * Older profiles only have userType; the helpers below treat those as a single role.
 */
export type Mode = 'client' | 'expert';

interface ModeFields {
  userType?: string;
  roles?: string[];
  activeMode?: string;
}

export function rolesOf(p: ModeFields | null | undefined): Mode[] {
  const roles = (p?.roles || []).filter((r): r is Mode => r === 'client' || r === 'expert');
  if (roles.length) return roles;
  return [p?.userType === 'expert' ? 'expert' : 'client'];
}

/** Which side of the app to show. */
export function viewModeOf(p: ModeFields | null | undefined): Mode {
  const roles = rolesOf(p);
  if (p?.activeMode === 'client' || p?.activeMode === 'expert') {
    if (roles.includes(p.activeMode)) return p.activeMode;
  }
  return roles.includes('expert') && roles.length === 1 ? 'expert' : roles[0];
}

export const isDualRole = (p: ModeFields | null | undefined) => rolesOf(p).length === 2;

export const modeLabel = (m: Mode) => (m === 'expert' ? 'Expert mode' : 'Advice mode');

/** Fields to save for a role choice (used at sign-up and when adding a role later). */
export function roleFields(roles: Mode[], activeMode: Mode) {
  return {
    roles,
    activeMode,
    userType: roles.includes('expert') ? 'expert' : 'client',
  };
}

/** Switches the signed-in user to the other side of the app. */
export async function switchMode(mode: Mode): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  await setDoc(doc(db, 'profiles', uid), { activeMode: mode }, { merge: true });
}

/** An expert who also wants to book experts: no extra details needed, so add the role and switch. */
export async function addClientRole(currentRoles: Mode[]): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  const roles: Mode[] = Array.from(new Set<Mode>([...currentRoles, 'client']));
  await setDoc(doc(db, 'profiles', uid), roleFields(roles, 'client'), { merge: true });
}
