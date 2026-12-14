import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnDestroy, inject, input, signal } from '@angular/core';
import { EventService } from '../shared/services/event.service';
import { RuntimeContainerOutlet } from '../runtime/components/runtime-container-outlet/runtime-container-outlet';
import { RuntimeLazyElementOutlet } from '../runtime/components/runtime-lazy-element-outlet/runtime-lazy-element-outlet';
import { ElementTypesEnum } from '../shared/enums/element-types.enum';
import { ElementBaseModel } from '../shared/models/structure/element-base.model';
import { RowModel } from '../shared/models/structure/row.model';
import { StructureService } from '../shared/services/structure.service';

const CONTAINER_TYPES = new Set<string>([
  ElementTypesEnum.PANEL,
  ElementTypesEnum.OBJECT_PANEL,
  ElementTypesEnum.TABS,
  ElementTypesEnum.TABS_PRO,
  ElementTypesEnum.ACCORDION,
  ElementTypesEnum.PROGRESS_FLOW,
  ElementTypesEnum.SPLITTER,
  ElementTypesEnum.DIALOG,
  ElementTypesEnum.EMPTY_BLOCK,
]);

/**
 * Renders a layout subtree the way the runtime does, minus its chrome.
 *
 * A container never renders its own children: it takes a `rowsTemplate` and calls it with
 * the rows it wants, wherever it wants them - once per accordion section, once per
 * splitter pane, once for the active tab. That recursion is the whole reason this
 * component exists, and it is why nesting `<nvb-element>` inside a container cannot work
 * through content projection: the child would have to render before the container decides
 * whether, and how many times, it is rendered at all.
 *
 * `dynamicPanel` and `dynamicTable` are deliberately not container types here. They repeat
 * their children per data row, which needs the row scoped models the runtime builds, so
 * they stay runtime only.
 */
@Component({
  selector: 'nvb-rows',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, RuntimeContainerOutlet, RuntimeLazyElementOutlet],
  template: `
    <ng-template #rowsTemplate let-rows="rows">
      @for (row of rows; track $index) {
        <div class="nvb-rows__row">
          @for (column of row.columns; track column.elementRef) {
            @let element = getElement(column.elementRef);
            @if (element) {
              <div class="nvb-rows__column" [style.display]="element.hidden ? 'none' : null">
                @if (isContainer(element.type)) {
                  <runtime-container-outlet
                    [model]="element"
                    [column]="column"
                    [rowsTemplate]="rowsTemplate"
                    [projectedContext]="{ rows: column.rows, parentElement: element }"
                  />
                } @else {
                  <runtime-lazy-element-outlet [model]="element" />
                }
              </div>
            }
          }
        </div>
      }
    </ng-template>

    <ng-container *ngTemplateOutlet="rowsTemplate; context: { rows: rows() }" />
  `,
  styles: `
    :host {
      display: block;
    }

    .nvb-rows__row {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      gap: var(--nvb-row-gap, 8px);
      width: 100%;
    }

    .nvb-rows__column {
      flex: 1 1 auto;
      min-width: 0;
    }
  `,
})
export class NvbRows implements OnDestroy {
  rows = input.required<RowModel[]>();

  private readonly structureService = inject(StructureService);

  private readonly eventService = inject(EventService);

  private readonly propertyVersion = signal(0);

  private readonly onPropertyChangedHandler = (): void => {
    this.propertyVersion.update((version) => version + 1);
  };

  constructor() {
    this.eventService.afterPropertyChanged.add(this.onPropertyChangedHandler);
  }

  ngOnDestroy(): void {
    this.eventService.afterPropertyChanged.remove(this.onPropertyChangedHandler);
  }

  /**
   * Always re-read from the map, never cache. After an expression writes a property the
   * engine calls `refreshElementReferenceAcrossStructures`, which replaces the instance
   * with a clone - a held reference would show the state as it was at that write and
   * never update again.
   */
  protected getElement(name: string | null | undefined): ElementBaseModel | null {
    this.propertyVersion();
    const normalized = String(name ?? '').trim();
    if (!normalized) {
      return null;
    }
    // Keyed by data path, which for an element inside an object panel is not its name.
    return (
      (this.structureService.flatModelMap[normalized] as ElementBaseModel) ??
      this.structureService.getPreviewElement(normalized) ??
      null
    );
  }

  protected isContainer(type: string | null | undefined): boolean {
    return CONTAINER_TYPES.has(String(type ?? '').trim());
  }
}
