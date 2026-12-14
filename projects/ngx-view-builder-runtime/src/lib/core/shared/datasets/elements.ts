import { AccordionElement } from '../elements/accordion-element/accordion-element';
import { NumberStepperElement } from '../elements/number-stepper-element/number-stepper-element';
import { TimePickerElement } from '../elements/time-picker-element/time-picker-element';
import { SignaturePadElement } from '../elements/signature-pad-element/signature-pad-element';
import { ListBoxElement } from '../elements/list-box-element/list-box-element';
import { AutocompleteElement } from '../elements/autocomplete-element/autocomplete-element';
import { BadgeElement } from '../elements/badge-element/badge-element';
import { ButtonElement } from '../elements/button-element/button-element';
import { NavMenuElement } from '../elements/nav-menu-element/nav-menu-element';
import { ChartElement } from '../elements/chart-element/chart-element';
import { CheckboxElement } from '../elements/checkbox-element/checkbox-element';
import { CustomHtmlElement } from '../elements/custom-html-element/custom-html-element';
import { DatepickerElement } from '../elements/datepicker-element/datepicker-element';
import { DateRangeElement } from '../elements/date-range-element/date-range-element';
import { DividerElement } from '../elements/divider-element/divider-element';
import { DialogElement } from '../elements/dialog-element/dialog-element';
import { DynamicPanel } from '../elements/dynamic-panel/dynamic-panel';
import { DynamicTableElement } from '../elements/dynamic-table-element/dynamic-table-element';
import { EmptyBlockElement } from '../elements/empty-block-element/empty-block-element';
import { FileUploadElement } from '../elements/file-upload-element/file-upload-element';
import { IframeElement } from '../elements/iframe-element/iframe-element';
import { RouterOutletElement } from '../elements/router-outlet-element/router-outlet-element';
import { ImageElement } from '../elements/image-element/image-element';
import { VideoElement } from '../elements/video-element/video-element';
import { ListGridElement } from '../elements/list-grid-element/list-grid-element';
import { MessageCardElement } from '../elements/message-card-element/message-card-element';
import { MultiSelectElement } from '../elements/multi-select-element/multi-select-element';
import { NumberElement } from '../elements/number-element/number-element';
import { PhoneInputElement } from '../elements/phone-input-element/phone-input-element';
import { ProgressBarElement } from '../elements/progress-bar-element/progress-bar-element';
import { ProgressFlowElement } from '../elements/progress-flow-element/progress-flow-element';
import { RadioElement } from '../elements/radio-element/radio-element';
import { RichTextElement } from '../elements/rich-text-element/rich-text-element';
import { SelectElement } from '../elements/select-element/select-element';
import { SelectButtonElement } from '../elements/select-button-element/select-button-element';
import { SingleCheckboxElement } from '../elements/single-checkbox-element/single-checkbox-element';
import { SliderElement } from '../elements/slider-element/slider-element';
import { SpacerElement } from '../elements/spacer-element/spacer-element';
import { SplitterElement } from '../elements/splitter-element/splitter-element';
import { StatsCardElement } from '../elements/stats-card-element/stats-card-element';
import { TableElement } from '../elements/table-element/table-element';
import { TabsElement } from '../elements/tabs-element/tabs-element';
import { TextElement } from '../elements/text-element/text-element';
import { TextAreaElement } from '../elements/textarea-element/textarea-element';
import { ToggleSwitchElement } from '../elements/toggle-switch-element/toggle-switch-element';
import { PageTitleElement } from '../elements/page-title-element/page-title-element';
import { ElementTypesEnum } from '../enums/element-types.enum';
import { ElementGroups } from '../enums/element-groups.enum';
import { ElementIcons } from '../enums/element-icons.enum';
import { IElementRef } from '../interfaces/element-ref.interface';

export const elements: IElementRef[] = [
  {
    label: 'Number input',
    icon: ElementIcons.PIN,
    type: ElementTypesEnum.NUMBER,
    order: 0,
    groupCode: ElementGroups.SINGLE_LINE_INPUT,
    component: NumberElement,
  },
  {
    label: 'Slider',
    icon: ElementIcons.SLIDER,
    type: ElementTypesEnum.SLIDER,
    order: 50,
    groupCode: ElementGroups.CHOICE_INPUT,
    component: SliderElement,
  },
  {
    label: 'Number stepper',
    icon: ElementIcons.NUMBER_STEPPER,
    type: ElementTypesEnum.NUMBER_STEPPER,
    order: 825,
    groupCode: ElementGroups.CHOICE_INPUT,
    component: NumberStepperElement,
  },
  {
    label: 'Text input',
    icon: ElementIcons.INPUT,
    type: ElementTypesEnum.TEXT,
    order: 100,
    groupCode: ElementGroups.SINGLE_LINE_INPUT,
    component: TextElement,
  },
  {
    label: 'Long text input',
    icon: ElementIcons.TEXT_AD,
    type: ElementTypesEnum.TEXTAREA,
    order: 150,
    groupCode: ElementGroups.SINGLE_LINE_INPUT,
    component: TextAreaElement,
  },
  {
    label: 'Phone input',
    icon: ElementIcons.PHONE,
    type: ElementTypesEnum.PHONE_INPUT,
    order: 200,
    groupCode: ElementGroups.SINGLE_LINE_INPUT,
    component: PhoneInputElement,
  },
  {
    label: 'Rich text editor',
    icon: ElementIcons.RICH_TEXT,
    type: ElementTypesEnum.RICH_TEXT,
    order: 250,
    groupCode: ElementGroups.CONTENT,
    component: RichTextElement,
  },
  {
    label: 'HTML',
    icon: ElementIcons.HTML,
    type: ElementTypesEnum.CUSTOM_HTML,
    order: 260,
    groupCode: ElementGroups.CONTENT,
    component: CustomHtmlElement,
  },
  {
    label: 'HTML viewer',
    icon: ElementIcons.HTML,
    type: ElementTypesEnum.RICH_TEXT_VIEWER,
    order: 265,
    groupCode: ElementGroups.CONTENT,
    component: RichTextElement,
  },
  {
    label: 'Date picker',
    icon: ElementIcons.DATEPICKER,
    type: ElementTypesEnum.DATEPICKER,
    order: 300,
    groupCode: ElementGroups.CHOICE_INPUT,
    component: DatepickerElement,
  },
  {
    label: 'Date range',
    icon: ElementIcons.DATEPICKER,
    type: ElementTypesEnum.DATE_RANGE,
    order: 310,
    groupCode: ElementGroups.CHOICE_INPUT,
    component: DateRangeElement,
  },
  {
    label: 'Button',
    icon: ElementIcons.SMART_BUTTON,
    type: ElementTypesEnum.BUTTON,
    order: 360,
    groupCode: ElementGroups.ACTIONS,
    component: ButtonElement,
  },
  {
    label: 'Navigation menu',
    icon: ElementIcons.NAV_MENU,
    type: ElementTypesEnum.NAV_MENU,
    order: 365,
    groupCode: ElementGroups.ACTIONS,
    component: NavMenuElement,
  },
  {
    label: 'Select button',
    icon: ElementIcons.SMART_BUTTON,
    type: ElementTypesEnum.SELECT_BUTTON,
    order: 365,
    groupCode: ElementGroups.CHOICE_INPUT,
    component: SelectButtonElement,
  },
  {
    label: 'Radio input',
    icon: ElementIcons.RADIO_BUTTON_CHECKED,
    type: ElementTypesEnum.RADIO,
    order: 450,
    groupCode: ElementGroups.CHOICE_INPUT,
    component: RadioElement,
  },
  {
    label: 'Checkbox group',
    icon: ElementIcons.CHECK_BOX,
    type: ElementTypesEnum.CHECKBOX,
    order: 500,
    groupCode: ElementGroups.CHOICE_INPUT,
    component: CheckboxElement,
  },
  {
    label: 'Single checkbox',
    icon: ElementIcons.CHECK_BOX,
    type: ElementTypesEnum.SINGLE_CHECKBOX,
    order: 505,
    groupCode: ElementGroups.CHOICE_INPUT,
    component: SingleCheckboxElement,
  },
  {
    label: 'Toggle switch',
    icon: ElementIcons.TOGGLE_SWITCH,
    type: ElementTypesEnum.TOGGLE_SWITCH,
    order: 510,
    groupCode: ElementGroups.CHOICE_INPUT,
    component: ToggleSwitchElement,
  },
  {
    label: 'Dynamic table',
    icon: ElementIcons.TABLE_VIEW,
    type: ElementTypesEnum.DYNAMIC_TABLE,
    order: 520,
    groupCode: ElementGroups.TABLES,
    component: DynamicTableElement,
  },
  {
    label: 'Table',
    icon: ElementIcons.GRID_ON,
    type: ElementTypesEnum.TABLE,
    order: 550,
    groupCode: ElementGroups.TABLES,
    component: TableElement,
  },
  {
    label: 'List / Grid',
    icon: ElementIcons.LIST_GRID,
    type: ElementTypesEnum.LIST_GRID,
    order: 575,
    groupCode: ElementGroups.TABLES,
    component: ListGridElement,
  },
  {
    label: 'Panel',
    icon: ElementIcons.SPACE_DASHBOARD,
    type: ElementTypesEnum.PANEL,
    order: 600,
    groupCode: ElementGroups.CONTAINERS,
  },
  {
    label: 'Object panel',
    icon: ElementIcons.DATA_OBJECT,
    type: ElementTypesEnum.OBJECT_PANEL,
    order: 605,
    groupCode: ElementGroups.CONTAINERS,
  },
  {
    label: 'Splitter',
    icon: ElementIcons.SPLITTER,
    type: ElementTypesEnum.SPLITTER,
    order: 610,
    groupCode: ElementGroups.CONTAINERS,
    component: SplitterElement,
  },
  {
    label: 'Empty block',
    icon: ElementIcons.AUTO_AWESOME_MOSAIC,
    type: ElementTypesEnum.EMPTY_BLOCK,
    order: 625,
    groupCode: ElementGroups.CONTAINERS,
    component: EmptyBlockElement,
  },
  {
    label: 'Dynamic panel',
    icon: ElementIcons.SPACE_DASHBOARD,
    type: ElementTypesEnum.DYNAMIC_PANEL,
    order: 650,
    groupCode: ElementGroups.CONTAINERS,
    component: DynamicPanel,
  },
  {
    label: 'Tabs',
    icon: ElementIcons.TABS,
    type: ElementTypesEnum.TABS,
    order: 675,
    groupCode: ElementGroups.CONTAINERS,
    component: TabsElement,
  },
  {
    label: 'Dialog',
    icon: ElementIcons.DIALOG,
    type: ElementTypesEnum.DIALOG,
    order: 690,
    groupCode: ElementGroups.CONTAINERS,
    component: DialogElement,
  },
  {
    label: 'Dropdown',
    icon: ElementIcons.SELECT,
    type: ElementTypesEnum.SELECT,
    order: 750,
    groupCode: ElementGroups.CHOICE_INPUT,
    component: SelectElement,
  },
  {
    label: 'Autocomplete',
    icon: ElementIcons.AUTOCOMPLETE,
    type: ElementTypesEnum.AUTOCOMPLETE,
    order: 775,
    groupCode: ElementGroups.CHOICE_INPUT,
    component: AutocompleteElement,
  },
  {
    label: 'Multi-choice menu',
    icon: ElementIcons.CHECK_BOX,
    type: ElementTypesEnum.MULTI_SELECT,
    order: 800,
    groupCode: ElementGroups.CHOICE_INPUT,
    component: MultiSelectElement,
  },
  {
    label: 'Message card',
    icon: ElementIcons.MESSAGE_CARD,
    type: ElementTypesEnum.MESSAGE_CARD,
    order: 820,
    groupCode: ElementGroups.CONTENT,
    component: MessageCardElement,
  },
  {
    label: 'Status badge',
    icon: ElementIcons.BADGE,
    type: ElementTypesEnum.BADGE,
    order: 835,
    groupCode: ElementGroups.CONTENT,
    component: BadgeElement,
  },
  {
    label: 'Stats card',
    icon: ElementIcons.STATS_CARD,
    type: ElementTypesEnum.STATS_CARD,
    order: 850,
    groupCode: ElementGroups.CONTENT,
    component: StatsCardElement,
  },
  {
    label: 'Progress bar',
    icon: ElementIcons.PROGRESS_BAR,
    type: ElementTypesEnum.PROGRESS_BAR,
    order: 855,
    groupCode: ElementGroups.CONTENT,
    component: ProgressBarElement,
  },
  {
    label: 'Accordion',
    icon: ElementIcons.ACCORDION,
    type: ElementTypesEnum.ACCORDION,
    order: 860,
    groupCode: ElementGroups.CONTAINERS,
    component: AccordionElement,
  },
  {
    label: 'Stepper / Timeline',
    icon: ElementIcons.PROGRESS_FLOW,
    type: ElementTypesEnum.PROGRESS_FLOW,
    order: 870,
    groupCode: ElementGroups.CONTAINERS,
    component: ProgressFlowElement,
  },
  {
    label: 'Chart',
    icon: ElementIcons.CHART,
    type: ElementTypesEnum.CHART,
    order: 890,
    groupCode: ElementGroups.CONTENT,
    component: ChartElement,
  },
  {
    label: 'File upload',
    icon: ElementIcons.FILE_UPLOAD,
    type: ElementTypesEnum.FILE_UPLOAD,
    order: 900,
    groupCode: ElementGroups.CHOICE_INPUT,
    component: FileUploadElement,
  },
  {
    label: 'Image',
    icon: ElementIcons.IMAGE,
    type: ElementTypesEnum.IMAGE,
    order: 910,
    groupCode: ElementGroups.CONTENT,
    component: ImageElement,
  },
  {
    label: 'Video / YouTube',
    icon: ElementIcons.VIDEO,
    type: ElementTypesEnum.VIDEO,
    order: 915,
    groupCode: ElementGroups.CONTENT,
    component: VideoElement,
  },
  {
    label: 'IFrame',
    icon: ElementIcons.IFRAME,
    type: ElementTypesEnum.IFRAME,
    order: 920,
    groupCode: ElementGroups.CONTENT,
    component: IframeElement,
  },
  {
    label: 'Router outlet',
    icon: ElementIcons.ROUTER_OUTLET,
    type: ElementTypesEnum.ROUTER_OUTLET,
    order: 925,
    groupCode: ElementGroups.CONTENT,
    component: RouterOutletElement,
  },
  {
    label: 'Divider',
    icon: ElementIcons.DIVIDER,
    type: ElementTypesEnum.DIVIDER,
    order: 940,
    groupCode: ElementGroups.CONTENT,
    component: DividerElement,
  },
  {
    label: 'Spacer',
    icon: ElementIcons.SPACER,
    type: ElementTypesEnum.SPACER,
    order: 950,
    groupCode: ElementGroups.CONTENT,
    component: SpacerElement,
  },
  {
    label: 'Page title',
    icon: ElementIcons.PAGE_TITLE,
    type: ElementTypesEnum.PAGE_TITLE,
    order: 970,
    groupCode: ElementGroups.CONTENT,
    component: PageTitleElement,
  },
  {
    label: 'Time picker',
    icon: ElementIcons.TIME_PICKER,
    type: ElementTypesEnum.TIME_PICKER,
    order: 30,
    groupCode: ElementGroups.CHOICE_INPUT,
    component: TimePickerElement,
  },
  {
    label: 'Signature pad',
    icon: ElementIcons.STYLUS_NOTE,
    type: ElementTypesEnum.SIGNATURE_PAD,
    order: 975,
    groupCode: ElementGroups.CONTENT,
    component: SignaturePadElement,
  },
  {
    label: 'List box',
    icon: ElementIcons.LIST_BOX,
    type: ElementTypesEnum.LIST_BOX,
    order: 810,
    groupCode: ElementGroups.CHOICE_INPUT,
    component: ListBoxElement,
  },
];
