import { IColumn } from '../../interfaces/structure.interface';
import { RowModel } from './row.model';

export class ColumnModel implements IColumn {
  elementRef: string;

  parentIndex?: number;

  rows?: RowModel[];

  tabRows?: Record<string, RowModel[]>;

  constructor(data?: Partial<ColumnModel>) {
    if (data) {
      Object.assign(this, data);
    }
  }
}
