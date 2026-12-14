import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  TemplateRef,
  untracked,
} from '@angular/core';
import { ElementActionService } from '../../../shared/services/element-action.service';
import { IElementActionConfig } from '../../../shared/interfaces/element/element-action.interface';
import { NgStyle, NgTemplateOutlet } from '@angular/common';
import { PageElementModel } from '../../../shared/models/structure/page-element.model';
import { RowModel } from '../../../shared/models/structure/row.model';
import { DynamicTextPipe } from '../../../shared/pipes/dynamic-text.pipe';
import { UiTranslatePipe } from '../../../shared/pipes/ui-translate.pipe';
import { NVB_ELEMENT_IDENTITY_HOST } from '../../../shared/components/element-wrapper/element-identity-host';
import { markForCheckOnPropertyChange } from '../../../shared/utils/mark-for-check-on-property-change';

@Component({
  selector: 'runtime-page-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgStyle, NgTemplateOutlet, DynamicTextPipe, UiTranslatePipe],
  templateUrl: './runtime-page-element.html',
  styleUrl: './runtime-page-element.scss',

  host: { ...NVB_ELEMENT_IDENTITY_HOST },
})
export class RuntimePageElement {
  model = input<PageElementModel | null>(null);

  private readonly propertyChangeRefresh = markForCheckOnPropertyChange(() => this.model());
  pageRows = input<RowModel[] | null>(null);
  pageIsEmpty = input<boolean>(false);
  isMobileView = input<boolean>(false);
  rowsTemplate = input<TemplateRef<any> | null>(null);
  projectedContext = input<Record<string, unknown> | null>(null);

  private readonly elementActionService = inject(ElementActionService);

  private lastLoadedPage: PageElementModel | null = null;

  constructor() {
    // Pages are not wrapped in an element wrapper, which is what runs every other
    // element's load triggers, so the page runs its own each time it is shown.
    effect(() => {
      const page = this.model();
      untracked(() => {
        if (!page || page === this.lastLoadedPage) {
          return;
        }
        this.lastLoadedPage = page;
        void this.runLoadLifecycle(page);
      });
    });
  }

  private async runLoadLifecycle(page: PageElementModel): Promise<void> {
    const actions = (page as { events?: IElementActionConfig[] }).events;
    if (!Array.isArray(actions) || actions.length === 0) {
      return;
    }
    await this.elementActionService.runActions(page, actions, 'beforeLoad');
    await this.elementActionService.runActions(page, actions, 'onLoad');
    queueMicrotask(() => {
      void this.elementActionService.runActions(page, actions, 'afterLoad');
    });
  }

  pageStyle = computed<Record<string, string | null>>(() => {
    const basePadding = this.normalizeCssSize(String(this.model()?.['pagePadding'] ?? '').trim());
    const backgroundColor = String(this.model()?.['pageBackgroundColor'] ?? '').trim() || null;
    return {
      padding: basePadding,
      'background-color': backgroundColor,
    };
  });

  private normalizeCssSize(value: string): string | null {
    if (!value) {
      return null;
    }
    if (/^-?\d+(\.\d+)?$/.test(value)) {
      return `${value}px`;
    }
    return value;
  }
}
