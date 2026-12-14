import { ElementBaseModel } from '../structure/element-base.model';
import { EmptyBlockFormStatus, EmptyBlockType } from './empty-block.types';

export type { EmptyBlockFormStatus, EmptyBlockType } from './empty-block.types';

export class EmptyBlockModel extends ElementBaseModel {
  blockType?: EmptyBlockType = 'layout';

  formStatus?: EmptyBlockFormStatus = 'valid';

  formErrorsCount?: number = 0;

  formIsValid?: boolean = true;

  constructor(data: Partial<EmptyBlockModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    this.blockType =
      String(this.blockType ?? 'layout')
        .trim()
        .toLowerCase() === 'form'
        ? 'form'
        : 'layout';
    this.formStatus = this.formStatus === 'invalid' ? 'invalid' : 'valid';
    this.formErrorsCount = Number.isFinite(Number(this.formErrorsCount))
      ? Math.max(0, Math.floor(Number(this.formErrorsCount)))
      : 0;
    this.formIsValid = this.formStatus === 'valid';
  }
}
