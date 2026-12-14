import { APP_INITIALIZER, EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import {
  INgxViewBuilderExtensionsConfig,
  NgxViewBuilderApiService,
} from '../services/ngx-view-builder-api.service';

export type NgxViewBuilderExtensionsFactory =
  | INgxViewBuilderExtensionsConfig
  | null
  | undefined
  | (() =>
      | INgxViewBuilderExtensionsConfig
      | null
      | undefined
      | Promise<INgxViewBuilderExtensionsConfig | null | undefined>);

export function provideNgxViewBuilderExtensions(
  configOrFactory: NgxViewBuilderExtensionsFactory,
): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: APP_INITIALIZER,
      multi: true,
      deps: [NgxViewBuilderApiService],
      useFactory: (ngxViewBuilderApi: NgxViewBuilderApiService) => {
        return async () => {
          const resolvedConfig =
            typeof configOrFactory === 'function'
              ? await (
                  configOrFactory as () =>
                    | INgxViewBuilderExtensionsConfig
                    | null
                    | undefined
                    | Promise<INgxViewBuilderExtensionsConfig | null | undefined>
                )()
              : configOrFactory;

          await ngxViewBuilderApi.registerExtensionsAsync(resolvedConfig);
        };
      },
    },
  ]);
}
