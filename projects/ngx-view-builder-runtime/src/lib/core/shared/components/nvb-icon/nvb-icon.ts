import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  viewChild,
  ViewEncapsulation,
  ChangeDetectionStrategy,
} from '@angular/core';
import { IconSvgService, isInlineSvgIcon } from '../../services/icon-svg.service';
import { MarkupSecurityService } from '../../services/markup-security.service';

@Component({
  selector: 'nvb-icon',
  imports: [],
  templateUrl: './nvb-icon.html',
  styleUrl: './nvb-icon.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.Eager,
  host: {
    class: 'nvb-icon-svg',
    '[attr.data-icon]': 'inlineSvg() ? null : name()',
    '[attr.aria-label]': 'ariaLabel()',
    '[attr.role]': 'ariaLabel() ? "img" : null',
    '[attr.aria-hidden]': 'ariaLabel() ? null : "true"',
  },
})
export class NvbIcon {
  name = input<string>('');

  svg = input<string | null>(null);

  ariaLabel = input<string | null>(null);
  contentRef = viewChild<ElementRef<HTMLSpanElement>>('contentRef');

  private iconSvgService = inject(IconSvgService);
  private markupSecurityService = inject(MarkupSecurityService);

  /**
   * Markup given in place of a name: every icon property takes either a registered name
   * or the SVG itself, so a one-off icon needs no registration.
   */
  inlineSvg = computed(() => isInlineSvgIcon(this.name()));

  safeSvg = computed<string>(() => {
    this.iconSvgService.iconSetVersion();
    const directSvg = String(this.svg() ?? '').trim() || (this.inlineSvg() ? this.name().trim() : '');
    return directSvg
      ? this.markupSecurityService.sanitizeSvg(directSvg)
      : this.iconSvgService.getSvg(this.name());
  });

  constructor() {
    effect(() => {
      const host = this.contentRef()?.nativeElement;
      if (!host) {
        return;
      }
      const svgMarkup = this.safeSvg();
      if (host.innerHTML !== svgMarkup) {
        host.innerHTML = svgMarkup;
      }
    });
  }
}
