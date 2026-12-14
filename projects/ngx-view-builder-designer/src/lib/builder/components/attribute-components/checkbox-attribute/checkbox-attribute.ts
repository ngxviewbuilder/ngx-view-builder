import { builderTestId } from '../../../utils/builder-test-id';
import { Component, input, OnInit, output, ChangeDetectionStrategy } from '@angular/core';
import { PropertyModel } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'checkbox-attribute',
  imports: [],
  templateUrl: './checkbox-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './checkbox-attribute.scss',
})
export class CheckboxAttribute {
  /** Test ids: `builder-checkbox-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('checkbox');

  property = input<PropertyModel>();

  /** Lets a label elsewhere in the row point at the switch. */
  inputId = input<string>('');

  ariaLabel = input<string>('');

  onValueChange = output<PropertyModel>();

  setValue(value: boolean): void {
    this.property().value = value;
    this.onValueChange.emit(this.property());
  }
}
