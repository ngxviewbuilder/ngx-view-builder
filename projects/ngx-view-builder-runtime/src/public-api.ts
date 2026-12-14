// Public API of the runtime package.

export * from './lib/ngx-view-builder/ngx-view-builder';
export * from './lib/ngx-view-builder-runtime/ngx-view-builder-runtime';
export * from './lib/ngx-view-builder-renderer/ngx-view-builder-renderer';
export * from './lib/ngx-view-builder-validator/ngx-view-builder-validator';
export * from './lib/core/shared/models/structure/builder.model';
export * from './lib/core/shared/models/structure/element-base.model';
export * from './lib/core/shared/models/elements/public-api';
export * from './lib/core/shared/initializers/ngx-view-builder-initializer';
export * from './lib/core/shared/providers/provide-ngx-view-builder-runtime';
export * from './lib/core/shared/providers/provide-ngx-view-builder-extensions';
export * from './lib/core/shared/providers/provide-ngx-view-builder-project-layer';
export * from './lib/core/shared/providers/provide-ngx-view-builder-ui-translations';
export * from './lib/core/shared/i18n/en';
export * from './lib/core/shared/services/element-action.service';
export * from './lib/core/shared/services/ngx-view-builder-api.service';
export * from './lib/core/shared/services/ngx-view-builder-api-event-bridge';
export * from './lib/core/shared/services/ngx-view-builder-api.types';
export * from './lib/core/shared/services/element-defaults.service';
export * from './lib/core/shared/utils/describe-element';
export * from './lib/core/shared/utils/view-lint';
export * from './lib/core/shared/utils/view-json-schema';
export * from './lib/core/shared/utils/view-tool-schema';
export * from './lib/core/shared/services/ai-build-reveal.service';
export * from './lib/core/shared/services/element-placement.service';
export * from './lib/core/shared/registries/table-cell-element-registry.service';
// Lets a custom element hosted in a table cell / repeater row read its own row:
// resolveElementRowScope() for the row value and index, and
// buildElementRowRuntimeContext() for a ready template context that already
// carries `row`, `index` and every sibling field by name.
export * from './lib/core/shared/utils/row-scope';
export * from './lib/core/shared/utils/template-container';
export * from './lib/core/shared/utils/table-column-focus';
export * from './lib/core/shared/utils/element-row-context';
export * from './lib/core/shared/services/ngx-view-builder-project-layer.types';
export * from './lib/core/shared/services/ngx-view-builder-automation.service';
export * from './lib/core/shared/services/ngx-view-builder-action-executor.service';
export * from './lib/core/shared/services/ngx-view-builder-process.service';
export * from './lib/core/shared/services/ngx-view-builder-rules-engine.service';
export * from './lib/core/shared/services/ngx-view-builder-trigger-engine.service';
export * from './lib/core/shared/services/ngx-view-builder-headless.service';
export * from './lib/core/shared/services/application-locale.service';
export * from './lib/core/shared/services/expression.service';
export * from './lib/core/shared/services/validator.types';
export * from './lib/core/shared/services/event.service';
export * from './lib/core/shared/services/template-engine.service';
export * from './lib/core/shared/services/ui-translation.service';
export * from './lib/core/shared/pipes/ui-translate.pipe';
export * from './lib/core/shared/pipes/template-html.pipe';
export * from './lib/core/shared/interfaces/event.interface';
export * from './lib/core/shared/interfaces/element/element-action.interface';
export * from './lib/core/shared/interfaces/element/table.interface';
export * from './lib/core/shared/interfaces/structure.interface';
export * from './lib/core/shared/interfaces/ngx-view-builder-platform.interface';
export * from './lib/core/shared/enums/element-types.enum';
export * from './lib/core/shared/enums/header-tabs.enum';
export * from './lib/core/shared/services/creator-structure.service';
export * from './lib/core/shared/services/element-focus.service';
export * from './lib/core/shared/services/element-hover.service';
export * from './lib/core/shared/components/nvb-style-outlet/nvb-style-outlet';
export type {
  INgxViewBuilderHeaderAction,
  INgxViewBuilderHeaderActionClickEvent,
} from './lib/core/shared/interfaces/header-action.interface';
export * from './lib/core/shared/interfaces/ngx-view-builder-settings.interface';
export * from './lib/core/shared/datasets/locale-options.dataset';
export * from './lib/core/shared/components/nvb-icon/nvb-icon';
export { PropertyModel } from './lib/core/shared/models/property.model';
export { ChoiceModel } from './lib/core/shared/models/choice.model';
export * from './lib/core/shared/interfaces/structure-migration.interface';
export * from './lib/core/shared/migrations/structure-migrations';
export * from './lib/core/shared/migrations/migrate-structure';
export * from './lib/core/shared/services/structure-migration.service';
export * from './lib/core/shared/providers/provide-ngx-view-builder-migrations';
export * from './lib/core/shared/migrations/structure-migration-notice';
export * from './lib/core/standalone/nvb-scope';
export * from './lib/core/standalone/nvb-element';
export * from './lib/core/standalone/nvb-rows';
export * from './lib/core/standalone/nvb-tab';
export * from './lib/core/standalone/nvb-element-context.service';

// ---------------------------------------------------------------------------
// Internal API.
//
// These modules exist for `ngx-view-builder-designer`, which is the other half
// of the same product and is versioned in lockstep with this package. They are
// reachable from outside, but they are NOT part of the supported surface and
// change without a major version. Build against the exports above instead.
// ---------------------------------------------------------------------------

export * from './lib/core/runtime/components/runtime-dynamic-panel/runtime-dynamic-panel';
export * from './lib/core/shared/common-components/tooltip/tooltip.component';
export * from './lib/core/shared/components/column/column';
export * from './lib/core/shared/components/confirm-dialog/confirm-dialog';
export * from './lib/core/shared/components/nvb-rich-text-editor-core/nvb-rich-text-editor-core.constants';
export * from './lib/core/shared/components/nvb-rich-text-editor/nvb-rich-text-editor';
export * from './lib/core/shared/components/nvb-select/nvb-select';
export * from './lib/core/shared/components/row/row';
export * from './lib/core/shared/datasets/data-json-elements.dataset';
export * from './lib/core/shared/datasets/elements';
export * from './lib/core/shared/datasets/phone-country-options.dataset';
export * from './lib/core/shared/elements/accordion-element/accordion-element';
export * from './lib/core/shared/elements/dialog-element/dialog-element';
export * from './lib/core/shared/elements/dynamic-panel/dynamic-panel';
export * from './lib/core/shared/elements/empty-block-element/empty-block-element';
export * from './lib/core/shared/elements/page-element/page-element';
export * from './lib/core/shared/elements/panel-element/panel-element';
export * from './lib/core/shared/elements/progress-flow-element/progress-flow-element';
export * from './lib/core/shared/elements/splitter-element/splitter-element';
export * from './lib/core/shared/elements/tabs-element/tabs-element';
export * from './lib/core/shared/interfaces/element-group.interface';
export * from './lib/core/shared/interfaces/element-ref.interface';
export * from './lib/core/shared/interfaces/element/select-input.interface';
export * from './lib/core/shared/interfaces/ngx-view-builder-builder-adapter.interface';
export * from './lib/core/shared/interfaces/validator.interface';
export * from './lib/core/shared/models/elements/progress-flow.model';
export * from './lib/core/shared/models/elements/text-input.model';
export * from './lib/core/shared/models/structure/column.model';
export * from './lib/core/shared/models/structure/data-source.model';
export * from './lib/core/shared/models/structure/header.model';
export * from './lib/core/shared/models/structure/row.model';
export * from './lib/core/shared/models/structure/settings.model';
export * from './lib/core/shared/models/structure/structure.model';
export * from './lib/core/shared/pipes/dynamic-text.pipe';
export * from './lib/core/shared/registries/builder-tab-registry.service';
export * from './lib/core/shared/registries/property-panel-registry.service';
export * from './lib/core/shared/registries/data-source-editor-extension-registry.service';
export * from './lib/core/shared/registries/component-registry.service';
export * from './lib/core/shared/registries/feature-pack-registry.service';
export * from './lib/core/shared/services/data-source.service';
export * from './lib/core/shared/services/data.service';
export * from './lib/core/shared/services/dom-instrumentation.service';
export * from './lib/core/shared/services/drag-and-drop.service';
export type { ITemplateDropTransfer } from './lib/core/shared/services/drag-and-drop.types';
export * from './lib/core/shared/services/drag-auto-scroll.service';
export * from './lib/core/shared/services/elements.service';
// The two directory interfaces are re-exported by ngx-view-builder-api.service, so only
// the service itself is taken from here to keep the star exports unambiguous.
export { IconSvgService, isInlineSvgIcon } from './lib/core/shared/services/icon-svg.service';
export type { INgxViewBuilderIconNames } from './lib/core/shared/services/icon-svg.service';
export * from './lib/core/shared/services/localization.service';
export * from './lib/core/shared/utils/localization-keys';
export * from './lib/core/shared/services/markup-security.service';
export * from './lib/core/shared/services/model.service';
export * from './lib/core/shared/services/preview-renderer.service';
export * from './lib/core/shared/services/renderer.service';
export * from './lib/core/shared/services/runtime-variables.service';
export * from './lib/core/shared/services/runtime-variables.types';
export * from './lib/core/shared/services/state.service';
export * from './lib/core/shared/services/structure.service';
export * from './lib/core/shared/services/validator.service';
export * from './lib/core/shared/utils/create-uuid';
export * from './lib/core/shared/utils/dialog-drag';
export * from './lib/core/shared/utils/drag-debug';
export * from './lib/core/shared/utils/fixed-viewport';
export * from './lib/core/shared/utils/focus-key';
export { toTestIdToken, createElementTestId } from './lib/core/shared/utils/element-test-id';
export * from './lib/core/shared/utils/element-naming';
export { resolveThemeVariables } from './lib/core/shared/constants/theme-variables';
export * from './lib/core/shared/utils/responsive-width';
export * from './lib/core/shared/utils/runtime-numbering-context';
export * from './lib/core/shared/utils/structure-settings';
export * from './lib/core/shared/utils/value-utils';
export * from './lib/core/shared/utils/viewport-breakpoints';
export * from './lib/core/shared/utils/object-panel-template';
export * from './lib/core/shared/services/runtime-toast.service';
