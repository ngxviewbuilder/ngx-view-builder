import { IValidator } from '../interfaces/validator.interface';
import { ElementBaseModel } from '../models/structure/element-base.model';

export interface INgxViewBuilderValidatorContext {
  value: unknown;

  validatorValue: string | number | undefined;

  validator: IValidator;

  element: ElementBaseModel;

  data: Record<string, unknown>;
}

export interface INgxViewBuilderValidatorTypeRegistration {
  type: string;

  label?: string;

  defaultMessage?: string;

  hasValue?: boolean;

  valueLabel?: string;

  valuePlaceholder?: string;

  appliesTo?: string[];

  validateEmpty?: boolean;

  isValid: (context: INgxViewBuilderValidatorContext) => boolean | Promise<boolean>;
}

export interface INgxViewBuilderValidatorTypeDescriptor {
  type: string;

  label: string;

  defaultMessage: string;

  hasValue: boolean;

  valueLabel: string;

  valuePlaceholder: string;

  appliesTo: string[];

  validateEmpty: boolean;
}
