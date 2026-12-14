# Element Models

Siame kataloge laikomi built-in elementu modeliai ir su jais susije kontraktai.

## Ka cia laikyti

- `*.model.ts`
  elemento modelio klase su default reiksmemis, normalizacija ir metodais
- `*.types.ts`
  to elemento interface, union type ir kiti kontraktai

Tikslas:

- modelio klaseje palikti elgsena;
- tipus laikyti atskirai, kad failai butu lengviau skaitomi ir importuojami.

## Pavyzdziai

- `tabs.model.ts` + `tabs.types.ts`
- `splitter.model.ts` + `splitter.types.ts`
- `progress-flow.model.ts` + `progress-flow.types.ts`
- `file-upload.model.ts` + `file-upload.types.ts`

## Skaitymo taisykle

Jei nori suprasti:

- kokie laukai leidziami elementui: ziurek i `*.types.ts`
- kaip tie laukai normalizuojami ir naudojami: ziurek i `*.model.ts`
