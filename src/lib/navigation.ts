import { fuzzySearch } from './search';

export type Page = 'scramble' | 'time' | 'positions' | 'colors' | 'letter-pairs' | 'settings';
export const pages: { id: Page; label: string }[] = [
  { id: 'time', label: 'Time' },
  { id: 'scramble', label: 'Scramble' },
  { id: 'positions', label: 'Positions' },
  { id: 'colors', label: 'Colors' },
  { id: 'letter-pairs', label: 'Letter Pairs' },
  { id: 'settings', label: 'Settings' },
];
export function searchPages(query: string) {
  return fuzzySearch(pages, query, page =>
    page.id === 'positions' || page.id === 'colors' || page.id === 'letter-pairs' ? `blind training ${page.label}` : page.label);
}
