# Builder Services

This folder contains builder-only orchestration and editing state.

## Main editing flow

1. `NgxViewBuilderBuilder` loads a structure and attaches `NgxViewBuilderBuilderAdapterService`.
2. `CreatorRendererService` converts structure JSON into the builder working model.
3. `CreatorStructureService` keeps the editable structure and flat lookups.
4. `ElementsService`, `ModelService` and `PropertiesService` define what can be created and edited.
5. `HistoryService`, drag-and-drop services and focus helpers manage the editing UX.

## Service map

- `ngx-view-builder-builder-adapter.service.ts`
  Bridge from public/shared APIs into builder internals. This is what `NgxViewBuilderApiService` talks to when it needs builder-specific behavior.
- `creator-renderer.service.ts`
  Converts plain structure JSON into builder models and pushes updates back into preview/runtime flows.
- `creator-structure.service.ts`
  Builder-owned editable structure store and flat lookup map.
- `elements.service.ts`
  Registry of available builder elements and element groups shown in the sidebar/library.
- `model.service.ts`
  Maps element types to model classes used when builder materializes elements.
- `properties.service.ts`
  Registry and merge point for editable property definitions.
- `property-value-normalizer.service.ts`
  Normalizes raw property editor values before they are written into models.
- `history.service.ts`
  Undo/redo stack and snapshot management.
- `drag-and-drop.service.ts`
  Handles drag/drop state, target calculation and move/create operations.
- `drag-and-drop.types.ts`
  Helper contracts for drop transfer payloads, element locations and prepared insert structures.
- `drag-auto-scroll.service.ts`
  Scroll helper used during drag-and-drop near viewport edges.
- `element-focus.service.ts`
  Tracks selected/focused element state and restores focus where needed.
- `code-editor-dock.service.ts`
  State holder for docked code editor sessions.
- `builder-plugin-context.service.ts`
  Shares builder-only plugin context with plugin tabs/components.

## When adding new builder functionality

- New element type:
  update `elements.service.ts`, `model.service.ts` and `properties.service.ts`.
- New property editor behavior:
  start with `properties.service.ts` and `property-value-normalizer.service.ts`.
- New builder UI interaction:
  start with `event.service.ts` in shared and then wire the builder-specific service here.
