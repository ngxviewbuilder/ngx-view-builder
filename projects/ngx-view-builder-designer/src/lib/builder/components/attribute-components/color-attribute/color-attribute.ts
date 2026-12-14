import { builderTestId } from '../../../utils/builder-test-id';
import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';
import { PropertyModel } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'color-attribute',
  imports: [],
  templateUrl: './color-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './color-attribute.scss',
})
export class ColorAttribute {
  /** Test ids: `builder-color-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('color');

  property = input<PropertyModel>();

  onValueChange = output<PropertyModel>();

  get colorPickerValue(): string {
    const raw = String(this.property()?.value ?? '').trim();
    if (/^#([\da-fA-F]{6})$/.test(raw)) {
      return raw;
    }
    if (/^#([\da-fA-F]{3})$/.test(raw)) {
      const short = raw.slice(1);
      return `#${short[0]}${short[0]}${short[1]}${short[1]}${short[2]}${short[2]}`;
    }
    return '#ffffff';
  }

  onColorInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.property().value = String(target.value ?? '').trim();
    this.onValueChange.emit(this.property());
  }

  onTextInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.property().value = String(target.value ?? '');
    this.onValueChange.emit(this.property());
  }
}
