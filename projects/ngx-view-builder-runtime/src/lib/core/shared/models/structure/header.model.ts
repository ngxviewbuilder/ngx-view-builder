import { IHeader } from '../../interfaces/structure.interface';

export class HeaderModel implements IHeader {
  label?: string;

  description?: string;

  showTitle?: boolean;

  showDescription?: boolean;

  showLogo?: boolean;

  logo?: string;

  logoAlign?: 'left' | 'center' | 'right';

  type: string;
  [key: string]: any;

  constructor(data?: Partial<HeaderModel>) {
    if (data) {
      Object.assign(this, data);
    }
  }
}
