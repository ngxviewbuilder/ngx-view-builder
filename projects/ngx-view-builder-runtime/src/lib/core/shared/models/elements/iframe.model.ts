import { ElementBaseModel } from '../structure/element-base.model';

export class IframeModel extends ElementBaseModel {
  src = '';
  title = 'Embedded content';
  frameHeight = '360px';
  loading: 'lazy' | 'eager' = 'lazy';
  referrerPolicy = '';
  sandbox = '';
  allow = '';
  allowFullscreen = false;
  borderless = false;

  constructor(data?: Partial<IframeModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
  }
}
