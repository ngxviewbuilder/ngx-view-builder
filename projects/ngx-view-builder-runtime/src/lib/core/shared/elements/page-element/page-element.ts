import {
  Component,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { ElementFocusService } from '../../services/element-focus.service';
import { ElementHoverService } from '../../services/element-hover.service';
import { EventService } from '../../services/event.service';
import { NgClass, NgStyle } from '@angular/common';
import { PageElementModel } from '../../models/structure/page-element.model';
import { DragAndDropService } from '../../services/drag-and-drop.service';
import { RowModel } from '../../models/structure/row.model';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { buildFocusKey } from '../../utils/focus-key';
import { isMobileViewport as isMobileViewportWidth } from '../../utils/viewport-breakpoints';
import { NVB_ELEMENT_IDENTITY_HOST } from '../../components/element-wrapper/element-identity-host';
import { NvbIcon } from '../../components/nvb-icon/nvb-icon';

import { createElementTestId } from '../../utils/element-test-id';
@Component({
  selector: 'page-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgClass, NgStyle, UiTranslatePipe, DynamicTextPipe, NvbIcon],
  templateUrl: './page-element.html',
  styleUrl: './page-element.scss',

  host: { ...NVB_ELEMENT_IDENTITY_HOST },
})
export class PageElement implements OnInit, OnDestroy {
  private readonly elementHoverService = inject(ElementHoverService);

  model = input<PageElementModel>();


  /** Test ids for this element, namespaced by its data path or name. */

  protected readonly tid = createElementTestId(this.model, 'nvb-page', 'page');

  pageRows = input<RowModel[]>(null);

  pageIsEmpty = input<boolean>(false);

  isEditor = input<boolean>(true);

  isMobileView = input<boolean>(false);

  focusedElementName = signal<string>(null);

  hoveredElementKey = this.elementHoverService.hoveredElementKey;

  hoveredElementName: string = null;
  private readonly onElementFocusHandler = (event: { payload?: unknown }): void => {
    this.focusedElementName.set(this.resolveFocusKey(event.payload));
  };

  constructor(
    private elementFocusService: ElementFocusService,
    private eventService: EventService,
    private dragAndDropService: DragAndDropService,
  ) {}

  ngOnInit(): void {
    this.eventService.onElementFocus.add(this.onElementFocusHandler);
  }
  ngOnDestroy(): void {
    this.eventService.onElementFocus.remove(this.onElementFocusHandler);
  }

  onFocus(name: string): void {
    if (!this.isEditor()) return;
    this.elementFocusService.setFocus(this.model());
    this.focusedElementName.set(this.resolveFocusKey(this.model()));
  }
  resolveFocusKey(target: unknown): string {
    return buildFocusKey(target);
  }

  isSelected(): boolean {
    return this.isEditor() && this.focusedElementName() === this.resolveFocusKey(this.model());
  }

  onChromeMouseDown(event: MouseEvent): void {
    event.stopPropagation();
  }

  /** Same quick actions as an element's: the builder copies or removes the page. */
  requestPageAction(action: 'duplicate' | 'delete', event: MouseEvent): void {
    event.stopPropagation();
    const pageName = String(this.model()?.name ?? '').trim();
    if (pageName) {
      this.eventService.onPageActionRequested.fire({ payload: { action, pageName } });
    }
  }

  onMouseOver(event: MouseEvent): void {
    if (!this.isEditor()) {
      return;
    }
    const target = event.target as Element | null;
    if (target?.closest('column')) {
      return;
    }
    this.elementHoverService.setHover(this.model());
  }

  onMouseLeave(): void {
    this.elementHoverService.clearHover(this.model());
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.hoveredElementName = this.model().uuid;
  }

  onDragLeav(event: DragEvent): void {
    event.preventDefault();
    this.hoveredElementName = null;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragAndDropService.onRowDrop(event, null, 0, this.pageRows(), 'top');
    this.hoveredElementName = null;
  }

  pageStyle(): Record<string, string | null> {
    const basePadding = this.normalizeCssSize(String(this.model()?.['pagePadding'] ?? '').trim());
    const mobilePadding = this.normalizeCssSize(
      String(this.model()?.['mobilePadding'] ?? '').trim(),
    );
    const shouldUseMobilePadding = this.isMobileView() || this.isRealMobileViewport();
    const resolvedPadding = shouldUseMobilePadding ? mobilePadding || basePadding : basePadding;
    const backgroundColor = String(this.model()?.['pageBackgroundColor'] ?? '').trim() || null;
    return {
      padding: resolvedPadding,
      'background-color': backgroundColor,
    };
  }

  private normalizeCssSize(value: string): string | null {
    if (!value) {
      return null;
    }
    if (/^-?\d+(\.\d+)?$/.test(value)) {
      return `${value}px`;
    }
    return value;
  }

  private isRealMobileViewport(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return isMobileViewportWidth();
  }
}
