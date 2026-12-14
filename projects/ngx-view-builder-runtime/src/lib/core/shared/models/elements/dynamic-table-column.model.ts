import { ElementBaseModel } from '../structure/element-base.model';
import { IEvent } from '../../interfaces/event.interface';
import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { DynamicTableRowColumnModel } from './dynamic-table-row-column.model';
import { EventEmitter } from '@angular/core';

export class DynamicTableColumnModel extends ElementBaseModel {
  rowColumn: DynamicTableRowColumnModel[] = [];

  @IgnoreInJson()
  onRowColumnValueChange = new EventEmitter<IEvent>();

  constructor(data?: Partial<DynamicTableColumnModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
  }
}
