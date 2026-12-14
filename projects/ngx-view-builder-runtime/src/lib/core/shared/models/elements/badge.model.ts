import { ElementBaseModel } from '../structure/element-base.model';

export class BadgeModel extends ElementBaseModel {
  text = 'Badge';

  variantMode: 'static' | 'conditional' = 'static';

  variant:
    | 'neutral'
    | 'success'
    | 'warn'
    | 'warning'
    | 'risk'
    | 'danger'
    | 'info'
    | 'primary'
    | 'new'
    | 'in-progress'
    | 'completed'
    | 'blocked'
    | 'archived' = 'info';

  variantExpression = '';

  variantRules: Array<{ variant: string; condition: string }> = [];

  icon = '';

  showIcon = false;

  size: 'sm' | 'md' | 'lg' = 'md';

  pill = true;

  constructor(data?: Partial<BadgeModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    this.variantMode =
      String(this.variantMode ?? 'static').trim().toLowerCase() === 'conditional'
        ? 'conditional'
        : 'static';
    this.variantRules = Array.isArray(this.variantRules)
      ? this.variantRules
          .map((rule) => ({
            variant: String(rule?.variant ?? '').trim(),
            condition: String(rule?.condition ?? '').trim(),
          }))
          .filter((rule) => rule.variant.length > 0)
      : [];
  }
}
