import { BuilderModel } from '@ngxviewbuilder/runtime';
import { loadDemoPageJson } from './demo-config';

export function createDemoBuilderModel(): BuilderModel {
  const model = new BuilderModel();
  const json = loadDemoPageJson();
  if (json && Object.keys(json.elements ?? {}).length > 0) {
    model.setJson(JSON.stringify(json));
  }
  return model;
}
