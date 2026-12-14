export interface IValidator {
  type?: string;

  message?: string;

  value?: string | number;

  condition?: string;

  applyIf?: string;
}
