import { builderTestId } from '../../../utils/builder-test-id';
import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';
import { PropertyModel } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'number-attribute',
  imports: [],
  templateUrl: './number-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './number-attribute.scss',
})
export class NumberAttribute {
  /** Test ids: `builder-number-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('number');

  property = input<PropertyModel>();

  onValueChange = output<PropertyModel>();

  setValue(value: unknown): void {
    const nextValue = this.toNumberOrNull(value);
    const currentValue = this.toNumberOrNull(this.property().value);
    if (currentValue === nextValue) {
      return;
    }
    this.property().value = nextValue;
    this.onValueChange.emit(this.property());
  }

  onInput(event: Event): void {
    const element = event.target as HTMLInputElement;
    this.setValue(element?.value ?? '');
  }

  onBlur(event: Event): void {
    const element = event.target as HTMLInputElement;
    this.setValue(element?.value ?? '');
  }

  private toNumberOrNull(value: unknown): number | null {
    const normalized = String(value ?? '').trim();
    if (!normalized) {
      return null;
    }
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }
}
