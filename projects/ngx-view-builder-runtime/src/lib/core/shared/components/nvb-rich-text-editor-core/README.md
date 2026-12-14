# Pf Rich Text Editor Core

Cia gyvena pagrindinis rich text editor variklis.

## Failai

- `nvb-rich-text-editor-core.ts`
  editoriaus elgsena: selection handling, format komandos, undo/redo istorija,
  lenteliu komandos, popup valdymas ir HTML/CSS sinchronizacija
- `nvb-rich-text-editor-table.ts`
  lenteliu DOM operacijos: grid matrica is `colspan`/`rowspan`, eiluciu ir stulpeliu
  iterpimas bei salinimas, celiu jungimas ir skaidymas, stulpeliu plociai
- `nvb-rich-text-editor-core.types.ts`
  editoriaus command, select option, lenteles ir istorijos tipu kontraktai
- `nvb-rich-text-editor-core.constants.ts`
  toolbar icon SVG, class map, lenteliu ir specialiu simboliu konstantos
- `nvb-rich-text-editor-core.html`
  template
- `nvb-rich-text-editor-core.scss`
  stiliai

## Skaitymo seka

1. `nvb-rich-text-editor-core.types.ts`
2. `nvb-rich-text-editor-core.constants.ts`
3. `nvb-rich-text-editor-table.ts`
4. `nvb-rich-text-editor-core.ts`

## Pastabos

- Turinio klases (`nvb-rt-table*`, `nvb-rt-task-*`, `nvb-rt-indent-*`) keliauja kartu su
  HTML, todel tos pacios CSS taisykles kartojamos trijose vietose: cia esanciame SCSS,
  designer `html-code-attribute` baziniame CSS ir `custom-html-element` numatytajame CSS.
  Pridedant nauja turinio klase reikia atnaujinti visas tris.
- Undo/redo veikia is savo istorijos, ne `document.execCommand` - visos format komandos
  keicia DOM is kodo, o narsykles undo stack tokiu pakeitimu nemato.
