import {
  ENVIRONMENT_INITIALIZER,
  EnvironmentProviders,
  inject,
  makeEnvironmentProviders,
} from '@angular/core';
import {
  ForgeInitializerService,
  IForgeInitializerOptions,
} from '../initializers/ngx-view-builder-initializer';

export function provideNgxViewBuilderRuntime(options?: IForgeInitializerOptions): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: ENVIRONMENT_INITIALIZER,
      multi: true,
      useValue: () => {
        inject(ForgeInitializerService).load(options);
      },
    },
  ]);
}
