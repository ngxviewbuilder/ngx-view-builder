import { IDataSourceParamMapping } from '../structure.interface';

export enum ElementActionTriggerEnum {
  /**
   * Never filtered by trigger — runs on whatever the host element fires. Meant
   * for events that are not user gestures at all and already carry their own
   * meaning (a router outlet's activate/deactivate/attach/detach), where no
   * gesture-named trigger fits. On elements that also fire load and gesture
   * triggers this runs for each of them.
   */
  Always = 'always',
  Click = 'click',
  Submit = 'submit',
  Input = 'input',
  Change = 'change',
  Blur = 'blur',
  Focus = 'focus',
  BeforeLoad = 'beforeLoad',
  OnLoad = 'onLoad',
  AfterLoad = 'afterLoad',
}

export type ElementActionTrigger = `${ElementActionTriggerEnum}`;

export enum ElementActionTypeEnum {
  Navigate = 'navigate',
  DataSource = 'dataSource',
  SendMessage = 'sendMessage',
  SetValue = 'setValue',
  SetOptions = 'setOptions',
  ReloadElements = 'reloadElements',
  Toast = 'toast',
  Dialog = 'dialog',
  Validate = 'validate',
  Submit = 'submit',
}

export type ElementActionType = `${ElementActionTypeEnum}`;

export enum ElementActionButtonVariantEnum {
  Filled = 'filled',
  Outlined = 'outlined',
  Text = 'text',
}

export type ElementActionButtonVariant = `${ElementActionButtonVariantEnum}`;

export enum ElementActionButtonToneEnum {
  Primary = 'primary',
  Risk = 'risk',
  Neutral = 'neutral',
}

export type ElementActionButtonTone = `${ElementActionButtonToneEnum}`;

export enum ElementActionDialogOperationEnum {
  Open = 'open',
  Close = 'close',
  Toggle = 'toggle',
}

export type ElementActionDialogOperation = `${ElementActionDialogOperationEnum}`;

export enum ElementActionToastVariantEnum {
  Error = 'error',
  Warning = 'warning',
  Info = 'info',
  Success = 'success',
}

export type ElementActionToastVariant = `${ElementActionToastVariantEnum}`;

export enum ElementActionToastPositionEnum {
  TopLeft = 'top-left',
  TopCenter = 'top-center',
  TopRight = 'top-right',
  BottomLeft = 'bottom-left',
  BottomCenter = 'bottom-center',
  BottomRight = 'bottom-right',
}

export type ElementActionToastPosition = `${ElementActionToastPositionEnum}`;

export enum ElementActionResponseModeEnum {
  None = 'none',
  Download = 'download',
  SetValue = 'setValue',
}

export type ElementActionResponseMode = `${ElementActionResponseModeEnum}`;

export enum ElementActionSetValueModeEnum {
  ContextPath = 'contextPath',
  Template = 'template',
  Json = 'json',
  /** A full expression, with the same functions and `{token}` syntax as everywhere else. */
  Expression = 'expression',
}

export type ElementActionSetValueMode = `${ElementActionSetValueModeEnum}`;

export interface IElementActionConfig {
  id?: string;

  trigger?: ElementActionTrigger;

  debounceMs?: number;

  label?: string;

  actionCode?: string;

  icon?: string;

  hideText?: boolean;

  useCustomButtonStyle?: boolean;

  buttonVariant?: ElementActionButtonVariant;

  buttonTone?: ElementActionButtonTone;

  type?: ElementActionType;

  validateForm?: boolean;

  confirmEnabled?: boolean;

  confirmOnDirty?: boolean;

  confirmTitle?: string;

  confirmMessage?: string;

  confirmConfirmLabel?: string;

  confirmCancelLabel?: string;

  condition?: string;

  navigateTo?: string;

  openInNewTab?: boolean;

  beforeNavigateDataSourceName?: string;

  /**
   * `navigate`: carries the before-navigate data source's response over as Angular
   * Router navigation state instead of (or in addition to) `responseTargetPath`.
   * The target page reads it back via `__route.state` / `{__route.state...}`, with
   * no need for the value to round-trip through the URL.
   */
  passResponseAsNavigationState?: boolean;

  /**
   * `navigate`: key to nest the response under in navigation state, e.g. `order`
   * exposes it as `__route.state.order`. Leave empty to spread the response object
   * at the state root (`__route.state.<field>`).
   */
  navigationStateKey?: string;

  dataSourceName?: string;

  /** `sendMessage`: what to push over the websocket source named in `dataSourceName`. */
  messagePayload?: string;

  reloadCurrentElementAfterSuccess?: boolean;

  reloadOnReturnElementNames?: string | string[];

  responseMode?: ElementActionResponseMode;

  responseDataPath?: string;

  responseTargetElement?: string;

  responseTargetPath?: string;

  responseFileName?: string;

  setValueTargetPath?: string;

  setValueMode?: ElementActionSetValueMode;

  setValueValue?: string;

  setOptionsTargetElement?: string;

  setOptionsMode?: ElementActionSetValueMode;

  setOptionsValue?: string;

  dialogName?: string;

  dialogOperation?: ElementActionDialogOperation;

  reloadDataSourceNames?: string;

  reloadElementNames?: string | string[];

  params?: IDataSourceParamMapping[];

  showToastAfter?: boolean;

  toastTitle?: string;

  toastMessage?: string;

  toastVariant?: ElementActionToastVariant;

  toastPosition?: ElementActionToastPosition;

  toastAutoHide?: boolean;

  toastAutoHideMs?: number;

  toastShowIcon?: boolean;

  toastIcon?: string;
}

/**
 * Emitted by `ElementActionService.onActionRun` after an element runs one of its actions.
 * `actionCode` is the free-form label a designer puts on the action, and the only thing a
 * host application can reliably match on.
 */
export interface IElementActionRunEvent {
  element: unknown;

  action: IElementActionConfig;

  actionCode: string;

  trigger: ElementActionTrigger;

  /** False when the action's own execution failed, e.g. a data source call. */
  succeeded: boolean;

  runtimeContext?: Record<string, unknown>;
}
