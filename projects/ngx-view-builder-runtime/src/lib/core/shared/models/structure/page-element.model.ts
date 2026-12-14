import { ElementBaseModel } from './element-base.model';

export class PageElementModel extends ElementBaseModel {
  hideHeader: boolean;

  removeBackgraund: boolean;

  constructor(data: Partial<PageElementModel>) {
    super();
    if (data) Object.assign(this, data);
  }
}
