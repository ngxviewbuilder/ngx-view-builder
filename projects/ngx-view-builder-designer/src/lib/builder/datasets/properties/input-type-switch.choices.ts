import { ChoiceModel } from '@ngxviewbuilder/runtime';
import { ElementTypesEnum } from '@ngxviewbuilder/runtime';
import { elements } from '@ngxviewbuilder/runtime';

const INPUT_TYPE_SWITCH_TYPES: ElementTypesEnum[] = [
  ElementTypesEnum.TEXT,
  ElementTypesEnum.NUMBER,
  ElementTypesEnum.SLIDER,
  ElementTypesEnum.TEXTAREA,
  ElementTypesEnum.SELECT,
  ElementTypesEnum.AUTOCOMPLETE,
  ElementTypesEnum.MULTI_SELECT,
  ElementTypesEnum.RADIO,
  ElementTypesEnum.SELECT_BUTTON,
  ElementTypesEnum.CHECKBOX,
  ElementTypesEnum.SINGLE_CHECKBOX,
  ElementTypesEnum.TOGGLE_SWITCH,
  ElementTypesEnum.DATEPICKER,
  ElementTypesEnum.DATE_RANGE,
];
const ELEMENT_LABELS_BY_TYPE = new Map(elements.map((element) => [element.type, element.label]));
export const INPUT_TYPE_SWITCH_CHOICES: ChoiceModel[] = [
  ...INPUT_TYPE_SWITCH_TYPES.map((type) => ({
    label: ELEMENT_LABELS_BY_TYPE.get(type) ?? String(type),
    value: type,
  })),
];
