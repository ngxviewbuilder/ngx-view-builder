import {
  Component,
  effect,
  inject,
  input,
  signal,
  TemplateRef,
  Type,
  ChangeDetectionStrategy,
} from '@angular/core';
import { NgComponentOutlet } from '@angular/common';
import { ColumnModel } from '../../../shared/models/structure/column.model';
import { RowModel } from '../../../shared/models/structure/row.model';
import { ElementBaseModel } from '../../../shared/models/structure/element-base.model';
import { RuntimeRenderSettingsService } from '../../services/runtime-render-settings.service';
import { RuntimePageElement } from '../runtime-page-element/runtime-page-element';
import { RuntimePanelElement } from '../runtime-panel-element/runtime-panel-element';
import { RuntimeDynamicPanel } from '../runtime-dynamic-panel/runtime-dynamic-panel';
import { TabsElement } from '../../../shared/elements/tabs-element/tabs-element';
import { AccordionElement } from '../../../shared/elements/accordion-element/accordion-element';
import { ProgressFlowElement } from '../../../shared/elements/progress-flow-element/progress-flow-element';
import { SplitterElement } from '../../../shared/elements/splitter-element/splitter-element';
import { DialogElement } from '../../../shared/elements/dialog-element/dialog-element';
import { EmptyBlockElement } from '../../../shared/elements/empty-block-element/empty-block-element';

@Component({
  selector: 'runtime-container-outlet',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgComponentOutlet],
  templateUrl: './runtime-container-outlet.html',
  styleUrl: './runtime-container-outlet.scss',

})
export class RuntimeContainerOutlet {
  model = input.required<ElementBaseModel>();
  column = input<ColumnModel | null>(null);
  pageRows = input<RowModel[] | null>(null);
  pageIsEmpty = input<boolean>(false);
  isMobileView = input<boolean>(false);
  rowsTemplate = input<TemplateRef<any> | null>(null);
  projectedContext = input<Record<string, unknown> | null>(null);

  protected readonly componentType = signal<Type<any> | null>(null);
  protected readonly componentInputs = signal<Record<string, unknown>>({});

  private readonly loadedComponents = new Map<string, Type<any> | null>();
  private readonly pendingLoads = new Map<string, Promise<Type<any> | null>>();
  private readonly runtimeRenderSettingsService = inject(RuntimeRenderSettingsService);

  constructor() {
    effect(() => {
      const model = this.model();
      const type = String(model?.type ?? '').trim();
      if (!type) {
        this.componentType.set(null);
        this.componentInputs.set({});
        return;
      }

      const useLazyRendering = this.runtimeRenderSettingsService.isLazyElementRenderingEnabled();
      if (!useLazyRendering) {
        const eagerComponent = EAGER_CONTAINER_COMPONENTS[type] ?? null;
        this.loadedComponents.set(type, eagerComponent);
        this.componentInputs.set(this.buildInputs(type));
        this.componentType.set(eagerComponent);
        return;
      }

      void this.resolveLazyComponent(type, model);
    });

    effect(() => {
      const type = String(this.model()?.type ?? '').trim();
      if (!type || !this.componentType()) {
        return;
      }
      this.componentInputs.set(this.buildInputs(type));
    });
  }

  private async resolveLazyComponent(type: string, model: ElementBaseModel): Promise<void> {
    const component = await this.loadComponent(type);
    if (this.model() !== model) {
      return;
    }
    this.componentInputs.set(this.buildInputs(type));
    this.componentType.set(component);
  }

  private buildInputs(type: string): Record<string, unknown> {
    const model = this.model();
    switch (type) {
      case 'page':
        return {
          model,
          pageRows: this.pageRows(),
          pageIsEmpty: this.pageIsEmpty(),
          isMobileView: this.isMobileView(),
          rowsTemplate: this.rowsTemplate(),
          projectedContext: this.projectedContext(),
        };
      case 'panel':
        return {
          model,
          column: this.column(),
          isMobileView: this.isMobileView(),
          hasContent: Array.isArray(this.column()?.rows) && this.column()!.rows.length > 0,
          rowsTemplate: this.rowsTemplate(),
          projectedContext: this.projectedContext(),
        };
      case 'tabs':
      case 'tabsPro':
      case 'accordion':
      case 'progressFlow':
      case 'emptyBlock':
        return {
          model,
          column: this.column(),
          isMobileView: this.isMobileView(),
          rowsTemplate: this.rowsTemplate(),
          templateContext: this.projectedContext(),
        };
      case 'splitter':
      case 'dialog':
        return {
          model,
          column: this.column(),
          isMobileView: this.isMobileView(),
          rowsTemplate: this.rowsTemplate(),
          templateContext: this.projectedContext(),
        };
      case 'dynamicPanel':
      case 'objectPanel':
        return {
          model,
          column: this.column(),
          isMobileView: this.isMobileView(),
        };
      default:
        return {
          model,
          column: this.column(),
          isMobileView: this.isMobileView(),
        };
    }
  }

  private async loadComponent(type: string): Promise<Type<any> | null> {
    const cached = this.loadedComponents.get(type);
    if (cached !== undefined) {
      return cached;
    }
    const pending = this.pendingLoads.get(type);
    if (pending) {
      return await pending;
    }
    const loader = CONTAINER_COMPONENT_LOADERS[type];
    if (!loader) {
      this.loadedComponents.set(type, null);
      return null;
    }
    const loadPromise = loader()
      .then((component) => {
        this.loadedComponents.set(type, component);
        this.pendingLoads.delete(type);
        return component;
      })
      .catch((error): Type<any> | null => {
        this.pendingLoads.delete(type);
        console.error(
          `[RuntimeContainerOutlet] Failed to load container component for "${type}".`,
          error,
        );
        return null;
      });
    this.pendingLoads.set(type, loadPromise);
    return await loadPromise;
  }
}

const EAGER_CONTAINER_COMPONENTS: Record<string, Type<any> | null> = {
  page: RuntimePageElement,
  panel: RuntimePanelElement,
  // One template instance answering into an object: the dynamic panel in object mode.
  objectPanel: RuntimeDynamicPanel,
  dynamicPanel: RuntimeDynamicPanel,
  tabs: TabsElement,
  tabsPro: TabsElement,
  accordion: AccordionElement,
  progressFlow: ProgressFlowElement,
  splitter: SplitterElement,
  dialog: DialogElement,
  emptyBlock: EmptyBlockElement,
};

const CONTAINER_COMPONENT_LOADERS: Record<string, () => Promise<Type<any> | null>> = {
  page: () =>
    import('../runtime-page-element/runtime-page-element').then((m) => m.RuntimePageElement),
  panel: () =>
    import('../runtime-panel-element/runtime-panel-element').then((m) => m.RuntimePanelElement),
  objectPanel: () =>
    import('../runtime-dynamic-panel/runtime-dynamic-panel').then((m) => m.RuntimeDynamicPanel),
  dynamicPanel: () =>
    import('../runtime-dynamic-panel/runtime-dynamic-panel').then((m) => m.RuntimeDynamicPanel),
  tabs: () =>
    import('../../../shared/elements/tabs-element/tabs-element').then((m) => m.TabsElement),
  tabsPro: () =>
    import('../../../shared/elements/tabs-element/tabs-element').then((m) => m.TabsElement),
  accordion: () =>
    import('../../../shared/elements/accordion-element/accordion-element').then(
      (m) => m.AccordionElement,
    ),
  progressFlow: () =>
    import('../../../shared/elements/progress-flow-element/progress-flow-element').then(
      (m) => m.ProgressFlowElement,
    ),
  splitter: () =>
    import('../../../shared/elements/splitter-element/splitter-element').then(
      (m) => m.SplitterElement,
    ),
  dialog: () =>
    import('../../../shared/elements/dialog-element/dialog-element').then((m) => m.DialogElement),
  emptyBlock: () =>
    import('../../../shared/elements/empty-block-element/empty-block-element').then(
      (m) => m.EmptyBlockElement,
    ),
};
