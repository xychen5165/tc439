// Invite codes: everyone gets their own code to enter the game, and the code decides
// their name, so nobody can pose as a teammate.
//
// Only a SHA-256 hash of each code is kept here, so reading this file doesn't reveal
// anyone's code. To make a code for someone, run:
//     node scripts/make-invite.mjs "Their name"
// then paste the line it prints into INVITES below, and send them the code privately.
//
// While this version is browser-only, the check runs in the browser. That keeps casual
// visitors out, but codes can't yet be "used up". One-time codes checked by a server come
// with the shared-data (Supabase) step.
export const INVITES = [
  // { name: 'Xin', hash: '…64 hex characters…' },
];

/** Codes are typed by people: ignore case, spaces and dashes. */
export const normalizeCode = (code) => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

export async function hashCode(code) {
  const bytes = new TextEncoder().encode(normalizeCode(code));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Returns { name, hash } for a good code, or null. */
export async function checkInvite(code) {
  if (!normalizeCode(code)) return null;
  const h = await hashCode(code);
  const hit = INVITES.find((i) => i.hash === h);
  return hit ? { name: hit.name, hash: h } : null;
}

/** With no codes set up yet, the game can be tried out without one. */
export const invitesEnabled = () => INVITES.length > 0;

/** Is a saved invite still good? (A code removed from INVITES stops working.) */
export function inviteStillValid(inv) {
  if (!inv) return false;
  if (!invitesEnabled()) return true;
  return !!inv.hash && INVITES.some((i) => i.hash === inv.hash);
}
