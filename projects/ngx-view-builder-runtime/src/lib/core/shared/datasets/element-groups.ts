import { ElementGroups } from '../enums/element-groups.enum';
import { ElementGroup } from '../interfaces/element-group.interface';

export const elementGroups: ElementGroup[] = [
  {
    label: 'Single line inputs',
    code: ElementGroups.SINGLE_LINE_INPUT,
    icon: 'input',
  },
  {
    label: 'Choice inputs',
    code: ElementGroups.CHOICE_INPUT,
    icon: 'done_all',
  },
  {
    label: 'Actions',
    code: ElementGroups.ACTIONS,
    icon: 'smart_button',
  },
  {
    label: 'Containers',
    code: ElementGroups.CONTAINERS,
    icon: 'auto_awesome_mosaic',
  },
  {
    label: 'Content',
    code: ElementGroups.CONTENT,
    icon: 'article',
  },
  {
    label: 'Tables',
    code: ElementGroups.TABLES,
    icon: 'view_list',
  },
];
