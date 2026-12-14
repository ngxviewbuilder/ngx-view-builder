import { PropertyModel } from '@ngxviewbuilder/runtime';
import { NGX_VIEW_BUILDER_AI_TEMPLATES_CAPABILITY } from '../services/ngx-view-builder-ai-api.types';

export const NGX_VIEW_BUILDER_TEMPLATES_FEATURE_PACK_ID = 'ngx-view-builder-templates';

/** The same literal the shared layer checks, so the two can never drift apart. */
export const NGX_VIEW_BUILDER_TEMPLATES_CAPABILITY = NGX_VIEW_BUILDER_AI_TEMPLATES_CAPABILITY;

export function createTemplatesLibraryProperty(
  data?: Partial<PropertyModel>,
): PropertyModel {
  const requiredCapabilities = Array.isArray(data?.requiredCapabilities)
    ? [...data.requiredCapabilities]
    : [];

  if (!requiredCapabilities.includes(NGX_VIEW_BUILDER_TEMPLATES_CAPABILITY)) {
    requiredCapabilities.push(NGX_VIEW_BUILDER_TEMPLATES_CAPABILITY);
  }

  return new PropertyModel({
    ...data,
    requiredCapabilities,
  });
}
