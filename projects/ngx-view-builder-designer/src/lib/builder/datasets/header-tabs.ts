import { HeaderTabEnum } from '@ngxviewbuilder/runtime';
import { HeaderTab } from '../interfaces/header-tab.interface';

export const headerTabs: HeaderTab[] = [
  {
    label: 'tab.builder',
    code: HeaderTabEnum.EDITOR,
    icon: 'edit',
    order: 100,
  },
  {
    label: 'tab.preview',
    code: HeaderTabEnum.PREVIEW,
    icon: 'visibility',
    order: 200,
  },
  {
    label: 'tab.json',
    code: HeaderTabEnum.JSON_EDITOR,
    icon: 'data_object',
    order: 300,
  },
  {
    label: 'tab.formSettings',
    code: HeaderTabEnum.FORM_SETTINGS,
    order: 400,
    isHidden: true,
  },
  {
    label: 'tab.translations',
    code: HeaderTabEnum.TRANSLATIONS,
    order: 500,
    isHidden: true,
  },
];
