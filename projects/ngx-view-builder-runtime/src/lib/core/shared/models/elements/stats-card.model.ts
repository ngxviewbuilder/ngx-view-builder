import { ElementBaseModel } from '../structure/element-base.model';

export class StatsCardModel extends ElementBaseModel {
  title = 'Metric';

  valueText = '0';

  trendText = '';

  trendDirection: 'up' | 'down' | 'neutral' = 'neutral';

  icon = 'monitoring';

  variantMode: 'static' | 'conditional' = 'static';

  variant: 'neutral' | 'success' | 'warn' | 'warning' | 'risk' | 'danger' | 'info' | 'primary' =
    'neutral';

  variantExpression = '';

  variantRules: Array<{ variant: string; condition: string }> = [];

  iconExpression = '';

  trendDirectionExpression = '';

  /**
   * Turns the card into a goal: a bar filled to `progressValue` out of `progressMax`.
   * Either is a number or an expression such as `{wonTotal}`. Empty shows no bar.
   */
  progressValue?: string;

  /** The goal the value is measured against; 100 when empty. */
  progressMax?: string;

  /** Caption next to the bar, e.g. `{wonTotal} of {target}`. Empty shows the percentage. */
  progressText?: string;

  constructor(data?: Partial<StatsCardModel>) {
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
