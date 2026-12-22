import { fuzzySearch } from './search.ts';

export type Page = 'scramble' | 'time' | 'positions' | 'colors' | 'letter-pairs' | 'three-style' | 'settings';
export type PageLink = { id: Page; label: string };
export const pages: PageLink[] = [
  { id: 'time', label: 'Time' },
  { id: 'scramble', label: 'Scramble' },
  { id: 'positions', label: 'Positions' },
  { id: 'colors', label: 'Colors' },
  { id: 'letter-pairs', label: 'Letter Pairs' },
  { id: 'three-style', label: '3-Style' },
  { id: 'settings', label: 'Settings' },
];
export function availablePages(threeStyle: boolean) {
  return pages.filter(page => threeStyle || page.id !== 'three-style');
}
export function searchPages(query: string, pages: PageLink[] = availablePages(false)) {
  return fuzzySearch(pages, query, page =>
    page.id === 'three-style' ? 'blind training 3-style corners commutators' :
    page.id === 'positions' || page.id === 'colors' || page.id === 'letter-pairs' ? `blind training ${page.label}` : page.label);
}
