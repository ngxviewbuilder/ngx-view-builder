import { builderTestId } from '../../../utils/builder-test-id';
import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'checklist-attribute',
  imports: [UiTranslatePipe],
  templateUrl: './checklist-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './checklist-attribute.scss',
})
export class ChecklistAttribute {
  /** Test ids: `builder-checklist-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('checklist');

  property = input<PropertyModel>();
  propertyKey = input<string>('');
  onValueChange = output<PropertyModel>();

  isChecked(value: string): boolean {
    const selectedValues = Array.isArray(this.property()?.value) ? this.property()!.value : [];
    return selectedValues.includes(value);
  }

  toggleValue(value: string, checked: boolean): void {
    const currentValues = Array.isArray(this.property()?.value) ? [...this.property()!.value] : [];
    const nextValues = checked
      ? Array.from(new Set([...currentValues, value]))
      : currentValues.filter((item) => item !== value);

    this.property()!.value = nextValues;
    this.onValueChange.emit(this.property()!);
  }
}
