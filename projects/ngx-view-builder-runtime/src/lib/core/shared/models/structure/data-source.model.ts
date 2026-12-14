import {
  IDataSource,
  NgxViewBuilderDataSourceType,
  NgxViewBuilderDataSourceTypeEnum,
} from '../../interfaces/structure.interface';

export class DataSourceModel implements IDataSource {
  name: string;

  title: string;

  type: NgxViewBuilderDataSourceType = NgxViewBuilderDataSourceTypeEnum.Rest;

  params: Record<string, unknown>;

  constructor(data?: Partial<DataSourceModel>) {
    if (data) {
      Object.assign(this, data);
    }
    this.type = normalizeDataSourceType(this.type);
    this.name = String(this.name ?? '');
    this.title = String(this.title ?? '');
    this.params = this.params && typeof this.params === 'object' ? { ...this.params } : {};
  }
}

function normalizeDataSourceType(value: unknown): NgxViewBuilderDataSourceType {
  const normalized = String(value ?? NgxViewBuilderDataSourceTypeEnum.Rest)
    .trim()
    .toLowerCase();
  if (
    normalized === NgxViewBuilderDataSourceTypeEnum.Route ||
    normalized === NgxViewBuilderDataSourceTypeEnum.Local ||
    normalized === NgxViewBuilderDataSourceTypeEnum.Websocket ||
    normalized === NgxViewBuilderDataSourceTypeEnum.EventStream
  ) {
    return normalized;
  }
  return NgxViewBuilderDataSourceTypeEnum.Rest;
}
