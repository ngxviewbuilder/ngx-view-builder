import { builderTestId } from '../../../utils/builder-test-id';
import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { NvbIcon } from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'file-attribute',
  imports: [NvbIcon, UiTranslatePipe],
  templateUrl: './file-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './file-attribute.scss',
})
export class FileAttribute {
  /** Test ids: `builder-file-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('file');

  property = input<PropertyModel>();

  onValueChange = output<PropertyModel>();

  onManualInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.setValue(target?.value ?? '');
  }

  onManualBlur(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.setValue(target?.value ?? '');
  }

  onFileChange(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    const file = target?.files?.item(0);
    if (!file) {
      if (target) {
        target.value = '';
      }
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      this.setValue(result);
    };
    reader.readAsDataURL(file);
    if (target) {
      target.value = '';
    }
  }

  clearValue(): void {
    this.setValue('');
  }

  private setValue(value: string): void {
    const normalizedValue = String(value ?? '').trim();
    if (String(this.property()?.value ?? '') === normalizedValue) {
      return;
    }
    this.property().value = normalizedValue;
    this.onValueChange.emit(this.property());
  }
}
