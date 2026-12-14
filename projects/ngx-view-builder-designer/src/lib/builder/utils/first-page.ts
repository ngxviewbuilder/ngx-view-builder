import { IPage, IStructure } from '@ngxviewbuilder/runtime';

/**
 * The first page of the view, created when there is none yet. Anything that adds content
 * to an empty view (a drop, a click in the library, the start screen) goes through here,
 * so the first page always looks the same.
 */
export function ensureFirstPage(structure: IStructure): IPage {
  if (!Array.isArray(structure.pages)) {
    structure.pages = [];
  }
  if (!structure.elements || typeof structure.elements !== 'object') {
    structure.elements = {};
  }
  if (structure.pages.length > 0) {
    return structure.pages[0];
  }
  const used = new Set(Object.keys(structure.elements));
  let index = 1;
  while (used.has(`page${index}`)) {
    index += 1;
  }
  const page: IPage = { name: `page${index}`, rows: [] };
  structure.pages.push(page);
  structure.elements[page.name] = {
    name: page.name,
    label: 'Page 1',
    type: 'page',
    hideHeader: false,
    removeBackgraund: false,
  } as IStructure['elements'][string];
  return page;
}
