export interface IOption {
  value: any;

  label: string;

  visibleIf?: string;
  items?: IOption[];
  [key: string]: any;
}

export interface SelectGroup {
  label: string;

  items: IOption[];
}
