import { ElementBaseModel } from '../structure/element-base.model';

export class SpacerModel extends ElementBaseModel {
  axis: 'vertical' | 'horizontal' = 'vertical';

  size = '20px';

  constructor(data?: Partial<SpacerModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
  }
}
