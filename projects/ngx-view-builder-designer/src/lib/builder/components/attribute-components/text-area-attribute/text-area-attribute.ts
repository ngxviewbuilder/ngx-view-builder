import { builderTestId } from '../../../utils/builder-test-id';
import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { AttributeInputWrapper } from '../attribute-input-wrapper/attribute-input-wrapper';

@Component({
  selector: 'text-area-attribute',
  imports: [AttributeInputWrapper],
  templateUrl: './text-area-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './text-area-attribute.scss',
})
export class TextAreaAttribute {
  /** Test ids: `builder-text-area-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('text-area');

  property = input<PropertyModel>();

  onValueChange = output<PropertyModel>();

  setValue(value: string): void {
    const normalizedValue = String(value ?? '');
    if (String(this.property().value ?? '') === normalizedValue) {
      return;
    }
    this.property().value = normalizedValue;
    this.onValueChange.emit(this.property());
  }

  onInput(event: Event): void {
    const element = event.target as HTMLTextAreaElement;
    this.setValue(element?.value ?? '');
  }

  onBlur(event: Event): void {
    const element = event.target as HTMLTextAreaElement;
    this.setValue(element?.value ?? '');
  }
}
