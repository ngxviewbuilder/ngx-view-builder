import { ElementBaseModel } from '../structure/element-base.model';

export class PageTitleModel extends ElementBaseModel {
  title = '';

  subtitle = '';

  icon = '';

  align: 'left' | 'center' | 'right' = 'left';

  level: 'h1' | 'h2' | 'h3' | 'h4' = 'h2';

  showDivider = false;

  constructor(data?: Partial<PageTitleModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
  }
}
