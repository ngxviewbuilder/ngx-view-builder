import { builderTestId } from '../../../utils/builder-test-id';
import { Component, effect, input, output, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ITableStatusRule,
  TableStatusTone,
} from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { NvbSelect } from '@ngxviewbuilder/runtime';
import { NvbIcon } from '@ngxviewbuilder/runtime';
import { createUuid } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'table-status-rules-attribute',
  imports: [NvbSelect, FormsModule, NvbIcon, UiTranslatePipe],
  templateUrl: './table-status-rules-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './table-status-rules-attribute.scss',
})
export class TableStatusRulesAttribute {
  /** Test ids: `builder-table-status-rules-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('table-status-rules');

  property = input.required<PropertyModel>();

  onValueChange = output<PropertyModel>();

  rules = signal<ITableStatusRule[]>([]);

  constructor() {
    effect(() => {
      this.loadRules();
    });
  }

  addRule(): void {
    const next = [
      ...this.rules(),
      {
        id: createUuid(),
        condition: '',
        label: '',
        tone: 'neutral' as TableStatusTone,
        icon: '',
        rounded: false,
      },
    ];
    this.rules.set(next);
    this.emitChanges();
  }

  removeRule(index: number): void {
    const next = [...this.rules()];
    next.splice(index, 1);
    this.rules.set(next);
    this.emitChanges();
  }

  onRuleChanged(): void {
    this.emitChanges();
  }

  private loadRules(): void {
    const list = Array.isArray(this.property().value) ? this.property().value : [];
    this.rules.set(
      list.map((rule: ITableStatusRule) => ({
        id: rule.id || createUuid(),
        condition: String(rule?.condition ?? ''),
        label: String(rule?.label ?? ''),
        tone: this.normalizeTone(rule?.tone),
        icon: String(rule?.icon ?? '').trim(),
        rounded: Boolean(rule?.rounded),
      })),
    );
  }

  private emitChanges(): void {
    this.property().value = [...this.rules()];
    this.onValueChange.emit(this.property());
  }

  private normalizeTone(tone: unknown): TableStatusTone {
    const normalized = String(tone ?? '')
      .trim()
      .toLowerCase();
    if (normalized === 'success') return 'success';
    if (normalized === 'warning' || normalized === 'warn') return 'warning';
    if (normalized === 'risk' || normalized === 'danger' || normalized === 'error') return 'risk';
    if (normalized === 'info') return 'info';
    if (normalized === 'primary') return 'primary';
    return 'neutral';
  }
}
