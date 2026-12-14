import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import {
  INgxViewBuilderProjectLayer,
  NGX_VIEW_BUILDER_PROJECT_LAYER,
} from '../services/ngx-view-builder-project-layer.types';

export function provideNgxViewBuilderProjectLayer(
  layerOrLayers:
    | INgxViewBuilderProjectLayer
    | null
    | undefined
    | ReadonlyArray<INgxViewBuilderProjectLayer | null | undefined>,
): EnvironmentProviders {
  const layers = Array.isArray(layerOrLayers) ? layerOrLayers : [layerOrLayers];

  return makeEnvironmentProviders(
    layers
      .filter((layer): layer is INgxViewBuilderProjectLayer => Boolean(layer))
      .map((layer) => ({
        provide: NGX_VIEW_BUILDER_PROJECT_LAYER,
        multi: true,
        useValue: layer,
      })),
  );
}

export function provideNgxViewBuilderProjectLayers(
  ...layers: Array<INgxViewBuilderProjectLayer | null | undefined>
): EnvironmentProviders {
  return provideNgxViewBuilderProjectLayer(layers);
}
