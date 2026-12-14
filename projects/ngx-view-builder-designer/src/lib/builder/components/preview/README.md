# Preview

Sis folderis laiko builder preview shell.

## Failai

- `preview.ts`
  pagrindine preview komponento logika: puslapiu rodymas, validacijos issue fokusas, device mode, runtime preview valdymas
- `preview.types.ts`
  preview-only kontraktai: viewport settings, runtime preview settings, issue entry ir page lookup tipai
- `preview.constants.ts`
  preview UI konstantos, pvz. device icon SVG
- `preview.html`
  template
- `preview.scss`
  stiliai

## Taisykle

Nauji preview kontraktai ir literal type neturi buti dedami atgal i `preview.ts`.
Jei tai ne komponento elgsena, kelk i `preview.types.ts` arba `preview.constants.ts`.
