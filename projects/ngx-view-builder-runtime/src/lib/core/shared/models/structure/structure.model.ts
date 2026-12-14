import {
  IBaseElement,
  IDataSource,
  ILocalization,
  IStructure,
} from '../../interfaces/structure.interface';
import { DataSourceModel } from './data-source.model';
import { HeaderModel } from './header.model';
import { PageModel } from './page.model';
import { SettingsModel } from './settings.model';

export class StructureModel implements IStructure {
  schemaVersion?: number;

  settings: SettingsModel;

  header?: HeaderModel;

  pages: PageModel[];

  elements: {
    [key: string]: IBaseElement;
  };

  dataSources?: DataSourceModel[];

  localization?: ILocalization;

  constructor(data?: Partial<StructureModel>) {
    if (data) {
      Object.assign(this, data);
    }
  }
}
