# Runtime Services

This folder contains runtime-only helpers.

## Service map

- `runtime-render-settings.service.ts`
  Runtime feature flags and configuration checks that affect how rendering should behave.
- `runtime-lazy-element-loader.service.ts`
  Dynamically resolves runtime components, including built-in lazy imports and registry-provided custom runtime components.

## Related folders

- `../registries/runtime-component-registry.service.ts`
  Registry for runtime-only custom component mappings.
- `../components`
  Runtime host components that consume these services.

## Runtime loading flow

1. Runtime components read render settings from `runtime-render-settings.service.ts`.
2. If lazy rendering is enabled, `runtime-lazy-element-loader.service.ts` resolves the component type.
3. The loader first checks the runtime registry, then built-in lazy imports.
4. Resolved components are cached for subsequent renders.
