import { ElementBaseModel } from '../structure/element-base.model';
import { BreadcrumbsItemsSource, IBreadcrumbItem } from './breadcrumbs.types';

export type { BreadcrumbsItemsSource, IBreadcrumbItem, IRouteBreadcrumbConfig } from './breadcrumbs.types';

export class BreadcrumbsModel extends ElementBaseModel {
  itemsSource: BreadcrumbsItemsSource = 'static';

  items: IBreadcrumbItem[] = [
    {
      label: 'Home',
      value: '/',
    },
    {
      label: 'Section',
      value: '/section',
    },
    {
      label: 'Page',
      value: '/section/page',
    },
  ];

  separator = 'chevron_right';

  showHome = false;

  homeLabel = 'Home';

  homeUrl = '/';

  maxItems = 0;

  routeLabelDataKey = 'breadcrumb';

  routeUsePathFallback = true;

  routeIncludeCurrent = true;

  constructor(data?: Partial<BreadcrumbsModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    if (!Array.isArray(this.items)) {
      this.items = [];
    }
    this.itemsSource = String(this.itemsSource ?? 'static').trim().toLowerCase() === 'route'
      ? 'route'
      : 'static';
    this.routeLabelDataKey = String(this.routeLabelDataKey ?? 'breadcrumb').trim() || 'breadcrumb';
    this.routeUsePathFallback = this.routeUsePathFallback !== false;
    this.routeIncludeCurrent = this.routeIncludeCurrent !== false;
  }
}
