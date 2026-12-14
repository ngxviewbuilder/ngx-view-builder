import { IStructure } from '@ngxviewbuilder/runtime';

// Dialog structure for the /filler/new child route. Rendered by
// FillerNewPageComponent, activated inside the parent /filler page's
// routerOutlet element (el3, see demo-config.ts DEFAULT_DEMO_STRUCTURE).
// renderMode: 'dialog' makes the whole page render as a modal overlay
// instead of inline content. Kept hardcoded here (rather than builder-edited
// like the /filler list page) since there's no separate /builder route for it.
export const FILLER_NEW_STRUCTURE: IStructure = {
  settings: {
    language: 'en',
    renderMode: 'dialog',
    dialogTitle: 'New item',
    dialogWidth: '480',
    dialogShowCloseButton: true,
    dialogCloseEvents: [{ trigger: 'click', type: 'navigate', navigateTo: '/filler' }],
  },
  pages: [
    {
      name: 'pageFillerNew',
      rows: [
        { columns: [{ elementRef: 'itemName' }] },
        { columns: [{ elementRef: 'itemOwner' }] },
        { columns: [{ elementRef: 'saveButton' }] },
      ],
    },
  ],
  elements: {
    pageFillerNew: {
      name: 'pageFillerNew',
      label: 'New item',
      type: 'page',
    },
    itemName: {
      name: 'itemName',
      label: 'Name',
      type: 'text',
      required: true,
      placeholder: 'Item name',
    },
    itemOwner: {
      name: 'itemOwner',
      label: 'Owner',
      type: 'text',
      placeholder: 'Owner name',
    },
    saveButton: {
      name: 'saveButton',
      label: 'Save',
      type: 'button',
      events: [{ trigger: 'click', type: 'navigate', label: 'Save', navigateTo: '/filler' }],
    },
  },
  localization: {
    defaultLanguage: 'en',
    languages: ['en'],
  },
} as unknown as IStructure;

export function cloneFillerJson<T>(value: T): T {
  try {
    if (typeof structuredClone === 'function') return structuredClone(value);
  } catch {}
  return JSON.parse(JSON.stringify(value)) as T;
}
