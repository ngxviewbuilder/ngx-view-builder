import { Component, inject, input, ChangeDetectionStrategy } from '@angular/core';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { IframeModel } from '../../models/elements/iframe.model';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';
import { MarkupSecurityService } from '../../services/markup-security.service';

import { createElementTestId } from '../../utils/element-test-id';
@Component({
  selector: 'iframe-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ElementWrapper, DynamicTextPipe, UiTranslatePipe],
  templateUrl: './iframe-element.html',
  styleUrl: './iframe-element.scss',
})
export class IframeElement {
  model = input.required<IframeModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-iframe', 'iframe');

  private markupSecurityService = inject(MarkupSecurityService);

  resolveIframeSrc(url: string): string | null {
    return this.markupSecurityService.sanitizeIframeUrl(url);
  }
}
