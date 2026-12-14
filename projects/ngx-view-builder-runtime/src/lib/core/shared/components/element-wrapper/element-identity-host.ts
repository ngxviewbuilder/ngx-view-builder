/**
 * The identity attributes `element-wrapper` puts on every field it renders, as host
 * bindings for the elements that do not go through it.
 *
 * Containers - panel, tabs, accordion, dialog, splitter, page, dynamicPanel - render
 * their own shell instead of a field wrapper, which left them with no name, no data
 * path and no test id in the DOM. That is not only a testing gap: `getElementDom()`
 * resolves an element by exactly these attributes, so it returned null for every one
 * of them.
 *
 * Spread into a component's `host`, e.g. `host: { ...NVB_ELEMENT_IDENTITY_HOST }`.
 * The expressions are evaluated against the component, so it must expose a `model`
 * signal - every element component does.
 */
export const NVB_ELEMENT_IDENTITY_HOST = {
  '[attr.data-nvb-element-name]': 'model()?.name || null',
  '[attr.data-nvb-data-path]': 'model()?.dataPath || null',
  '[attr.data-nvb-element-type]': 'model()?.type || null',
  // Same token as the wrapper's: the data path, so a container inside a repeater row
  // is addressable per row rather than once per column definition.
  '[attr.data-testid]':
    "(model()?.dataPath || model()?.name) ? 'nvb-element-' + (model()?.dataPath || model()?.name) : null",
} as const;
