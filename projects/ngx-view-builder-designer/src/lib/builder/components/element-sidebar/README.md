# Element Sidebar

Sis komponentas rodo builder bibliotekos medi, sablonus ir kopijas.

## Failai

- `element-sidebar.ts`
  sidebar logika: medzio formavimas, saved template/copy valdymas, drag start payload
- `element-sidebar.types.ts`
  sidebar tree ir saugomu library item kontraktai
- `element-sidebar.constants.ts`
  session storage key ir runtime skip key konstantos
- `element-sidebar.html`
  template
- `element-sidebar.scss`
  stiliai

## Kur pradeti

- jei neveikia library tree: `element-sidebar.types.ts` ir tada `element-sidebar.ts`
- jei problema su session storage / copies / templates: `element-sidebar.constants.ts` ir tada `element-sidebar.ts`
