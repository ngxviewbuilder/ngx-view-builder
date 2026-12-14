import { ElementBaseModel } from '../structure/element-base.model';
import { DynamicTableColumnModel } from './dynamic-table-column.model';
import { DynamicTableModel } from './dynamic-table.model';

export class DynamicTableRowColumnModel extends ElementBaseModel {
  rowIndex: number;

  parent: DynamicTableModel;

  column: DynamicTableColumnModel;

  constructor(data?: Partial<DynamicTableRowColumnModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
  }
}
