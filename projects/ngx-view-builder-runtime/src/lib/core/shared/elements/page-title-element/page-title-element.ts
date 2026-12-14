import { NgClass } from '@angular/common';
import { Component, computed, inject, input, ChangeDetectionStrategy } from '@angular/core';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { NvbIcon } from '../../components/nvb-icon/nvb-icon';
import { PageTitleModel } from '../../models/elements/page-title.model';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { ElementActionService } from '../../services/element-action.service';

import { createElementTestId } from '../../utils/element-test-id';
@Component({
  selector: 'page-title-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ElementWrapper, NgClass, DynamicTextPipe, NvbIcon],
  templateUrl: './page-title-element.html',
  styleUrl: './page-title-element.scss',
})
export class PageTitleElement {
  model = input.required<PageTitleModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-page-title', 'page-title');

  private elementActionService = inject(ElementActionService);

  alignClass = computed(() => {
    const align = String(this.model()?.align ?? 'left')
      .trim()
      .toLowerCase();
    if (align === 'center') {
      return 'nvb-page-title--center';
    }
    if (align === 'right') {
      return 'nvb-page-title--right';
    }
    return '';
  });

  headingLevel = computed<'h1' | 'h2' | 'h3' | 'h4'>(() => {
    const level = String(this.model()?.level ?? 'h2')
      .trim()
      .toLowerCase();
    if (level === 'h1' || level === 'h3' || level === 'h4') {
      return level;
    }
    return 'h2';
  });

  iconName = computed(() => String(this.model()?.icon ?? '').trim());

  hasTitle = computed(() => String(this.model()?.title ?? '').trim().length > 0);

  hasSubtitle = computed(() => String(this.model()?.subtitle ?? '').trim().length > 0);

  onTitleClick(event: MouseEvent): void {
    const runtimeContext: Record<string, unknown> = {
      value: this.model().title,
      item: null,
      row: null,
    };
    const elementName = String(this.model().name ?? '').trim();
    if (elementName) {
      runtimeContext[elementName] = this.model().title;
    }
    void this.elementActionService.runActions(
      this.model(),
      this.model().events ?? [],
      'click',
      runtimeContext,
    );
    event.stopPropagation();
  }
}
