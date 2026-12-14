import { Injectable, Type } from '@angular/core';
import { ElementTypesEnum } from '../../shared/enums/element-types.enum';
import { RuntimeComponentRegistryService } from '../registries/runtime-component-registry.service';

@Injectable({
  providedIn: 'root',
})
export class RuntimeLazyElementLoaderService {
  private readonly loadedComponents = new Map<string, Type<any>>();
  private readonly pendingLoads = new Map<string, Promise<Type<any> | null>>();

  constructor(private readonly runtimeRegistry: RuntimeComponentRegistryService) {}

  async load(type: string | null | undefined): Promise<Type<any> | null> {
    const normalizedType = String(type ?? '').trim();
    if (!normalizedType) {
      return null;
    }
    const runtimeComponent = this.runtimeRegistry.getComponent(normalizedType);
    if (runtimeComponent) {
      this.loadedComponents.set(normalizedType, runtimeComponent);
      return runtimeComponent;
    }
    const cached = this.loadedComponents.get(normalizedType);
    if (cached) {
      return cached;
    }
    const pending = this.pendingLoads.get(normalizedType);
    if (pending) {
      return await pending;
    }
    const loader = BUILT_IN_RUNTIME_COMPONENT_LOADERS[normalizedType];
    if (!loader) {
      return null;
    }
    const loadPromise = loader()
      .then((component) => {
        if (component) {
          this.loadedComponents.set(normalizedType, component);
        }
        this.pendingLoads.delete(normalizedType);
        return component;
      })
      .catch((error): Type<any> | null => {
        this.pendingLoads.delete(normalizedType);
        console.error(
          `[RuntimeLazyElementLoader] Failed to load component for type "${normalizedType}".`,
          error,
        );
        return null;
      });
    this.pendingLoads.set(normalizedType, loadPromise);
    return await loadPromise;
  }

  getLoaded(type: string | null | undefined): Type<any> | null {
    const normalizedType = String(type ?? '').trim();
    if (!normalizedType) {
      return null;
    }
    return (
      this.runtimeRegistry.getComponent(normalizedType) ??
      this.loadedComponents.get(normalizedType) ??
      null
    );
  }

  /**
   * Loads every component a structure can render before the first paint. Nested
   * definitions count: a dynamic panel's `template` and a dynamic table's `columns`
   * hold elements of their own, and leaving those out puts the pop-in right back
   * inside the containers.
   */
  async preloadStructure(structure: unknown): Promise<void> {
    const elementsMap = (structure as { elements?: unknown } | null)?.elements;
    if (!elementsMap || typeof elementsMap !== 'object') {
      return;
    }
    const types: string[] = [];
    const collect = (candidate: unknown): void => {
      if (!candidate || typeof candidate !== 'object') {
        return;
      }
      if (Array.isArray(candidate)) {
        candidate.forEach(collect);
        return;
      }
      const record = candidate as Record<string, unknown>;
      const type = String(record['type'] ?? '').trim();
      if (type) {
        types.push(type);
      }
      collect(record['template']);
      collect(record['columns']);
    };
    Object.values(elementsMap as Record<string, unknown>).forEach(collect);
    await this.preload(types);
  }

  async preload(types: Array<string | null | undefined>): Promise<void> {
    if (!Array.isArray(types) || types.length === 0) {
      return;
    }
    const uniqueTypes = Array.from(
      new Set(types.map((type) => String(type ?? '').trim()).filter((type) => Boolean(type))),
    );
    if (uniqueTypes.length === 0) {
      return;
    }
    await Promise.all(uniqueTypes.map((type) => this.load(type)));
  }
}

const BUILT_IN_RUNTIME_COMPONENT_LOADERS: Record<string, () => Promise<Type<any> | null>> = {
  [ElementTypesEnum.TEXT]: () =>
    import('../../shared/elements/text-element/text-element').then((m) => m.TextElement),
  [ElementTypesEnum.PHONE_INPUT]: () =>
    import('../../shared/elements/phone-input-element/phone-input-element').then(
      (m) => m.PhoneInputElement,
    ),
  [ElementTypesEnum.NUMBER]: () =>
    import('../../shared/elements/number-element/number-element').then((m) => m.NumberElement),
  [ElementTypesEnum.TEXTAREA]: () =>
    import('../../shared/elements/textarea-element/textarea-element').then(
      (m) => m.TextAreaElement,
    ),
  [ElementTypesEnum.RICH_TEXT]: () =>
    import('../../shared/elements/rich-text-element/rich-text-element').then(
      (m) => m.RichTextElement,
    ),
  [ElementTypesEnum.RICH_TEXT_VIEWER]: () =>
    import('../../shared/elements/rich-text-element/rich-text-element').then(
      (m) => m.RichTextElement,
    ),
  [ElementTypesEnum.CUSTOM_HTML]: () =>
    import('../../shared/elements/custom-html-element/custom-html-element').then(
      (m) => m.CustomHtmlElement,
    ),
  [ElementTypesEnum.HTML_SNIPPET]: () =>
    import('../../shared/elements/custom-html-element/custom-html-element').then(
      (m) => m.CustomHtmlElement,
    ),
  [ElementTypesEnum.DATEPICKER]: () =>
    import('../../shared/elements/datepicker-element/datepicker-element').then(
      (m) => m.DatepickerElement,
    ),
  [ElementTypesEnum.DATE_RANGE]: () =>
    import('../../shared/elements/date-range-element/date-range-element').then(
      (m) => m.DateRangeElement,
    ),
  [ElementTypesEnum.BUTTON]: () =>
    import('../../shared/elements/button-element/button-element').then((m) => m.ButtonElement),
  [ElementTypesEnum.SELECT_BUTTON]: () =>
    import('../../shared/elements/select-button-element/select-button-element').then(
      (m) => m.SelectButtonElement,
    ),
  [ElementTypesEnum.RADIO]: () =>
    import('../../shared/elements/radio-element/radio-element').then((m) => m.RadioElement),
  [ElementTypesEnum.CHECKBOX]: () =>
    import('../../shared/elements/checkbox-element/checkbox-element').then(
      (m) => m.CheckboxElement,
    ),
  [ElementTypesEnum.SINGLE_CHECKBOX]: () =>
    import('../../shared/elements/single-checkbox-element/single-checkbox-element').then(
      (m) => m.SingleCheckboxElement,
    ),
  [ElementTypesEnum.SLIDER]: () =>
    import('../../shared/elements/slider-element/slider-element').then((m) => m.SliderElement),
  [ElementTypesEnum.PROGRESS_BAR]: () =>
    import('../../shared/elements/progress-bar-element/progress-bar-element').then(
      (m) => m.ProgressBarElement,
    ),
  [ElementTypesEnum.TOGGLE_BUTTON]: () =>
    import('../../shared/elements/toggle-switch-element/toggle-switch-element').then(
      (m) => m.ToggleSwitchElement,
    ),
  [ElementTypesEnum.TOGGLE_SWITCH]: () =>
    import('../../shared/elements/toggle-switch-element/toggle-switch-element').then(
      (m) => m.ToggleSwitchElement,
    ),
  [ElementTypesEnum.DYNAMIC_TABLE]: () =>
    import('../../shared/elements/dynamic-table-element/dynamic-table-element').then(
      (m) => m.DynamicTableElement,
    ),
  [ElementTypesEnum.TABLE]: () =>
    import('../../shared/elements/table-element/table-element').then((m) => m.TableElement),
  [ElementTypesEnum.LIST_GRID]: () =>
    import('../../shared/elements/list-grid-element/list-grid-element').then(
      (m) => m.ListGridElement,
    ),
  [ElementTypesEnum.SELECT]: () =>
    import('../../shared/elements/select-element/select-element').then((m) => m.SelectElement),
  [ElementTypesEnum.AUTOCOMPLETE]: () =>
    import('../../shared/elements/autocomplete-element/autocomplete-element').then(
      (m) => m.AutocompleteElement,
    ),
  [ElementTypesEnum.MULTI_SELECT]: () =>
    import('../../shared/elements/multi-select-element/multi-select-element').then(
      (m) => m.MultiSelectElement,
    ),
  [ElementTypesEnum.MESSAGE_CARD]: () =>
    import('../../shared/elements/message-card-element/message-card-element').then(
      (m) => m.MessageCardElement,
    ),
  [ElementTypesEnum.TOAST]: () =>
    import('../../shared/elements/toast-element/toast-element').then((m) => m.ToastElement),
  [ElementTypesEnum.BADGE]: () =>
    import('../../shared/elements/badge-element/badge-element').then((m) => m.BadgeElement),
  [ElementTypesEnum.STATS_CARD]: () =>
    import('../../shared/elements/stats-card-element/stats-card-element').then(
      (m) => m.StatsCardElement,
    ),
  [ElementTypesEnum.CHART]: () =>
    import('../../shared/elements/chart-element/chart-element').then((m) => m.ChartElement),
  [ElementTypesEnum.FILE_UPLOAD]: () =>
    import('../../shared/elements/file-upload-element/file-upload-element').then(
      (m) => m.FileUploadElement,
    ),
  [ElementTypesEnum.IMAGE]: () =>
    import('../../shared/elements/image-element/image-element').then((m) => m.ImageElement),
  [ElementTypesEnum.VIDEO]: () =>
    import('../../shared/elements/video-element/video-element').then((m) => m.VideoElement),
  [ElementTypesEnum.IFRAME]: () =>
    import('../../shared/elements/iframe-element/iframe-element').then((m) => m.IframeElement),
  [ElementTypesEnum.ROUTER_OUTLET]: () =>
    import('../../shared/elements/router-outlet-element/router-outlet-element').then(
      (m) => m.RouterOutletElement,
    ),
  [ElementTypesEnum.AVATAR]: () =>
    import('../../shared/elements/avatar-element/avatar-element').then((m) => m.AvatarElement),
  [ElementTypesEnum.ICON]: () =>
    import('../../shared/elements/icon-element/icon-element').then((m) => m.IconElement),
  [ElementTypesEnum.DIVIDER]: () =>
    import('../../shared/elements/divider-element/divider-element').then((m) => m.DividerElement),
  [ElementTypesEnum.SPACER]: () =>
    import('../../shared/elements/spacer-element/spacer-element').then((m) => m.SpacerElement),
  [ElementTypesEnum.NAV_MENU]: () =>
    import('../../shared/elements/nav-menu-element/nav-menu-element').then((m) => m.NavMenuElement),
  [ElementTypesEnum.BREADCRUMBS]: () =>
    import('../../shared/elements/breadcrumbs-element/breadcrumbs-element').then(
      (m) => m.BreadcrumbsElement,
    ),
  [ElementTypesEnum.PAGE_TITLE]: () =>
    import('../../shared/elements/page-title-element/page-title-element').then(
      (m) => m.PageTitleElement,
    ),
  [ElementTypesEnum.NUMBER_STEPPER]: () =>
    import('../../shared/elements/number-stepper-element/number-stepper-element').then(
      (m) => m.NumberStepperElement,
    ),
  [ElementTypesEnum.TIME_PICKER]: () =>
    import('../../shared/elements/time-picker-element/time-picker-element').then(
      (m) => m.TimePickerElement,
    ),
  [ElementTypesEnum.SIGNATURE_PAD]: () =>
    import('../../shared/elements/signature-pad-element/signature-pad-element').then(
      (m) => m.SignaturePadElement,
    ),
  [ElementTypesEnum.LIST_BOX]: () =>
    import('../../shared/elements/list-box-element/list-box-element').then((m) => m.ListBoxElement),
};
