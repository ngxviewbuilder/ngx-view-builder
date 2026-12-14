import { ElementBaseModel } from '../structure/element-base.model';

export class MessageCardModel extends ElementBaseModel {
  variantMode: 'static' | 'conditional' = 'static';

  variant: 'neutral' | 'risk' | 'error' | 'warn' | 'warning' | 'info' | 'success' | 'primary' =
    'info';

  title = 'Information';

  descriptionText = 'Message details';

  icon = '';

  showIcon = true;

  primaryButtonText = '';

  secondaryButtonText = '';

  variantExpression = '';

  variantRules: Array<{ variant: string; condition: string }> = [];

  /**
   * How the message is drawn: `soft` (tinted banner, the default), `card` (white card
   * with the icon in a tile above the text, for feature lists and empty states) or
   * `accent` (a coloured rule on the left and no box, for a hint inside a form).
   */
  appearance: 'soft' | 'card' | 'accent' = 'soft';

  /** `stacked` puts the buttons under the text; `inline` beside it when there is room. */
  actionsLayout: 'stacked' | 'inline' = 'stacked';

  dismissible = false;

  initiallyVisible = true;

  constructor(data?: Partial<MessageCardModel>) {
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
    const appearance = String(this.appearance ?? 'soft').trim().toLowerCase();
    this.appearance = appearance === 'card' || appearance === 'accent' ? appearance : 'soft';
    this.actionsLayout =
      String(this.actionsLayout ?? '').trim().toLowerCase() === 'inline' ? 'inline' : 'stacked';
    this.showIcon = Boolean(this.showIcon);
    this.dismissible = Boolean(this.dismissible);
    this.initiallyVisible = Boolean(this.initiallyVisible);
  }
}
