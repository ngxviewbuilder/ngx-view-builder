import { ElementTypesEnum } from '../../enums/element-types.enum';

export class BaseModel {
  [key: string]: unknown;

  name: string;

  type: ElementTypesEnum;

  label: string;

  constructor(data?: unknown) {
    if (data) {
      Object.assign(this, data);
    }
  }
}
