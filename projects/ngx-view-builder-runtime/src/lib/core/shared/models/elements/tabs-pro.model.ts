import { ElementBaseModel } from '../structure/element-base.model';
import { ITabsProItem } from './tabs-pro.types';

export type { ITabsProItem } from './tabs-pro.types';

export class TabsProModel extends ElementBaseModel {
  items: ITabsProItem[] = [
    {
      label: 'Tab 1',
      value: 'Tab 1 content',
    },
    {
      label: 'Tab 2',
      value: 'Tab 2 content',
    },
  ];

  activeIndex = 0;

  fullWidthTabs = false;

  lazyContent = true;

  constructor(data?: Partial<TabsProModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    if (!Array.isArray(this.items)) {
      this.items = [];
    }
    const parsedIndex = Number(this.activeIndex);
    this.activeIndex =
      Number.isFinite(parsedIndex) && parsedIndex >= 0 ? Math.floor(parsedIndex) : 0;
    this.fullWidthTabs = Boolean(this.fullWidthTabs);
    this.lazyContent = Boolean(this.lazyContent);
  }
}
