import { Injectable, inject } from '@angular/core';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { textProperties } from '../datasets/properties/text-input.property';
import { phoneInputProperties } from '../datasets/properties/phone-input.property';
import { progressBarProperties } from '../datasets/properties/progress-bar.property';
import { numberProperties } from '../datasets/properties/number-input.property';
import { pageProperties } from '../datasets/properties/page.property';
import { headerProperties } from '../datasets/properties/header.property';
import { dynamicTable } from '../datasets/properties/dynamic-table.property';
import { textareaProperties } from '../datasets/properties/textarea.property';
import { selectProperties } from '../datasets/properties/select-input.property';
import { autocompleteProperties } from '../datasets/properties/autocomplete.property';
import { checkboxProperties } from '../datasets/properties/checkbox-input.property';
import { singleCheckboxProperties } from '../datasets/properties/single-checkbox.property';
import { radioInputProperties } from '../datasets/properties/radio-input.property';
import { multiSelectProperties } from '../datasets/properties/multi-select-input.property';
import { sliderProperties } from '../datasets/properties/slider.property';
import { toggleSwitchProperties } from '../datasets/properties/toggle-switch.property';
import { panelProperties } from '../datasets/properties/panel.property';
import { splitterProperties } from '../datasets/properties/splitter.property';
import { dynamicPanelProperties } from '../datasets/properties/dynamic-panel.property';
import { objectPanelProperties } from '../datasets/properties/object-panel.property';
import { emptyBlockProperties } from '../datasets/properties/empty-block.property';
import { buttonProperties } from '../datasets/properties/button.property';
import { tableProperties } from '../datasets/properties/table.property';
import { tableColumnProperties } from '../datasets/properties/table-column.property';
import { datepickerProperties } from '../datasets/properties/datepicker.property';
import { dateRangeProperties } from '../datasets/properties/date-range.property';
import { tabsProperties } from '../datasets/properties/tabs.property';
import { dialogProperties } from '../datasets/properties/dialog.property';
import { listGridProperties } from '../datasets/properties/list-grid.property';
import { richTextProperties } from '../datasets/properties/rich-text.property';
import { richTextViewerProperties } from '../datasets/properties/rich-text-viewer.property';
import { customHtmlProperties } from '../datasets/properties/custom-html.property';
import { messageCardProperties } from '../datasets/properties/message-card.property';
import { toastProperties } from '../datasets/properties/toast.property';
import { badgeProperties } from '../datasets/properties/badge.property';
import { statsCardProperties } from '../datasets/properties/stats-card.property';
import { accordionProperties } from '../datasets/properties/accordion.property';
import { progressFlowProperties } from '../datasets/properties/progress-flow.property';
import { chartProperties } from '../datasets/properties/chart.property';
import { fileUploadProperties } from '../datasets/properties/file-upload.property';
import { imageProperties } from '../datasets/properties/image.property';
import { videoProperties } from '../datasets/properties/video.property';
import { iframeProperties } from '../datasets/properties/iframe.property';
import { routerOutletProperties } from '../datasets/properties/router-outlet.property';
import { avatarProperties } from '../datasets/properties/avatar.property';
import { iconProperties } from '../datasets/properties/icon.property';
import { dividerProperties } from '../datasets/properties/divider.property';
import { spacerProperties } from '../datasets/properties/spacer.property';
import { breadcrumbsProperties } from '../datasets/properties/breadcrumbs.property';
import { navMenuProperties } from '../datasets/properties/nav-menu.property';
import { pageTitleProperties } from '../datasets/properties/page-title.property';
import { selectButtonProperties } from '../datasets/properties/select-button.property';
import { numberStepperProperties } from '../datasets/properties/number-stepper.property';
import { timePickerProperties } from '../datasets/properties/time-picker.property';
import { signaturePadProperties } from '../datasets/properties/signature-pad.property';
import { listBoxProperties } from '../datasets/properties/list-box.property';
import { applyPropertyOrganization } from '../datasets/property-organization';
import {
  EXCLUDE_FROM_DATA_JSON_KEY,
  isDataJsonCapableElementType,
} from '@ngxviewbuilder/runtime';
import { FeaturePackRegistryService } from '@ngxviewbuilder/runtime';

const DEFAULT_PROPERTY_REGISTRY: Record<string, Record<string, PropertyModel>> = {
  text: textProperties,
  phoneInput: phoneInputProperties,
  progressBar: progressBarProperties,
  textarea: textareaProperties,
  richText: richTextProperties,
  richTextViewer: richTextViewerProperties,
  customHtml: customHtmlProperties,
  htmlSnippet: customHtmlProperties,
  number: numberProperties,
  page: pageProperties,
  header: headerProperties,
  dynamicTable,
  select: selectProperties,
  autocomplete: autocompleteProperties,
  multiSelect: multiSelectProperties,
  slider: sliderProperties,
  dynamicPanel: dynamicPanelProperties,
  panel: panelProperties,
  // Laid out like a panel; only where its children's values are stored differs.
  objectPanel: objectPanelProperties,
  splitter: splitterProperties,
  emptyBlock: emptyBlockProperties,
  checkbox: checkboxProperties,
  singleCheckbox: singleCheckboxProperties,
  toggleButton: toggleSwitchProperties,
  toggleSwitch: toggleSwitchProperties,
  radio: radioInputProperties,
  selectButton: selectButtonProperties,
  numberStepper: numberStepperProperties,
  timePicker: timePickerProperties,
  signaturePad: signaturePadProperties,
  listBox: listBoxProperties,
  button: buttonProperties,
  table: tableProperties,
  tableColumn: tableColumnProperties,
  datepicker: datepickerProperties,
  dateRange: dateRangeProperties,
  tabs: tabsProperties,
  tabsPro: tabsProperties,
  dialog: dialogProperties,
  listGrid: listGridProperties,
  messageCard: messageCardProperties,
  toast: toastProperties,
  badge: badgeProperties,
  statsCard: statsCardProperties,
  accordion: accordionProperties,
  progressFlow: progressFlowProperties,
  chart: chartProperties,
  fileUpload: fileUploadProperties,
  image: imageProperties,
  video: videoProperties,
  iframe: iframeProperties,
  routerOutlet: routerOutletProperties,
  avatar: avatarProperties,
  icon: iconProperties,
  divider: dividerProperties,
  spacer: spacerProperties,
  breadcrumbs: breadcrumbsProperties,
  navMenu: navMenuProperties,
  pageTitle: pageTitleProperties,
};

@Injectable({
  providedIn: 'root',
})
export class PropertiesService {
  private featurePackRegistry = inject(FeaturePackRegistryService);

  private properties = new Map<string, Record<string, PropertyModel>>();

  private customProperties = new Map<string, Record<string, PropertyModel>>();

  private globalCustomProperties: Record<string, PropertyModel> = {};

  private isInitialized = false;

  registerProperty(force = false): void {
    if (this.isInitialized && !force) {
      return;
    }
    if (force) {
      this.properties.clear();
    }
    Object.keys(DEFAULT_PROPERTY_REGISTRY).forEach((type) => {
      this.properties.set(type, DEFAULT_PROPERTY_REGISTRY[type]);
    });
    this.customProperties.forEach((properties, type) => {
      const current = this.properties.get(type) ?? {};
      this.properties.set(type, {
        ...current,
        ...properties,
      });
    });
    this.isInitialized = true;
  }

  registerElementProperties(
    type: string,
    properties: Record<string, PropertyModel | Partial<PropertyModel>>,
    merge = true,
  ): void {
    if (!this.isInitialized) {
      this.registerProperty();
    }
    const normalizedType = String(type ?? '').trim();
    if (!normalizedType || !properties || typeof properties !== 'object') {
      return;
    }
    const normalizedProperties = this.normalizeProperties(properties);
    if (Object.keys(normalizedProperties).length === 0) {
      return;
    }
    const existingProperties = this.properties.get(normalizedType) ?? {};
    const nextProperties = merge
      ? {
          ...existingProperties,
          ...normalizedProperties,
        }
      : normalizedProperties;
    const existingCustomProperties = this.customProperties.get(normalizedType) ?? {};
    this.customProperties.set(
      normalizedType,
      merge
        ? {
            ...existingCustomProperties,
            ...normalizedProperties,
          }
        : normalizedProperties,
    );
    this.properties.set(normalizedType, nextProperties);
  }

  registerElementPropertiesMap(
    map: Record<string, Record<string, PropertyModel | Partial<PropertyModel>>>,
    merge = true,
  ): void {
    if (!map || typeof map !== 'object') {
      return;
    }
    Object.keys(map).forEach((type) => {
      this.registerElementProperties(type, map[type] ?? {}, merge);
    });
  }

  registerGlobalProperties(
    properties: Record<string, PropertyModel | Partial<PropertyModel>>,
    merge = true,
  ): void {
    const normalizedProperties = this.normalizeProperties(properties);
    if (Object.keys(normalizedProperties).length === 0) {
      return;
    }
    this.globalCustomProperties = merge
      ? {
          ...this.globalCustomProperties,
          ...normalizedProperties,
        }
      : normalizedProperties;
  }

  getProperties(type: string): Record<string, PropertyModel> {
    if (!this.isInitialized) {
      this.registerProperty();
    }
    const normalizedType = String(type ?? '').trim();
    const baseProperties = this.properties.get(normalizedType) ?? {};
    const mergedBaseProperties: Record<string, PropertyModel> = {
      ...this.globalCustomProperties,
      ...this.resolveBuiltInGlobalProperties(normalizedType),
      ...baseProperties,
    };

    return applyPropertyOrganization(
      normalizedType,
      this.filterUnavailableProperties(mergedBaseProperties),
    );
  }

  /**
   * Properties the library adds to every element of a given kind, without each
   * element's own dataset having to repeat them.
   */
  private resolveBuiltInGlobalProperties(type: string): Record<string, PropertyModel> {
    if (!isDataJsonCapableElementType(type)) {
      return {};
    }
    return {
      [EXCLUDE_FROM_DATA_JSON_KEY]: new PropertyModel({
        order: 950,
        label: 'Keep out of data JSON',
        type: 'checkbox',
        category: 'dataSet',
        hint: 'The field still works and validates, its answer is just not sent with the result.',
      }),
    };
  }

  private normalizeProperties(
    properties: Record<string, PropertyModel | Partial<PropertyModel>>,
  ): Record<string, PropertyModel> {
    const normalized: Record<string, PropertyModel> = {};
    Object.keys(properties).forEach((key) => {
      const name = String(key ?? '').trim();
      if (!name) {
        return;
      }
      const value = properties[key];
      if (!value) {
        return;
      }
      normalized[name] = value instanceof PropertyModel ? value : new PropertyModel(value);
    });
    return normalized;
  }

  private filterUnavailableProperties(
    properties: Record<string, PropertyModel>,
  ): Record<string, PropertyModel> {
    return Object.fromEntries(
      Object.entries(properties).filter(([, property]) => this.isPropertyAvailable(property)),
    );
  }

  private isPropertyAvailable(property: PropertyModel | null | undefined): boolean {
    if (!property) {
      return false;
    }

    const requiredFeaturePacks = [
      ...(Array.isArray(property.requiredFeaturePacks) ? property.requiredFeaturePacks : []),
      ...(Array.isArray(property.requiredPlugins) ? property.requiredPlugins : []),
    ];
    const requiredCapabilities = [
      ...(Array.isArray(property.requiredCapabilities) ? property.requiredCapabilities : []),
      ...(Array.isArray(property.requiredPluginCapabilities)
        ? property.requiredPluginCapabilities
        : []),
    ];

    const hasRequiredFeaturePacks = requiredFeaturePacks.every((featurePackId) =>
      this.featurePackRegistry.hasFeaturePack(featurePackId),
    );
    const hasRequiredCapabilities = requiredCapabilities.every((capability) =>
      this.featurePackRegistry.hasCapability(capability),
    );

    return hasRequiredFeaturePacks && hasRequiredCapabilities;
  }
}
