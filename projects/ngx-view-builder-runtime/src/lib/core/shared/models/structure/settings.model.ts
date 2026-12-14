import { IRuntimeVariableDefinition, ISettings } from '../../interfaces/structure.interface';

export class SettingsModel implements ISettings {
  width: string;

  widthUnit?: 'px' | '%';

  lazyElementRendering?: boolean;

  language: string;

  locale?: string;

  elementSpacing?: string;

  contentPadding?: string;

  removeContentPadding?: boolean;

  tabletBreakpoint?: string;

  mobileBreakpoint?: string;

  theme?: 'light' | 'dark';

  status?: 'default' | 'readonly';

  showToc?: boolean;

  pageNavigationMode?: 'default' | 'stepper';

  allowStepWithoutValidation?: boolean;

  pageNavigationPosition?: 'top' | 'bottom' | 'both' | 'none';

  stepperPosition?: 'top' | 'bottom' | 'both' | 'none';

  actionButtonsPosition?: 'top' | 'bottom' | 'both' | 'none';

  showValidateButton?: boolean;

  showSubmitButton?: boolean;

  showValidationIssuesModal?: boolean;

  templates?: Array<{
    name: string;

    title?: string;

    description?: string;

    content: string;

    css?: string;

    requestBodyJson?: string;

    extraJsonSettings?: string;

    tags?: string[];
  }>;

  templateStorageMode?: 'localStorage' | 'dataSource';

  templateStorageLocalKey?: string;

  templateStorageDataSourceName?: string;

  templateStorageDataPath?: string;

  templateActionMap?: Record<string, string>;

  customCss?: string;

  customCssUrls?: string[];

  renderMode?: 'page' | 'dialog' | 'canvas';

  dialogWidth?: string;

  dialogWidthUnit?: 'px' | '%';

  dialogTitle?: string;

  dialogDescription?: string;

  dialogFontSize?: string;

  dialogMaxWidth?: string;

  dialogMaxHeight?: string;

  dialogPadding?: string;

  dialogShowCloseButton?: boolean;

  /** A draggable dialog floats over the page instead of dimming it behind a modal backdrop. */
  dialogDraggable?: boolean;

  dialogCloseEvents?: unknown[];

  dialogFooterActions?: unknown[];

  dialogFooterActionsAlign?: 'left' | 'center' | 'right';

  variables?: IRuntimeVariableDefinition[];
  [key: string]: unknown;

  constructor(data?: Partial<SettingsModel>) {
    if (data) {
      Object.assign(this, data);
    }
  }
}
