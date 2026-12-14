import { IBaseElement } from '../interfaces/structure.interface';
import { ColumnModel } from '../models/structure/column.model';
import { ElementBaseModel } from '../models/structure/element-base.model';
import { RowModel } from '../models/structure/row.model';

export interface ITemplateDropTransfer {
  templateElement: Partial<IBaseElement>;

  source?: 'template' | 'copy';

  segmentRows?: RowModel[];

  segmentTabRows?: Record<string, RowModel[]>;

  segmentElements?: Record<string, Partial<IBaseElement>>;
}

export interface IPreparedDropInsert {
  rootElement: ElementBaseModel;

  nestedRows: RowModel[];

  nestedTabRows?: Record<string, RowModel[]>;

  allElements: Record<string, ElementBaseModel>;
}

export interface IElementLocation {
  parentRows: RowModel[];

  parentColumns: ColumnModel[];

  rowIndex: number;

  columnIndex: number;

  column: ColumnModel;

  definitionOwner?: IElementDefinitionOwner | null;
}

export interface IElementDefinitionOwner {
  kind: 'root' | 'template';

  map: Record<string, ElementBaseModel>;

  ownerElement?: ElementBaseModel;
}

export interface IElementLayoutSegment {
  rows: RowModel[];
  tabRows?: Record<string, RowModel[]>;
}
