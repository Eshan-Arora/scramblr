import { fuzzySearch } from './search';

export type Page = 'scramble' | 'time' | 'positions' | 'colors' | 'settings';
export const pages: { id: Page; label: string }[] = [
  { id: 'scramble', label: 'Scramble' },
  { id: 'time', label: 'Time' },
  { id: 'positions', label: 'Positions' },
  { id: 'colors', label: 'Colors' },
  { id: 'settings', label: 'Settings' },
];
export function searchPages(query: string) {
  return fuzzySearch(pages, query, page =>
    page.id === 'positions' || page.id === 'colors' ? `blind ${page.label}` : page.label);
}
