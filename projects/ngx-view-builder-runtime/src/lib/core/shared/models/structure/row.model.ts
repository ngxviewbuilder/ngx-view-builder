import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { IRow } from '../../interfaces/structure.interface';
import { ColumnModel } from './column.model';
import { createUuid } from '../../utils/create-uuid';

export class RowModel implements IRow {
  @IgnoreInJson()
  uuid?: string;

  parentIndex?: number;

  columns: ColumnModel[];

  constructor(data?: Partial<RowModel>) {
    if (data) {
      Object.assign(this, data);
    }
    this.uuid = createUuid();
  }
}
