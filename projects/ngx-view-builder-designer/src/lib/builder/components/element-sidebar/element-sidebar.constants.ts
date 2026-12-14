export const SIDEBAR_OPEN_NODES_KEY = 'sidebar_open_nodes';

export const SIDEBAR_COPIES_KEY = 'sidebar_copies_v1';

export const ELEMENT_SIDEBAR_RUNTIME_SKIP_KEYS = new Set<string>([
  'dataService',
  'modelService',
  'onElementChanging',
  'onElementChanged',
  'onOptionChanged',
  'onDataSourceChanged',
  'afterDataSourceLoad',
  'parentElement',
  'structureService',
  '_structure',
  '_previewStructure',
  'onStructureChanged',
]);
