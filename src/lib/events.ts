export function pieceOrbit(id: string) {
  if (id === '333-corners') return 'CORNERS';
  if (id === '333-edges') return 'EDGES';
}

export const events = [
  ['222', '2×2'], ['333', '3×3'], ['444', '4×4'], ['555', '5×5'], ['666', '6×6'], ['777', '7×7'],
  ['333bf', '3×3 Blindfolded', '3bld bld'], ['333fm', '3×3 Fewest Moves', 'fmc'],
  ['333oh', '3×3 One-Handed', 'oh'], ['clock', 'Clock'], ['minx', 'Megaminx'],
  ['pyram', 'Pyraminx'], ['skewb', 'Skewb'], ['sq1', 'Square-1', 'square1'],
  ['444bf', '4×4 Blindfolded', '4bld'], ['555bf', '5×5 Blindfolded', '5bld'],
  ['fto', 'FTO', 'face turning octahedron face-turning octahedron'],
  ['333-corners', '3×3 Corners Only'], ['333-edges', '3×3 Edges Only'],
].map(([id, label, aliases = '']) => ({ id, label, search: (label + ' ' + id + ' ' + aliases).toLowerCase().replaceAll('×', 'x') }));

export const defaultEvent = events.find(event => event.id === '333')!;
export const timerEvents = events.filter(event => event.id !== '333fm');

export function savedEvent(page: string) {
  try {
    const id = localStorage.getItem('scramblr.event.' + page);
    const available = page === 'timer' ? timerEvents : events;
    return available.find(event => event.id === id) ?? defaultEvent;
  } catch { return defaultEvent; }
}
