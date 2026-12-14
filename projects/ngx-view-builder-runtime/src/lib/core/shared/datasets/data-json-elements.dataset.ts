import { ElementTypesEnum } from '../enums/element-types.enum';

/**
 * Element types whose value is part of the form result, so they are the ones a
 * submit payload can carry and the ones that can be excluded from it.
 *
 * Everything else (layout, content, navigation) never contributes a value, so
 * offering "keep out of data JSON" there would only be noise.
 */
export const DATA_JSON_CAPABLE_ELEMENT_TYPES: ReadonlySet<string> = new Set<string>([
  ElementTypesEnum.TEXT,
  ElementTypesEnum.TEXTAREA,
  ElementTypesEnum.NUMBER,
  ElementTypesEnum.NUMBER_STEPPER,
  ElementTypesEnum.PHONE_INPUT,
  ElementTypesEnum.RICH_TEXT,
  ElementTypesEnum.SELECT,
  ElementTypesEnum.MULTI_SELECT,
  ElementTypesEnum.AUTOCOMPLETE,
  ElementTypesEnum.SELECT_BUTTON,
  ElementTypesEnum.RADIO,
  ElementTypesEnum.CHECKBOX,
  ElementTypesEnum.SINGLE_CHECKBOX,
  ElementTypesEnum.TOGGLE_SWITCH,
  ElementTypesEnum.TOGGLE_BUTTON,
  ElementTypesEnum.SLIDER,
  ElementTypesEnum.LIST_BOX,
  ElementTypesEnum.DATEPICKER,
  ElementTypesEnum.DATE_RANGE,
  ElementTypesEnum.TIME_PICKER,
  ElementTypesEnum.SIGNATURE_PAD,
  ElementTypesEnum.FILE_UPLOAD,
  ElementTypesEnum.DYNAMIC_TABLE,
  ElementTypesEnum.DYNAMIC_PANEL,
  ElementTypesEnum.OBJECT_PANEL,
]);

/** Property key that keeps a field's answer out of the submitted data JSON. */
export const EXCLUDE_FROM_DATA_JSON_KEY = 'excludeFromDataJson';

export function isDataJsonCapableElementType(type: unknown): boolean {
  return DATA_JSON_CAPABLE_ELEMENT_TYPES.has(String(type ?? '').trim());
}
