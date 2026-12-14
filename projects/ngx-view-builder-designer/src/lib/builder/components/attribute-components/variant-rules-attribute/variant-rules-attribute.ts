import { builderTestId } from '../../../utils/builder-test-id';
import { Component, computed, input, output, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { AttributeInputWrapper } from '../attribute-input-wrapper/attribute-input-wrapper';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';

interface IVariantRule {
  variant: string;
  label: string;
  condition: string;
}

@Component({
  selector: 'variant-rules-attribute',
  imports: [FormsModule, AttributeInputWrapper, UiTranslatePipe],
  templateUrl: './variant-rules-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './variant-rules-attribute.scss',
})
export class VariantRulesAttribute {
  /** Test ids: `builder-variant-rules-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('variant-rules');

  property = input<PropertyModel>();

  onValueChange = output<PropertyModel>();

  readonly rules = computed<IVariantRule[]>(() => this.ensureRules());

  getCondition(variant: string): string {
    const rules = this.ensureRules();
    return String(rules.find((rule) => rule.variant === variant)?.condition ?? '');
  }

  onConditionChange(variant: string, condition: string): void {
    const property = this.property();
    if (!property) {
      return;
    }
    property.value = this.ensureRules().map((rule) =>
      rule.variant === variant
        ? { ...rule, condition: String(condition ?? '').trim() }
        : { ...rule },
    );
    this.onValueChange.emit(property);
  }

  private ensureRules(): IVariantRule[] {
    const property = this.property();
    const choices = Array.isArray(property?.choices) ? property.choices : [];
    const currentRules = Array.isArray(property?.value) ? property.value : [];
    const byVariant = new Map<string, IVariantRule>();

    currentRules.forEach((rule) => {
      const variant = String(rule?.variant ?? '').trim();
      if (!variant) {
        return;
      }
      byVariant.set(variant, {
        variant,
        label: String(rule?.label ?? '').trim(),
        condition: String(rule?.condition ?? '').trim(),
      });
    });

    const nextRules = choices.map((choice) => {
      const variant = String(choice?.value ?? '').trim();
      const existing = byVariant.get(variant);
      return {
        variant,
        label: String(choice?.label ?? variant).trim() || variant,
        condition: String(existing?.condition ?? '').trim(),
      };
    });

    if (property) {
      property.value = nextRules;
    }

    return nextRules;
  }
}
