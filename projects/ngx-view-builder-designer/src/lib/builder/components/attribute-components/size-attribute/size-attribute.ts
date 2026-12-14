import { builderTestId } from '../../../utils/builder-test-id';
import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { NvbSelect } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'size-attribute',
  imports: [NvbSelect],
  templateUrl: './size-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './size-attribute.scss',
})
export class SizeAttribute {
  /** Test ids: `builder-size-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('size');

  property = input<PropertyModel>();

  onValueChange = output<PropertyModel>();

  readonly units = ['px', '%', 'rem'];

  getNumberPart(): string {
    const parsed = this.parseSize(this.property()?.value);
    return parsed.number;
  }

  getUnitPart(): string {
    const parsed = this.parseSize(this.property()?.value);
    return parsed.unit;
  }

  onNumberChange(event: Event): void {
    const target = event.target as HTMLInputElement;
    const current = this.parseSize(this.property()?.value);
    this.commit(target.value, current.unit);
  }

  onUnitChange(event: Event): void {
    const current = this.parseSize(this.property()?.value);
    const nextUnit = this.resolveUnitFromEvent(event, current.unit);
    this.commit(current.number, nextUnit);
  }

  private commit(numberPart: string, unitPart: string): void {
    const safeNumber = String(numberPart ?? '').trim();
    const currentUnit = this.parseSize(this.property()?.value).unit;
    const safeUnit = this.units.includes(unitPart) ? unitPart : currentUnit;
    this.property().value = safeNumber ? `${safeNumber}${safeUnit}` : '';
    this.onValueChange.emit(this.property());
  }

  private resolveUnitFromEvent(event: Event | null | undefined, fallback: string): string {
    const eventTarget = event?.target as HTMLSelectElement | null;
    const currentTarget = event?.currentTarget as HTMLSelectElement | null;
    const detailValue = (event as CustomEvent<string | { value?: string }> | null)?.detail;

    const candidateValues = [
      eventTarget?.value,
      currentTarget?.value,
      typeof detailValue === 'string' ? detailValue : detailValue?.value,
    ];

    for (const candidate of candidateValues) {
      const normalized = String(candidate ?? '').trim();
      if (this.units.includes(normalized)) {
        return normalized;
      }
    }

    return this.units.includes(fallback) ? fallback : 'px';
  }

  private parseSize(rawValue: unknown): {
    number: string;

    unit: string;
  } {
    const normalized = String(rawValue ?? '').trim();
    if (!normalized) {
      return { number: '', unit: 'px' };
    }
    const match = normalized.match(/^(-?\d+(?:\.\d+)?)(px|%|rem)$/);
    if (match) {
      return {
        number: match[1],
        unit: match[2],
      };
    }
    const asNumber = Number(normalized);
    if (!Number.isNaN(asNumber)) {
      return {
        number: String(asNumber),
        unit: 'px',
      };
    }
    return { number: '', unit: 'px' };
  }
}
