import { IElementActionConfig } from '../../interfaces/element/element-action.interface';
import { ElementBaseModel } from '../structure/element-base.model';

export class ButtonModel extends ElementBaseModel {
  text?: string;

  icon?: string;

  iconPosition?: 'left' | 'right' | 'top' | 'bottom';

  iconOnly?: boolean;

  /** Icon size in px. Left out, it follows `size`: 16, 18 or 20. */
  iconSize?: number;

  /** Icon color when it differs from the caption; defaults to the text color. */
  iconColor?: string;

  variant?: 'solid' | 'outline' | 'text';

  tone?: 'primary' | 'neutral' | 'success' | 'info' | 'warning' | 'risk';

  color?: string;

  textColor?: string;

  size?: 'small' | 'normal' | 'large';

  loading?: boolean;

  badge?: string;

  menuActions?: IElementActionConfig[];

  override events?: IElementActionConfig[] = [];

  constructor(data?: Partial<ButtonModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    if (!Array.isArray(this.events)) {
      this.events = [];
    }
    if (!Array.isArray(this.menuActions)) {
      this.menuActions = [];
    }
    const normalizedIconPosition = String(this.iconPosition ?? 'left')
      .trim()
      .toLowerCase();
    this.iconPosition =
      normalizedIconPosition === 'right' ||
      normalizedIconPosition === 'top' ||
      normalizedIconPosition === 'bottom'
        ? normalizedIconPosition
        : 'left';
    const normalizedVariant = String(this.variant ?? 'solid')
      .trim()
      .toLowerCase();
    this.variant =
      normalizedVariant === 'outline' || normalizedVariant === 'text' ? normalizedVariant : 'solid';
    const normalizedTone = String(this.tone ?? 'primary')
      .trim()
      .toLowerCase();
    this.tone =
      normalizedTone === 'neutral' ||
      normalizedTone === 'success' ||
      normalizedTone === 'info' ||
      normalizedTone === 'warning' ||
      normalizedTone === 'risk' ||
      normalizedTone === 'danger'
        ? normalizedTone === 'danger'
          ? 'risk'
          : normalizedTone
        : 'primary';
    const normalizedSize = String(this.size ?? 'normal')
      .trim()
      .toLowerCase();
    this.size =
      normalizedSize === 'small' || normalizedSize === 'large' ? normalizedSize : 'normal';
    this.loading = Boolean(this.loading);
    this.badge = String(this.badge ?? '').trim();
    this.color = String(this.color ?? '').trim();
    this.textColor = String(this.textColor ?? '').trim();
  }
}
