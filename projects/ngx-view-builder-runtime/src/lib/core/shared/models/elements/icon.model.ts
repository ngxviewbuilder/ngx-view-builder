import { ElementBaseModel } from '../structure/element-base.model';

export class IconModel extends ElementBaseModel {
  iconName = 'star';

  iconSize = 24;

  iconColor = '';

  filled = false;

  showPreview = true;

  previewSize = 64;

  constructor(data?: Partial<IconModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    const parsedIconSize = Number(this.iconSize);
    const parsedPreviewSize = Number(this.previewSize);
    this.iconSize =
      Number.isFinite(parsedIconSize) && parsedIconSize > 0 ? Math.floor(parsedIconSize) : 24;
    this.previewSize =
      Number.isFinite(parsedPreviewSize) && parsedPreviewSize > 0
        ? Math.floor(parsedPreviewSize)
        : 64;
    this.filled = Boolean(this.filled);
    this.showPreview = Boolean(this.showPreview);
  }
}
