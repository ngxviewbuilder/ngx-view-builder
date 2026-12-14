import { ElementBaseModel } from '../structure/element-base.model';

export class AvatarModel extends ElementBaseModel {
  src = '';

  nameText = 'User Name';

  size = 48;

  shape: 'circle' | 'square' = 'circle';

  backgroundColor = '#dfe6ff';

  textColor = '#1b2d6b';

  showBorder = false;

  showPreview = true;

  constructor(data?: Partial<AvatarModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    const parsedSize = Number(this.size);
    this.size = Number.isFinite(parsedSize) && parsedSize > 0 ? Math.floor(parsedSize) : 48;
    this.showBorder = Boolean(this.showBorder);
    this.showPreview = Boolean(this.showPreview);
  }
}
