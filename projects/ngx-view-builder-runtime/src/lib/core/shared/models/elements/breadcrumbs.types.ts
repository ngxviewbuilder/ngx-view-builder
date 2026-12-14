export interface IBreadcrumbItem {
  label: string;

  value: string;
}

export interface IRouteBreadcrumbConfig {
  label?: string;

  value?: string;

  skip?: boolean;
}

export type BreadcrumbsItemsSource = 'static' | 'route';
