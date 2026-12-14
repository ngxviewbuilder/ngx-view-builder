import { Pipe, PipeTransform, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { MarkupSecurityService } from '../services/markup-security.service';

/**
 * Binds rendered template markup to `[innerHTML]`. The markup is sanitized here with
 * the template rules and then handed to Angular as trusted, because Angular's own
 * pass removes `<button>`, the `data-*` attribute a `(click)` becomes and the SVG
 * of an icon, which left template buttons, clicks and icons dead.
 */
@Pipe({
  name: 'nvbTemplateHtml',
})
export class NvbTemplateHtmlPipe implements PipeTransform {
  private sanitizer = inject(DomSanitizer);

  private markupSecurityService = inject(MarkupSecurityService);

  transform(markup: string | null | undefined): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(
      this.markupSecurityService.sanitizeTemplateHtml(String(markup ?? '')),
    );
  }
}
