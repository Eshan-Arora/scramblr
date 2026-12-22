import { colors, opposite, type Color, type Mode } from './cube.ts';
import { isLetterScheme, type LetterScheme } from './letter-scheme.ts';
import { bufferOptions, type BufferSettings } from './buffers.ts';
export const timerUpdates = [
  { value: 'none', label: 'None' }, { value: 'inspection', label: 'Inspection' },
  { value: '0.1', label: '0.1' }, { value: 'actual', label: 'Actual' },
] as const;
export type TimerUpdate = typeof timerUpdates[number]['value'];
export type TimerInput = 'timer' | 'typing';
export type Settings = BufferSettings & { version: 1; threeStyle: boolean; timerInput: TimerInput; inspection: boolean; inspectionDirection: 'up' | 'down'; blindInspection: boolean; timerUpdate: TimerUpdate; top: Color; front: Color; mode: Mode; letterScheme: 'speffz' | 'custom'; customScheme: LetterScheme | null };
export const defaults: Settings = { version: 1, threeStyle: false, timerInput: 'timer', inspection: false, inspectionDirection: 'down', blindInspection: false, timerUpdate: 'actual', top: 'yellow', front: 'blue', mode: 'edges', letterScheme: 'speffz', customScheme: null, hideBuffers: false, edgeBuffer: 'UF', cornerBuffer: 'UFR' };
const key = 'scramblr.settings';
export function readSettings(): Settings {
  try {
    return normalizeSettings(JSON.parse(localStorage.getItem(key) || 'null'));
  } catch { return { ...defaults }; }
}
export function normalizeSettings(s: Partial<Settings> | null): Settings {
    if (!s || s.version !== 1 || !s.top || !s.front || !colors.includes(s.top) || !colors.includes(s.front) || s.top === s.front || opposite[s.top as Color] === s.front) return { ...defaults };
    return {
      threeStyle: s.threeStyle === true,
      timerInput: s.timerInput === 'typing' ? 'typing' : 'timer',
      inspection: s.inspection === true, inspectionDirection: s.inspectionDirection === 'up' ? 'up' : 'down',
      blindInspection: s.blindInspection === true, timerUpdate: timerUpdates.find(option => option.value === s.timerUpdate)?.value ?? 'actual',
      letterScheme: s.letterScheme === 'custom' && isLetterScheme(s.customScheme) ? 'custom' : 'speffz', customScheme: isLetterScheme(s.customScheme) ? s.customScheme : null, hideBuffers: s.hideBuffers === true, edgeBuffer: bufferOptions('edges').some(o => o.value === s.edgeBuffer) ? s.edgeBuffer! : defaults.edgeBuffer, cornerBuffer: bufferOptions('corners').some(o => o.value === s.cornerBuffer) ? s.cornerBuffer! : defaults.cornerBuffer, version: 1, top: s.top, front: s.front, mode: ['edges','corners','mixed'].includes(s.mode ?? '') && s.mode ? s.mode : 'edges' };
}
export function saveSettings(settings: Settings): boolean {
  try { localStorage.setItem(key, JSON.stringify(settings)); return true; } catch { return false; }
}
