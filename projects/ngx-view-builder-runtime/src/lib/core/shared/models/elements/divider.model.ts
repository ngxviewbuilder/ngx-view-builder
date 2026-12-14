import { ElementBaseModel } from '../structure/element-base.model';

export class DividerModel extends ElementBaseModel {
  orientation: 'horizontal' | 'vertical' = 'horizontal';

  thickness = '1px';

  styleType: 'solid' | 'dashed' | 'dotted' = 'solid';

  color = '';

  spacing = '8px';

  constructor(data?: Partial<DividerModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
  }
}
