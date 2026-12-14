import { ElementBaseModel } from '../structure/element-base.model';

export class ToastModel extends ElementBaseModel {
  variant: 'error' | 'warning' | 'info' | 'success' = 'info';

  title = 'Notification';

  descriptionText = 'Toast message';

  icon = '';

  showIcon = true;

  position:
    | 'top-left'
    | 'top-center'
    | 'top-right'
    | 'bottom-left'
    | 'bottom-center'
    | 'bottom-right' = 'top-right';

  autoHide = true;

  autoHideMs = 7000;

  dismissible = true;

  initiallyVisible = true;

  actionText = '';

  constructor(data?: Partial<ToastModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    this.showIcon = Boolean(this.showIcon);
    this.autoHide = Boolean(this.autoHide);
    this.dismissible = Boolean(this.dismissible);
    this.initiallyVisible = Boolean(this.initiallyVisible);
    const parsedTimeout = Number(this.autoHideMs);
    this.autoHideMs =
      Number.isFinite(parsedTimeout) && parsedTimeout >= 0 ? Math.floor(parsedTimeout) : 7000;
  }
}
