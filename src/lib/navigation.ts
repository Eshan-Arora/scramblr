import { fuzzySearch } from './search';

export type Page = 'scramble' | 'time' | 'positions' | 'colors' | 'settings';
export const pages: { id: Page; label: string }[] = [
  { id: 'time', label: 'Time' },
  { id: 'scramble', label: 'Scramble' },
  { id: 'positions', label: 'Positions' },
  { id: 'colors', label: 'Colors' },
  { id: 'settings', label: 'Settings' },
];
export function searchPages(query: string) {
  return fuzzySearch(pages, query, page =>
    page.id === 'positions' || page.id === 'colors' ? `blind training ${page.label}` : page.label);
}
