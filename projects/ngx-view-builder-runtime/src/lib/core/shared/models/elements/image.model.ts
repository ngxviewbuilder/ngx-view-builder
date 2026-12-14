import { ElementBaseModel } from '../structure/element-base.model';

export class ImageModel extends ElementBaseModel {
  title = '';

  src = '';

  srcFile = '';

  alt = 'Image';
  caption = '';
  linkUrl = '';
  openInNewTab = true;
  loading: 'lazy' | 'eager' = 'lazy';
  aspectRatio = 'auto';
  objectPosition = 'center center';

  fit: 'cover' | 'contain' | 'fill' | 'none' = 'cover';

  imageHeight = '220px';

  radius = '8px';
  borderless = false;
  shadow = false;
  backgroundColor = '';
  captionAlign: 'left' | 'center' | 'right' = 'left';

  showPreview = true;

  constructor(data?: Partial<ImageModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
  }
}
