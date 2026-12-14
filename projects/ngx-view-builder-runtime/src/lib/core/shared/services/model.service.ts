import {
  EventEmitter as NgEventEmitter,
  inject,
  Injectable,
  Type,
} from '@angular/core';
import { EventEmitter } from '../events/event-emitter';
import { TextInputModel } from '../models/elements/text-input.model';
import { NumberInputModel } from '../models/elements/number-input.model';
import { PhoneInputModel } from '../models/elements/phone-input.model';
import { ProgressBarModel } from '../models/elements/progress-bar.model';
import { ElementBaseModel } from '../models/structure/element-base.model';
import { PageElementModel } from '../models/structure/page-element.model';
import { DataService } from './data.service';
import { DynamicTableModel } from '../models/elements/dynamic-table.model';
import { TextAreaModel } from '../models/elements/textarea.model';
import { SelectInputModel } from '../models/elements/select-input.model';
import { AutocompleteModel } from '../models/elements/autocomplete.model';
import { DynamicPanelModel } from '../models/elements/dynamic-panel.model';
import { CheckboxInputModel } from '../models/elements/checkbox-input.model';
import { RadioInputModel } from '../models/elements/radio-input.model';
import { MultiSelectInputModel } from '../models/elements/multi-select-input.model';
import { SingleCheckboxModel } from '../models/elements/single-checkbox.model';
import { SliderModel } from '../models/elements/slider.model';
import { ToggleSwitchModel } from '../models/elements/toggle-switch.model';
import { PanelModel } from '../models/elements/panel.model';
import { ObjectPanelModel } from '../models/elements/object-panel.model';
import { SplitterModel } from '../models/elements/splitter.model';
import { EmptyBlockModel } from '../models/elements/empty-block.model';
import { ButtonModel } from '../models/elements/button.model';
import { TableModel } from '../models/elements/table.model';
import { DatePickerModel } from '../models/elements/datepicker.model';
import { DateRangeModel } from '../models/elements/date-range.model';
import { TabsModel } from '../models/elements/tabs.model';
import { DialogModel } from '../models/elements/dialog.model';
import { ListGridModel } from '../models/elements/list-grid.model';
import { RichTextModel } from '../models/elements/rich-text.model';
import { CustomHtmlModel } from '../models/elements/custom-html.model';
import { MessageCardModel } from '../models/elements/message-card.model';
import { ToastModel } from '../models/elements/toast.model';
import { BadgeModel } from '../models/elements/badge.model';
import { StatsCardModel } from '../models/elements/stats-card.model';
import { AccordionModel } from '../models/elements/accordion.model';
import { ProgressFlowModel } from '../models/elements/progress-flow.model';
import { ChartModel } from '../models/elements/chart.model';
import { FileUploadModel } from '../models/elements/file-upload.model';
import { ImageModel } from '../models/elements/image.model';
import { VideoModel } from '../models/elements/video.model';
import { IframeModel } from '../models/elements/iframe.model';
import { RouterOutletModel } from '../models/elements/router-outlet.model';
import { AvatarModel } from '../models/elements/avatar.model';
import { IconModel } from '../models/elements/icon.model';
import { DividerModel } from '../models/elements/divider.model';
import { SpacerModel } from '../models/elements/spacer.model';
import { BreadcrumbsModel } from '../models/elements/breadcrumbs.model';
import { NavMenuModel } from '../models/elements/nav-menu.model';
import { PageTitleModel } from '../models/elements/page-title.model';
import { SelectButtonModel } from '../models/elements/select-button.model';
import { NumberStepperModel } from '../models/elements/number-stepper.model';
import { TimePickerModel } from '../models/elements/time-picker.model';
import { SignaturePadModel } from '../models/elements/signature-pad.model';
import { ListBoxModel } from '../models/elements/list-box.model';
import { ElementDefaultsService } from './element-defaults.service';
import { getIgnoredKeys } from '../utils/ignore-in-json.decorator';
import { cloneValue } from '../utils/value-utils';
import { IElementDataSource } from '../interfaces/structure.interface';

export interface ICreateModelOptions {
  /**
   * Skips the host defaults registered through `api.defaults()`. Used wherever
   * the *built-in* shape of a type is what matters - the export diff in
   * RendererService.toObject, and `resetProperty` in the public API - so those
   * stay independent of whatever the host configured.
   */
  skipTypeDefaults?: boolean;
}

@Injectable({
  providedIn: 'root',
})
export class ModelService {
  dataService = inject(DataService);

  private elementDefaultsService = inject(ElementDefaultsService);

  private builtInDefaultsCache = new Map<string, Record<string, unknown>>();

  private modelMap: Record<string, Type<ElementBaseModel>> = {
    text: TextInputModel,
    phoneInput: PhoneInputModel,
    progressBar: ProgressBarModel,
    number: NumberInputModel,
    textarea: TextAreaModel,
    richText: RichTextModel,
    richTextViewer: RichTextModel,
    customHtml: CustomHtmlModel,
    htmlSnippet: CustomHtmlModel,
    page: PageElementModel,
    dynamicTable: DynamicTableModel,
    select: SelectInputModel,
    autocomplete: AutocompleteModel,
    multiSelect: MultiSelectInputModel,
    slider: SliderModel,
    panel: PanelModel,
    objectPanel: ObjectPanelModel,
    splitter: SplitterModel,
    emptyBlock: EmptyBlockModel,
    dynamicPanel: DynamicPanelModel,
    checkbox: CheckboxInputModel,
    singleCheckbox: SingleCheckboxModel,
    toggleButton: ToggleSwitchModel,
    toggleSwitch: ToggleSwitchModel,
    radio: RadioInputModel,
    selectButton: SelectButtonModel,
    numberStepper: NumberStepperModel,
    timePicker: TimePickerModel,
    signaturePad: SignaturePadModel,
    listBox: ListBoxModel,
    tabs: TabsModel,
    dialog: DialogModel,
    listGrid: ListGridModel,
    button: ButtonModel,
    table: TableModel,
    datepicker: DatePickerModel,
    dateRange: DateRangeModel,
    messageCard: MessageCardModel,
    toast: ToastModel,
    badge: BadgeModel,
    statsCard: StatsCardModel,
    accordion: AccordionModel,
    progressFlow: ProgressFlowModel,
    tabsPro: TabsModel,
    chart: ChartModel,
    fileUpload: FileUploadModel,
    image: ImageModel,
    video: VideoModel,
    iframe: IframeModel,
  routerOutlet: RouterOutletModel,
    avatar: AvatarModel,
    icon: IconModel,
    divider: DividerModel,
    spacer: SpacerModel,
    breadcrumbs: BreadcrumbsModel,
    navMenu: NavMenuModel,
    pageTitle: PageTitleModel,
  };

  registerModel(type: string, modelClass: Type<ElementBaseModel>): void {
    const normalizedType = String(type ?? '').trim();
    if (!normalizedType || !modelClass) {
      return;
    }
    this.modelMap[normalizedType] = modelClass;
  }

  registerModels(map: Record<string, Type<ElementBaseModel>>): void {
    if (!map || typeof map !== 'object') {
      return;
    }
    Object.keys(map).forEach((type) => {
      this.registerModel(type, map[type] as Type<ElementBaseModel>);
    });
  }

  createModel(
    type: string,
    data?: Partial<unknown>,
    options?: ICreateModelOptions,
  ): ElementBaseModel {
    const normalizedType = String(type ?? '').trim();
    const detachedData = this.detachFromSourceModel(data);
    const payload = options?.skipTypeDefaults
      ? detachedData
      : this.applyTypeDefaults(normalizedType, detachedData);
    const ModelClass = this.modelMap[normalizedType];
    if (!ModelClass) {
      console.warn(`Unknown form element type: ${normalizedType}. Using TextInputModel fallback.`);
      return new TextInputModel(payload);
    }
    return new ModelClass(payload, this.dataService);
  }

  /**
   * Strips the live, per-instance members out of a payload that was spread off
   * another model.
   *
   * Every repeater builds its row models by spreading the template model -
   * `createModel(column.type, { ...column, dataPath, ... })` - and every model
   * constructor runs `Object.assign(this, data)` *after* its own field
   * initializers. Whatever the spread carries therefore overwrites the fresh
   * members the class just made, and the row silently ends up pointing at the
   * template's:
   *
   * - `EventEmitter`s, so `onDataSourceChanged.fire()` for row 2 also runs the
   *   handler every other row registered on that same emitter. One row's option
   *   response then lands in all of them, which is exactly the classifier
   *   bleeding between `dynamicTable` / `dynamicPanel` rows.
   * - `dataSource` config object, so editing one row's source edits them all.
   *
   * Dropping the emitters lets each model keep the one its own field
   * initializer made; the config objects are copied so a row owns its own.
   * Keys that are meant to be shared - `parentElement`, `dataService`, the
   * resolved `dataSource.source` - are passed through untouched.
   */
  private detachFromSourceModel(data?: Partial<unknown>): Partial<unknown> | undefined {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return data;
    }
    const source = data as Record<string, unknown>;
    let detached: Record<string, unknown> | null = null;
    const write = (key: string, value: unknown): void => {
      detached ??= { ...source };
      if (value === undefined) {
        delete detached[key];
        return;
      }
      detached[key] = value;
    };
    Object.keys(source).forEach((key) => {
      const value = source[key];
      if (this.isLiveEmitter(value)) {
        write(key, undefined);
        return;
      }
      if (key === 'dataSource' && value && typeof value === 'object') {
        write(key, this.copyElementDataSource(value as IElementDataSource));
        return;
      }
      if (key === 'options' && Array.isArray(value)) {
        write(key, cloneValue(value));
      }
    });
    return (detached ?? source) as Partial<unknown>;
  }

  private isLiveEmitter(value: unknown): boolean {
    return value instanceof EventEmitter || value instanceof NgEventEmitter;
  }

  /**
   * A copy the row owns, except for `source`: that one is the resolved
   * `DataSourceModel` the renderer hangs off the config, and it is shared on
   * purpose - one definition, many readers.
   */
  private copyElementDataSource(dataSource: IElementDataSource): IElementDataSource {
    const copy: IElementDataSource = { ...dataSource };
    if (Array.isArray(dataSource.params)) {
      copy.params = dataSource.params.map((param) =>
        param && typeof param === 'object' ? { ...param } : param,
      );
    }
    if (Array.isArray(dataSource.refreshPaths)) {
      copy.refreshPaths = [...dataSource.refreshPaths];
    }
    return copy;
  }

  /**
   * The values a type carries straight out of its model class, with no host
   * defaults and no structure data mixed in. Cached per type: building one means
   * instantiating the model, and `resetProperty` / export diffing ask often.
   */
  getBuiltInDefaults(type: string): Record<string, unknown> {
    const normalizedType = String(type ?? '').trim();
    if (!normalizedType) {
      return {};
    }
    const cached = this.builtInDefaultsCache.get(normalizedType);
    if (cached) {
      return cached;
    }
    let bag: Record<string, unknown> = {};
    try {
      const defaultInstance = this.createModel(normalizedType, {}, {
        skipTypeDefaults: true,
      }) as Record<string, unknown>;
      const ignored = new Set(getIgnoredKeys(defaultInstance));
      Object.keys(defaultInstance).forEach((key) => {
        const value = defaultInstance[key];
        if (ignored.has(key) || typeof value === 'function' || value === undefined) {
          return;
        }
        bag[key] = value;
      });
    } catch {
      bag = {};
    }
    // The base model declares its state flags without an initializer; their built-in
    // value is still "off", and a reset has to land there rather than on undefined.
    ['hidden', 'disabled', 'readOnly', 'required'].forEach((key) => {
      if (!(key in bag)) {
        bag[key] = false;
      }
    });
    this.builtInDefaultsCache.set(normalizedType, bag);
    return bag;
  }

  hasModel(type: string): boolean {
    return Boolean(this.modelMap[String(type ?? '').trim()]);
  }

  getRegisteredTypes(): string[] {
    return Object.keys(this.modelMap);
  }

  /**
   * Host defaults only fill keys the incoming data leaves `undefined`, so a value
   * the author saved in the structure always wins. Because the merged payload is
   * handed to the model constructor, a host default does override the class field
   * default it replaces - which is the point of the defaults layer.
   */
  private applyTypeDefaults(type: string, data?: Partial<unknown>): Partial<unknown> | undefined {
    const typeDefaults = this.elementDefaultsService.getForType(type);
    if (!typeDefaults) {
      return data;
    }
    const payload: Record<string, unknown> =
      data && typeof data === 'object' ? { ...(data as Record<string, unknown>) } : {};
    Object.entries(typeDefaults).forEach(([key, value]) => {
      if (payload[key] === undefined) {
        payload[key] = value;
      }
    });
    return payload as Partial<unknown>;
  }
}
