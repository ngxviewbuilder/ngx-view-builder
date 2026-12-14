import { Injectable, computed, inject, signal } from '@angular/core';
import {
  CreatorStructureService,
  ElementFocusService,
  EventService,
  HeaderTabEnum,
  NgxViewBuilderApiService,
} from '@ngxviewbuilder/designer';
import {
  IViewLogicGraph,
  NvbPluginI18n,
  analyzeViewLogic,
} from '@ngxviewbuilder/plugin-shared';

export const NGX_VIEW_BUILDER_LOGIC_MAP_TAB_ID = 'logicMap';

/**
 * The logic graph of the view the builder has open, kept current as the view changes.
 * Shared by the tab and the AI plugin, so an AI client and the person look at the same
 * picture, and an AI client can point the person at a field.
 */
@Injectable({ providedIn: 'root' })
export class LogicMapState {
  private readonly structureService = inject(CreatorStructureService);

  private readonly api = inject(NgxViewBuilderApiService);

  private readonly eventService = inject(EventService);

  private readonly elementFocus = inject(ElementFocusService);

  private readonly i18n = inject(NvbPluginI18n);

  private readonly revision = signal(0);

  private refreshScheduled = false;

  /** The node the person (or an AI client) picked on the map. */
  readonly selectedId = signal<string | null>(null);

  readonly graph = computed<IViewLogicGraph>(() => {
    this.revision();
    return analyzeViewLogic(this.structureService.getStructure() ?? {}, {
      externalNames: this.externalNames(),
      // The sentences follow the builder's language; switching it redraws them.
      translate: this.i18n.t,
    });
  });

  constructor() {
    this.api.onStructureChanged.add(() => this.scheduleRefresh());
    this.eventService.afterPropertyChanged.add(() => this.scheduleRefresh());
  }

  refresh(): void {
    this.revision.update((value) => value + 1);
  }

  /** Opens the logic map with one field selected. */
  show(nodeId: string): void {
    this.refresh();
    this.selectedId.set(nodeId);
    this.api.switchToTab(NGX_VIEW_BUILDER_LOGIC_MAP_TAB_ID);
  }

  /** Back to the canvas with the element selected, so its properties are one click away. */
  openInBuilder(path: string): void {
    this.api.switchToTab(HeaderTabEnum.EDITOR);
    setTimeout(() => {
      const model = this.api.getElementModel(path) ?? this.api.getElementModel(path.split('.').pop() as string);
      if (model) {
        this.elementFocus.setFocus(model);
      }
    }, 60);
  }

  /** Bursts of property changes (a paste, an AI batch) analyse the view once. */
  private scheduleRefresh(): void {
    if (this.refreshScheduled) {
      return;
    }
    this.refreshScheduled = true;
    setTimeout(() => {
      this.refreshScheduled = false;
      this.refresh();
    }, 150);
  }

  private externalNames(): string[] {
    try {
      return [
        ...this.api.getRuntimeVariableDefinitions().map((item) => String(item?.name ?? '')),
        ...Object.keys(this.api.getRuntimeVariableContext() ?? {}),
      ].filter(Boolean);
    } catch {
      return [];
    }
  }
}
