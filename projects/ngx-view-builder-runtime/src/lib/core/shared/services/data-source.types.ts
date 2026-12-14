import {
  NgxViewBuilderDataSourceTypeEnum,
  NgxViewBuilderWebsocketMessageMode,
} from '../interfaces/structure.interface';

export type PreparedSource =
  | {
      type: NgxViewBuilderDataSourceTypeEnum.Rest;

      method: string;

      url: string;

      payload: unknown;

      responseType?: 'json' | 'text' | 'blob' | 'arraybuffer';

      observeResponse?: boolean;

      cacheKey: string;
    }
  | {
      type: NgxViewBuilderDataSourceTypeEnum.Websocket;

      /** Source name, so the live connection can publish its status under `__socket.<name>`. */
      name: string;

      url: string;

      protocols: string[];

      message: unknown;

      messagePath: string;

      messageMode: NgxViewBuilderWebsocketMessageMode;

      cacheKey: string;
    }
  | {
      type: NgxViewBuilderDataSourceTypeEnum.EventStream;

      /** Source name, so the live connection can publish its status under `__socket.<name>`. */
      name: string;

      url: string;

      /** Event types this source listens to; empty takes every event. */
      events: string[];

      messagePath: string;

      messageMode: NgxViewBuilderWebsocketMessageMode;

      cacheKey: string;
    }
  | {
      type: NgxViewBuilderDataSourceTypeEnum.Local | NgxViewBuilderDataSourceTypeEnum.Route;

      data: unknown;

      cacheKey: string;
    };
