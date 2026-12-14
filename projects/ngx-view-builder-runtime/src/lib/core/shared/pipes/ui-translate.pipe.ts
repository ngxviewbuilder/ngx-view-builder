import { Pipe, PipeTransform, inject } from '@angular/core';
import { UiTranslationService } from '../services/ui-translation.service';

@Pipe({
  name: 'uiT',
  pure: false,
})
export class UiTranslatePipe implements PipeTransform {
  private uiTranslationService = inject(UiTranslationService);

  transform(key: string, fallback?: string): string {
    return this.uiTranslationService.translate(key, fallback);
  }
}
