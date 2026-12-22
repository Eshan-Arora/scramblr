// Keys are always physical Speffz directions, even with custom display letters.
export type CommCard = { preferred: string; due: number; level: number };
export const emptyComm: CommCard = { preferred: '', due: 0, level: 0 };

const pieces = ['AER', 'BQN', 'DIF', 'VKP', 'UGL', 'XSH', 'WOT'];
export function validCommChange(key: string, action: string, p: Record<string, unknown>) {
  if (key.length !== 2 || ![...key].every(l => pieces.some(piece => piece.includes(l)))
    || pieces.some(piece => piece.includes(key[0]) && piece.includes(key[1]))) return false;
  if (action !== 'edit' && action !== 'create') return false;
  if (!Object.keys(p).every(k => Object.hasOwn(emptyComm, k))) return false;
  const choice = typeof p.preferred === 'string' && /^[URFDLBMESurfdlbxyz2' ,\[\]:]{0,96}$/.test(p.preferred);
  const progress = typeof p.level === 'number' && Number.isInteger(p.level) && p.level >= 0 && p.level <= 7
    && typeof p.due === 'number' && Number.isSafeInteger(p.due) && p.due >= 0;
  return action === 'create' ? choice && progress
    : (choice || !('preferred' in p)) && (progress || (!('level' in p) && !('due' in p) && choice));
}
