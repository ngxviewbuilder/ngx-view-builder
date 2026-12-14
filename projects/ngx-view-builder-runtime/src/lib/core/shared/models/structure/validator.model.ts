import { IValidator } from '../../interfaces/validator.interface';

export class ValidatorModel implements IValidator {
  type?: string;

  message?: string;

  value?: string | number;

  condition?: string;

  applyIf?: string;
}
