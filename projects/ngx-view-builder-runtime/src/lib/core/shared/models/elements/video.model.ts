import { ElementBaseModel } from '../structure/element-base.model';

export class VideoModel extends ElementBaseModel {
  provider: 'youtube' | 'embed' | 'file' = 'youtube';
  src = '';
  srcFile = '';
  title = 'Video';
  caption = '';
  poster = '';
  aspectRatio = '16 / 9';
  frameHeight = '360px';
  loading: 'lazy' | 'eager' = 'lazy';
  allowFullscreen = true;
  autoplay = false;
  muted = false;
  loop = false;
  controls = true;
  playsInline = true;
  privacyMode = true;
  startAt = '';
  endAt = '';
  showRelated = false;
  borderless = false;
  radius = '12px';
  shadow = false;
  backgroundColor = '';
  allow = '';
  referrerPolicy = 'strict-origin-when-cross-origin';

  constructor(data?: Partial<VideoModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
  }
}
