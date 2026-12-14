import { IPage } from '../../interfaces/structure.interface';
import { RowModel } from './row.model';

export class PageModel implements IPage {
  name: string;

  status?: 'default' | 'readonly';

  disabled?: boolean;

  readOnly?: boolean;

  rows: RowModel[];

  constructor(data?: Partial<PageModel>) {
    if (data) {
      Object.assign(this, data);
    }
  }
}
