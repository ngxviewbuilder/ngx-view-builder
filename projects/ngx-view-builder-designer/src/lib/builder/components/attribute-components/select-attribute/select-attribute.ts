import { builderTestId } from '../../../utils/builder-test-id';
import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';
import { AttributeInputWrapper } from '../attribute-input-wrapper/attribute-input-wrapper';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { NvbSelect } from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'select-attribute',
  imports: [NvbSelect, AttributeInputWrapper, UiTranslatePipe],
  templateUrl: './select-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './select-attribute.scss',
})
export class SelectAttribute {
  /** Test ids: `builder-select-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('select');

  property = input<PropertyModel>();

  propertyKey = input<string>('');

  onValueChange = output<PropertyModel>();

  setValue(event: Event): void {
    const el = event.target as HTMLSelectElement;
    this.property().value = el.value;
    this.onValueChange.emit(this.property());
  }
}
