import { builderTestId } from '../../../utils/builder-test-id';
import {
  Component,
  effect,
  inject,
  input,
  OnInit,
  output,
  signal,
  untracked,
  ChangeDetectionStrategy,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import {
  ElementActionTrigger,
  ElementActionType,
  IElementActionConfig,
} from '@ngxviewbuilder/runtime';
import { StructureService } from '@ngxviewbuilder/runtime';
import {
  IDataSource,
  IDataSourceParamMapping,
  IRuntimeVariableDefinition,
} from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { NvbSelect } from '@ngxviewbuilder/runtime';
import { NvbIcon } from '@ngxviewbuilder/runtime';
import { createUuid } from '@ngxviewbuilder/runtime';
import { UiTranslationService } from '@ngxviewbuilder/runtime';

import { FloatingDialogDirective } from '../../../directives/floating-dialog.directive';
@Component({
  selector: 'event-actions-attribute',
  imports: [FloatingDialogDirective, NvbSelect, FormsModule, UiTranslatePipe, NvbIcon],
  templateUrl: './event-actions-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './event-actions-attribute.scss',
})
export class EventActionsAttribute implements OnInit {
  /** Test ids: `builder-event-actions-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('event-actions');

  property = input.required<PropertyModel>();

  onValueChange = output<PropertyModel>();

  actions = signal<IElementActionConfig[]>([]);

  expandedActionId = signal<string | null>(null);

  private uiTranslationService = inject(UiTranslationService);

  dragActionIndex = signal<number | null>(null);

  dropActionIndex = signal<number | null>(null);

  dataSourceNames = signal<string[]>([]);

  dialogElementNames = signal<string[]>([]);

  reloadableElements = signal<Array<{ name: string; dataSourceName: string }>>([]);

  targetElements = signal<Array<{ name: string; dataPath: string }>>([]);

  allElementPaths = signal<string[]>([]);

  readonly triggerOptions: {
    value: ElementActionTrigger;

    labelKey: string;

    fallback: string;
  }[] = [
    { value: 'always', labelKey: 'eventAction.trigger.always', fallback: 'Always (any trigger)' },
    { value: 'click', labelKey: 'eventAction.trigger.click', fallback: 'Click' },
    { value: 'submit', labelKey: 'eventAction.trigger.submit', fallback: 'Submit' },
    { value: 'input', labelKey: 'eventAction.trigger.input', fallback: 'Input' },
    { value: 'change', labelKey: 'eventAction.trigger.change', fallback: 'Change' },
    { value: 'blur', labelKey: 'eventAction.trigger.blur', fallback: 'Blur' },
    { value: 'focus', labelKey: 'eventAction.trigger.focus', fallback: 'Focus' },
    { value: 'beforeLoad', labelKey: 'eventAction.trigger.beforeLoad', fallback: 'Before load' },
    { value: 'onLoad', labelKey: 'eventAction.trigger.onLoad', fallback: 'On load' },
    { value: 'afterLoad', labelKey: 'eventAction.trigger.afterLoad', fallback: 'After load' },
  ];

  readonly actionTypeOptions: {
    value: ElementActionType;

    labelKey: string;

    fallback: string;
  }[] = [
    { value: 'navigate', labelKey: 'eventAction.action.navigate', fallback: 'Navigate' },
    { value: 'dataSource', labelKey: 'eventAction.action.dataSource', fallback: 'Data source' },
    {
      value: 'sendMessage',
      labelKey: 'eventAction.action.sendMessage',
      fallback: 'Send socket message',
    },
    { value: 'setValue', labelKey: 'eventAction.action.setValue', fallback: 'Set value' },
    { value: 'setOptions', labelKey: 'eventAction.action.setOptions', fallback: 'Set options' },
    {
      value: 'reloadElements',
      labelKey: 'eventAction.action.reloadElements',
      fallback: 'Reload elements',
    },
    { value: 'dialog', labelKey: 'eventAction.action.dialog', fallback: 'Dialog' },
    { value: 'toast', labelKey: 'eventAction.action.toast', fallback: 'Toast notification' },
    { value: 'validate', labelKey: 'eventAction.action.validate', fallback: 'Validate' },
    { value: 'submit', labelKey: 'eventAction.action.submit', fallback: 'Submit' },
  ];

  readonly dialogOperationOptions = [
    { value: 'open', labelKey: 'eventAction.dialogOperation.open', fallback: 'Open dialog' },
    { value: 'close', labelKey: 'eventAction.dialogOperation.close', fallback: 'Close dialog' },
    { value: 'toggle', labelKey: 'eventAction.dialogOperation.toggle', fallback: 'Toggle dialog' },
  ] as const;

  readonly toastVariants: {
    value: string;

    labelKey: string;

    fallback: string;
  }[] = [
    { value: 'info', labelKey: 'eventAction.toastVariant.info', fallback: 'Info' },
    { value: 'success', labelKey: 'eventAction.toastVariant.success', fallback: 'Success' },
    { value: 'warning', labelKey: 'eventAction.toastVariant.warning', fallback: 'Warning' },
    { value: 'error', labelKey: 'eventAction.toastVariant.error', fallback: 'Error' },
  ];

  readonly toastPositions: {
    value: string;

    labelKey: string;

    fallback: string;
  }[] = [
    { value: 'top-right', labelKey: 'eventAction.toastPosition.top-right', fallback: 'Top right' },
    {
      value: 'top-center',
      labelKey: 'eventAction.toastPosition.top-center',
      fallback: 'Top center',
    },
    { value: 'top-left', labelKey: 'eventAction.toastPosition.top-left', fallback: 'Top left' },
    {
      value: 'bottom-right',
      labelKey: 'eventAction.toastPosition.bottom-right',
      fallback: 'Bottom right',
    },
    {
      value: 'bottom-center',
      labelKey: 'eventAction.toastPosition.bottom-center',
      fallback: 'Bottom center',
    },
    {
      value: 'bottom-left',
      labelKey: 'eventAction.toastPosition.bottom-left',
      fallback: 'Bottom left',
    },
  ];

  readonly actionButtonVariants = [
    { value: 'filled', labelKey: 'eventAction.buttonVariant.filled', fallback: 'Filled' },
    { value: 'outlined', labelKey: 'eventAction.buttonVariant.outlined', fallback: 'Outlined' },
    { value: 'text', labelKey: 'eventAction.buttonVariant.text', fallback: 'Text' },
  ] as const;

  readonly actionButtonTones = [
    { value: 'primary', labelKey: 'eventAction.buttonTone.primary', fallback: 'Primary' },
    { value: 'risk', labelKey: 'eventAction.buttonTone.risk', fallback: 'Risk' },
    { value: 'neutral', labelKey: 'eventAction.buttonTone.neutral', fallback: 'Neutral' },
  ] as const;

  private structureService = inject(StructureService);

  constructor() {
    effect(() => {
      this.loadActions();
      this.loadDataSourceNames();
      this.loadDialogElementNames();
      this.loadReloadableElements();
      this.loadTargetElements();
      this.loadAllElementPaths();
    });
  }

  ngOnInit(): void {
    this.loadActions();
    this.loadDataSourceNames();
    this.loadDialogElementNames();
    this.loadReloadableElements();
    this.loadTargetElements();
    this.loadAllElementPaths();
  }

  addAction(): void {
    const newAction: IElementActionConfig = {
      id: createUuid(),
      trigger: 'click',
      debounceMs: 0,
      label: '',
      actionCode: '',
      icon: '',
      hideText: false,
      useCustomButtonStyle: false,
      buttonVariant: 'outlined',
      buttonTone: 'neutral',
      type: 'navigate',
      validateForm: false,
      confirmEnabled: false,
      confirmOnDirty: false,
      confirmTitle: '',
      confirmMessage: '',
      confirmConfirmLabel: '',
      confirmCancelLabel: '',
      condition: '',
      navigateTo: '',
      openInNewTab: false,
      beforeNavigateDataSourceName: '',
      passResponseAsNavigationState: false,
      navigationStateKey: '',
      dataSourceName: '',
      reloadCurrentElementAfterSuccess: false,
      reloadOnReturnElementNames: '',
      responseMode: 'none',
      responseDataPath: '',
      responseTargetElement: '',
      responseTargetPath: '',
      responseFileName: '',
      setValueTargetPath: '',
      setValueMode: 'contextPath',
      setValueValue: '',
      setOptionsTargetElement: '',
      setOptionsMode: 'contextPath',
      setOptionsValue: '',
      dialogName: '',
      dialogOperation: 'open',
      reloadDataSourceNames: '',
      reloadElementNames: '',
      messagePayload: '',
      params: [],
      showToastAfter: false,
      toastTitle: '',
      toastMessage: '',
      toastVariant: 'info',
      toastPosition: 'top-right',
      toastAutoHide: true,
      toastAutoHideMs: 7000,
      toastShowIcon: true,
      toastIcon: '',
    };
    const next = [...this.actions(), newAction];
    this.actions.set(next);
    this.expandedActionId.set(newAction.id ?? null);
    this.emitChanges();
  }

  removeAction(index: number): void {
    const next = [...this.actions()];
    const [removedAction] = next.splice(index, 1);
    this.actions.set(next);
    if (this.expandedActionId() === removedAction?.id) {
      this.expandedActionId.set(next[0]?.id ?? null);
    }
    this.emitChanges();
  }

  isActionExpanded(actionId: string): boolean {
    return this.expandedActionId() === actionId;
  }

  toggleActionExpanded(actionId: string): void {
    if (this.expandedActionId() === actionId) {
      this.expandedActionId.set(null);
      return;
    }
    this.expandedActionId.set(actionId);
  }

  onActionDragStart(index: number, event: DragEvent): void {
    this.dragActionIndex.set(index);
    this.dropActionIndex.set(index);
    event.dataTransfer?.setData('text/plain', String(index));
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
    }
  }

  onActionDragOver(index: number, event: DragEvent): void {
    event.preventDefault();
    if (this.dragActionIndex() === null) {
      return;
    }
    this.dropActionIndex.set(index);
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
  }

  onActionDrop(index: number, event: DragEvent): void {
    event.preventDefault();
    const from = this.dragActionIndex();
    if (from === null || from === index) {
      this.onActionDragEnd();
      return;
    }
    this.reorderActions(from, index);
    this.onActionDragEnd();
  }

  onActionDragEnd(): void {
    this.dragActionIndex.set(null);
    this.dropActionIndex.set(null);
  }

  onActionTypeChange(action: IElementActionConfig): void {
    const type = String(action?.type ?? '').trim();
    if (type === 'navigate') {
      action.dataSourceName = '';
      action.setValueTargetPath = '';
      action.setValueMode = 'contextPath';
      action.setValueValue = '';
      action.setOptionsTargetElement = '';
      action.setOptionsMode = 'contextPath';
      action.setOptionsValue = '';
      action.dialogName = '';
      action.dialogOperation = 'open';
      action.reloadDataSourceNames = '';
      action.reloadElementNames = '';
      action.reloadOnReturnElementNames = '';
      action.responseMode = 'none';
      action.responseTargetElement = '';
      action.responseFileName = '';
      action.navigateTo = action.navigateTo ?? '';
      action.openInNewTab = Boolean(action.openInNewTab);
      action.beforeNavigateDataSourceName = String(action.beforeNavigateDataSourceName ?? '');
      action.passResponseAsNavigationState = Boolean(action.passResponseAsNavigationState);
      action.navigationStateKey = String(action.navigationStateKey ?? '');
      action.responseDataPath = String(action.responseDataPath ?? '');
      action.responseTargetPath = String(action.responseTargetPath ?? '');
      this.syncActionParamsBySource(action);
    } else if (type === 'dataSource') {
      action.navigateTo = '';
      action.openInNewTab = false;
      action.beforeNavigateDataSourceName = '';
      action.passResponseAsNavigationState = false;
      action.navigationStateKey = '';
      action.setValueTargetPath = '';
      action.setValueMode = 'contextPath';
      action.setValueValue = '';
      action.setOptionsTargetElement = '';
      action.setOptionsMode = 'contextPath';
      action.setOptionsValue = '';
      action.dialogName = '';
      action.dialogOperation = 'open';
      action.reloadElementNames = '';
      action.dataSourceName = action.dataSourceName ?? '';
      action.reloadCurrentElementAfterSuccess = Boolean(action.reloadCurrentElementAfterSuccess);
      action.reloadDataSourceNames = String(action.reloadDataSourceNames ?? '');
      action.reloadOnReturnElementNames = this.normalizeReloadElementNames(
        action.reloadOnReturnElementNames,
      );
      action.responseMode = this.normalizeResponseMode(action.responseMode);
      action.responseDataPath = String(action.responseDataPath ?? '');
      action.responseTargetElement = String(action.responseTargetElement ?? '');
      action.responseTargetPath = String(action.responseTargetPath ?? '');
      action.responseFileName = String(action.responseFileName ?? '');
      this.syncActionParamsBySource(action);
    } else if (type === 'setValue') {
      action.navigateTo = '';
      action.openInNewTab = false;
      action.beforeNavigateDataSourceName = '';
      action.passResponseAsNavigationState = false;
      action.navigationStateKey = '';
      action.dataSourceName = '';
      action.reloadCurrentElementAfterSuccess = false;
      action.responseMode = 'none';
      action.responseDataPath = '';
      action.responseTargetElement = '';
      action.responseTargetPath = '';
      action.responseFileName = '';
      action.dialogName = '';
      action.dialogOperation = 'open';
      action.reloadDataSourceNames = '';
      action.reloadElementNames = '';
      action.reloadOnReturnElementNames = '';
      action.params = [];
      action.setValueTargetPath = String(action.setValueTargetPath ?? '');
      action.setValueMode = this.normalizeSetValueMode(action.setValueMode);
      action.setValueValue = String(action.setValueValue ?? '');
      action.setOptionsTargetElement = '';
      action.setOptionsMode = 'contextPath';
      action.setOptionsValue = '';
    } else if (type === 'setOptions') {
      action.navigateTo = '';
      action.openInNewTab = false;
      action.beforeNavigateDataSourceName = '';
      action.passResponseAsNavigationState = false;
      action.navigationStateKey = '';
      action.dataSourceName = '';
      action.reloadCurrentElementAfterSuccess = false;
      action.responseMode = 'none';
      action.responseDataPath = '';
      action.responseTargetElement = '';
      action.responseTargetPath = '';
      action.responseFileName = '';
      action.dialogName = '';
      action.dialogOperation = 'open';
      action.reloadDataSourceNames = '';
      action.reloadElementNames = '';
      action.reloadOnReturnElementNames = '';
      action.params = [];
      action.setValueTargetPath = '';
      action.setValueMode = 'contextPath';
      action.setValueValue = '';
      action.setOptionsTargetElement = String(action.setOptionsTargetElement ?? '');
      action.setOptionsMode = this.normalizeSetValueMode(action.setOptionsMode);
      action.setOptionsValue = String(action.setOptionsValue ?? '');
    } else if (type === 'reloadElements') {
      action.navigateTo = '';
      action.openInNewTab = false;
      action.beforeNavigateDataSourceName = '';
      action.passResponseAsNavigationState = false;
      action.navigationStateKey = '';
      action.dataSourceName = '';
      action.setValueTargetPath = '';
      action.setValueMode = 'contextPath';
      action.setValueValue = '';
      action.setOptionsTargetElement = '';
      action.setOptionsMode = 'contextPath';
      action.setOptionsValue = '';
      action.reloadCurrentElementAfterSuccess = false;
      action.responseMode = 'none';
      action.responseDataPath = '';
      action.responseTargetElement = '';
      action.responseTargetPath = '';
      action.responseFileName = '';
      action.dialogName = '';
      action.dialogOperation = 'open';
      action.reloadDataSourceNames = '';
      action.reloadElementNames = this.normalizeReloadElementNames(action.reloadElementNames);
      action.reloadOnReturnElementNames = '';
      action.params = [];
    } else if (type === 'dialog') {
      action.navigateTo = '';
      action.openInNewTab = false;
      action.beforeNavigateDataSourceName = '';
      action.passResponseAsNavigationState = false;
      action.navigationStateKey = '';
      action.dataSourceName = '';
      action.setValueTargetPath = '';
      action.setValueMode = 'contextPath';
      action.setValueValue = '';
      action.setOptionsTargetElement = '';
      action.setOptionsMode = 'contextPath';
      action.setOptionsValue = '';
      action.reloadCurrentElementAfterSuccess = false;
      action.responseMode = 'none';
      action.responseDataPath = '';
      action.responseTargetElement = '';
      action.responseTargetPath = '';
      action.responseFileName = '';
      action.reloadDataSourceNames = '';
      action.reloadElementNames = '';
      action.reloadOnReturnElementNames = '';
      action.params = [];
      action.dialogName = String(action.dialogName ?? '');
      action.dialogOperation = this.normalizeDialogOperation(action.dialogOperation);
    } else if (type === 'toast') {
      action.showToastAfter = false;
      action.navigateTo = '';
      action.openInNewTab = false;
      action.beforeNavigateDataSourceName = '';
      action.passResponseAsNavigationState = false;
      action.navigationStateKey = '';
      action.dataSourceName = '';
      action.setValueTargetPath = '';
      action.setValueMode = 'contextPath';
      action.setValueValue = '';
      action.setOptionsTargetElement = '';
      action.setOptionsMode = 'contextPath';
      action.setOptionsValue = '';
      action.reloadCurrentElementAfterSuccess = false;
      action.responseMode = 'none';
      action.responseDataPath = '';
      action.responseTargetElement = '';
      action.responseTargetPath = '';
      action.responseFileName = '';
      action.dialogName = '';
      action.dialogOperation = 'open';
      action.reloadDataSourceNames = '';
      action.reloadElementNames = '';
      action.reloadOnReturnElementNames = '';
      action.params = [];
      action.toastTitle = String(action.toastTitle ?? action.label ?? '');
      action.toastMessage = String(action.toastMessage ?? '');
      action.toastVariant = this.normalizeToastVariant(action.toastVariant);
      action.toastPosition = this.normalizeToastPosition(action.toastPosition);
      action.toastAutoHide = action.toastAutoHide !== false;
      action.toastAutoHideMs = this.normalizeToastAutoHideMs(action.toastAutoHideMs);
      action.toastShowIcon = action.toastShowIcon !== false;
      action.toastIcon = String(action.toastIcon ?? '');
    } else if (type === 'validate' || type === 'submit') {
      action.navigateTo = '';
      action.openInNewTab = false;
      action.beforeNavigateDataSourceName = '';
      action.passResponseAsNavigationState = false;
      action.navigationStateKey = '';
      action.dataSourceName = '';
      action.setValueTargetPath = '';
      action.setValueMode = 'contextPath';
      action.setValueValue = '';
      action.setOptionsTargetElement = '';
      action.setOptionsMode = 'contextPath';
      action.setOptionsValue = '';
      action.reloadCurrentElementAfterSuccess = false;
      action.responseMode = 'none';
      action.responseDataPath = '';
      action.responseTargetElement = '';
      action.responseTargetPath = '';
      action.responseFileName = '';
      action.dialogName = '';
      action.dialogOperation = 'open';
      action.reloadDataSourceNames = '';
      action.reloadElementNames = '';
      action.reloadOnReturnElementNames = '';
      action.params = [];
    }
    this.emitChanges();
  }

  onDataSourceNameChange(action: IElementActionConfig): void {
    this.syncActionParamsBySource(action);
    this.emitChanges();
  }

  onBeforeNavigateDataSourceNameChange(action: IElementActionConfig): void {
    this.syncActionParamsBySource(action);
    this.emitChanges();
  }

  onReloadElementNamesChange(action: IElementActionConfig, value: string): void {
    action.reloadElementNames = this.normalizeReloadElementNames(value);
    this.emitChanges();
  }

  onParamValueChange(action: IElementActionConfig, paramName: string, value: string): void {
    const current = this.normalizeActionParams(action);
    const index = current.findIndex((param) => param.name === paramName);
    if (index < 0) return;
    current[index] = {
      ...current[index],
      value: String(value ?? ''),
    };
    action.params = current;
    this.emitChanges();
  }

  onParamPlainValueChange(
    action: IElementActionConfig,
    paramName: string,
    isPlainValue: boolean,
  ): void {
    const current = this.normalizeActionParams(action);
    const index = current.findIndex((param) => param.name === paramName);
    if (index < 0) return;
    current[index] = {
      ...current[index],
      isPlainValue,
    };
    action.params = current;
    this.emitChanges();
  }

  getActionParams(action: IElementActionConfig): IDataSourceParamMapping[] {
    return this.normalizeActionParams(action);
  }

  hasActionParams(action: IElementActionConfig): boolean {
    return this.getActionParams(action).length > 0;
  }

  showSourceParamInfo(action: IElementActionConfig): boolean {
    if (!this.actionUsesSourceParams(action)) {
      return false;
    }
    const source = this.getSourceByName(this.resolveActionSourceName(action));
    return (
      !!source &&
      this.isRestSource(source) &&
      this.collectSourcePlaceholderNames(source).length === 0
    );
  }

  showMissingRestUrlWarning(action: IElementActionConfig): boolean {
    if (!this.actionUsesSourceParams(action)) {
      return false;
    }
    const source = this.getSourceByName(this.resolveActionSourceName(action));
    if (!source || !this.isRestSource(source)) {
      return false;
    }
    const url = String(source.params?.['url'] ?? '').trim();
    return !url;
  }

  hasDataSource(): boolean {
    return this.dataSourceNames().length > 0;
  }

  hasDialogElements(): boolean {
    return this.dialogElementNames().length > 0;
  }

  hasReloadableElements(): boolean {
    return this.reloadableElements().length > 0;
  }

  hasTargetElements(): boolean {
    return this.targetElements().length > 0;
  }

  reloadableElementsHint(): string {
    return this.reloadableElements()
      .map((entry) => `${entry.name} -> ${entry.dataSourceName}`)
      .join(', ');
  }

  onActionChanged(): void {
    this.emitChanges();
  }

  onActionLabelChange(action: IElementActionConfig): void {
    action.label = String(action?.label ?? '');
    if (!String(action?.icon ?? '').trim()) {
      action.icon = this.resolveSuggestedActionIcon(action.label);
    }
    this.emitChanges();
  }

  openActionEditor(actionId: string): void {
    this.expandedActionId.set(actionId || null);
  }

  closeActionEditor(): void {
    this.expandedActionId.set(null);
  }

  getEditingAction(): IElementActionConfig | null {
    const activeId = String(this.expandedActionId() ?? '').trim();
    if (!activeId) {
      return null;
    }
    return this.actions().find((action) => String(action?.id ?? '').trim() === activeId) ?? null;
  }

  resolveActionTypeLabel(action: IElementActionConfig): string {
    const type = String(action?.type ?? '').trim();
    const option = this.actionTypeOptions.find((item) => item.value === type);
    return option?.fallback ?? 'Action';
  }

  isResponseMode(action: IElementActionConfig, mode: 'none' | 'download' | 'setValue'): boolean {
    return this.normalizeResponseMode(action?.responseMode) === mode;
  }

  isSetValueMode(
    action: IElementActionConfig,
    mode: 'contextPath' | 'template' | 'json' | 'expression',
  ): boolean {
    return this.normalizeSetValueMode(action?.setValueMode) === mode;
  }

  isSetOptionsMode(
    action: IElementActionConfig,
    mode: 'contextPath' | 'template' | 'json' | 'expression',
  ): boolean {
    return this.normalizeSetValueMode(action?.setOptionsMode) === mode;
  }

  showDebounceField(action: IElementActionConfig): boolean {
    const trigger = String(action?.trigger ?? '').trim();
    return trigger === 'input' || trigger === 'change';
  }

  showPostActionToastFields(action: IElementActionConfig): boolean {
    return String(action?.type ?? '').trim() !== 'toast' && Boolean(action?.showToastAfter);
  }

  showConfirmFields(action: IElementActionConfig): boolean {
    return Boolean(action?.confirmEnabled);
  }

  // --------------------------------------------------------------------------
  // Optional sections
  //
  // A click that navigates needs two answers: when, and where. Everything else
  // (label, icon, confirmation, toast, conditions) is optional, so it lives in
  // sections that stay closed until asked for. Each header says whether the
  // section already holds something, so nothing configured stays hidden.
  // --------------------------------------------------------------------------

  /**
   * Whether these actions draw their own control. Row actions, header actions,
   * a button's dropdown items and message-card buttons do, so their label, icon
   * and button style are worth editing. A plain `events` list does not: it
   * reacts to something that already happened, and the label is only a name in
   * the list here in the builder.
   */
  actionsRenderAsControls(): boolean {
    return Boolean(this.property()?.actionsRenderAsControls);
  }

  private readonly openSections = signal<ReadonlySet<string>>(new Set<string>());

  isSectionOpen(sectionKey: string): boolean {
    return this.openSections().has(sectionKey);
  }

  toggleSection(sectionKey: string): void {
    const next = new Set(this.openSections());
    if (next.has(sectionKey)) {
      next.delete(sectionKey);
    } else {
      next.add(sectionKey);
    }
    this.openSections.set(next);
  }

  /** Short "what is set here" line shown on a collapsed section header. */
  resolveSectionSummary(action: IElementActionConfig, sectionKey: string): string {
    if (sectionKey === 'presentation') {
      const parts = [String(action?.label ?? '').trim()];
      if (this.actionsRenderAsControls()) {
        parts.push(String(action?.icon ?? '').trim());
      }
      return parts.filter(Boolean).join(' | ');
    }
    if (sectionKey === 'behaviour') {
      const parts: string[] = [];
      if (String(action?.condition ?? '').trim()) {
        parts.push(String(action.condition).trim());
      }
      if (action?.validateForm) {
        parts.push(this.uiTranslationService.translate('eventAction.validateForm', 'Validate form'));
      }
      if (this.showDebounceField(action) && Number(action?.debounceMs ?? 0) > 0) {
        parts.push(`${Number(action.debounceMs)} ms`);
      }
      return parts.join(' | ');
    }
    if (sectionKey === 'confirm') {
      return action?.confirmEnabled
        ? String(action?.confirmTitle ?? '').trim() ||
            this.uiTranslationService.translate('eventAction.confirmOn', 'On')
        : '';
    }
    if (sectionKey === 'toast') {
      return action?.showToastAfter
        ? String(action?.toastTitle ?? '').trim() ||
            this.uiTranslationService.translate('eventAction.confirmOn', 'On')
        : '';
    }
    return '';
  }

  hasSectionValue(action: IElementActionConfig, sectionKey: string): boolean {
    return this.resolveSectionSummary(action, sectionKey).length > 0;
  }

  private loadActions(): void {
    const raw = this.property().value;
    const list = Array.isArray(raw) ? raw : [];
    const previousActions = untracked(() => this.actions());
    const mapped = list.map((action: IElementActionConfig) => ({
      id: (() => {
        const nextId = String(action.id ?? '').trim() || createUuid();
        action.id = nextId;
        return nextId;
      })(),
      trigger: action.trigger ?? 'click',
      debounceMs: this.normalizeDebounceMs(action.debounceMs),
      label: String(action.label ?? ''),
      actionCode: String(action.actionCode ?? ''),
      icon: String(action.icon ?? '').trim(),
      hideText: Boolean(action.hideText),
      useCustomButtonStyle: this.resolveUseCustomButtonStyle(action),
      buttonVariant: this.normalizeActionButtonVariant(action.buttonVariant),
      buttonTone: this.normalizeActionButtonTone(action.buttonTone),
      type: action.type ?? 'navigate',
      validateForm: Boolean(action.validateForm),
      confirmEnabled: Boolean(action.confirmEnabled),
      confirmOnDirty: Boolean(action.confirmOnDirty),
      confirmTitle: String(action.confirmTitle ?? ''),
      confirmMessage: String(action.confirmMessage ?? ''),
      confirmConfirmLabel: String(action.confirmConfirmLabel ?? ''),
      confirmCancelLabel: String(action.confirmCancelLabel ?? ''),
      condition: String(action.condition ?? ''),
      navigateTo: String(action.navigateTo ?? ''),
      openInNewTab: Boolean(action.openInNewTab),
      beforeNavigateDataSourceName: String(action.beforeNavigateDataSourceName ?? ''),
      passResponseAsNavigationState: Boolean(action.passResponseAsNavigationState),
      navigationStateKey: String(action.navigationStateKey ?? ''),
      dataSourceName: String(action.dataSourceName ?? ''),
      reloadCurrentElementAfterSuccess: Boolean(action.reloadCurrentElementAfterSuccess),
      reloadOnReturnElementNames: this.normalizeReloadElementNames(
        action.reloadOnReturnElementNames,
      ),
      responseMode: this.normalizeResponseMode(action.responseMode),
      responseDataPath: String(action.responseDataPath ?? ''),
      responseTargetElement: String(action.responseTargetElement ?? ''),
      responseTargetPath: String(action.responseTargetPath ?? ''),
      responseFileName: String(action.responseFileName ?? ''),
      setValueTargetPath: String(action.setValueTargetPath ?? ''),
      setValueMode: this.normalizeSetValueMode(action.setValueMode),
      setValueValue: String(action.setValueValue ?? ''),
      setOptionsTargetElement: String(action.setOptionsTargetElement ?? ''),
      setOptionsMode: this.normalizeSetValueMode(action.setOptionsMode),
      setOptionsValue: String(action.setOptionsValue ?? ''),
      dialogName: String(action.dialogName ?? ''),
      dialogOperation: this.normalizeDialogOperation(action.dialogOperation),
      reloadDataSourceNames: String(action.reloadDataSourceNames ?? ''),
      reloadElementNames: this.normalizeReloadElementNames(action.reloadElementNames),
      messagePayload: String(action.messagePayload ?? ''),
      params: this.normalizeParams(action.params),
      showToastAfter: Boolean(action.showToastAfter),
      toastTitle: String(action.toastTitle ?? ''),
      toastMessage: String(action.toastMessage ?? ''),
      toastVariant: this.normalizeToastVariant(action.toastVariant),
      toastPosition: this.normalizeToastPosition(action.toastPosition),
      toastAutoHide: action.toastAutoHide !== false,
      toastAutoHideMs: this.normalizeToastAutoHideMs(action.toastAutoHideMs),
      toastShowIcon: action.toastShowIcon !== false,
      toastIcon: String(action.toastIcon ?? ''),
    }));
    mapped.forEach((action) => {
      if (this.actionUsesSourceParams(action) && this.resolveActionSourceName(action)) {
        this.syncActionParamsBySource(action);
      }
    });
    const currentExpandedId = untracked(() => this.expandedActionId());
    const previousIds = previousActions.map((action) => String(action.id ?? '')).join('|');
    const nextIds = mapped.map((action) => String(action.id ?? '')).join('|');
    const sameActionIdentity = previousIds === nextIds;
    this.actions.set(mapped);
    if (mapped.length === 0) {
      this.expandedActionId.set(null);
      return;
    }
    if (currentExpandedId && mapped.some((action) => action.id === currentExpandedId)) {
      this.expandedActionId.set(currentExpandedId);
      return;
    }
    if (!currentExpandedId && sameActionIdentity) {
      this.expandedActionId.set(null);
      return;
    }
    this.expandedActionId.set(null);
  }

  private loadDataSourceNames(): void {
    const sourceList =
      this.structureService.getStructure()?.dataSources ??
      this.structureService.getPreviewStructure()?.dataSources ??
      [];
    const names = sourceList
      .map((source) => String(source?.name ?? '').trim())
      .filter((name) => name.length > 0);
    this.dataSourceNames.set(Array.from(new Set(names)).sort());
  }

  private loadDialogElementNames(): void {
    const structureElements = Object.values(this.structureService.getStructure()?.elements ?? {});
    const previewElements = Object.values(
      this.structureService.getPreviewStructure()?.elements ?? {},
    );
    const names = [...structureElements, ...previewElements]
      .filter(
        (element: unknown) =>
          String((element as Record<string, unknown>)?.['type'] ?? '') === 'dialog',
      )
      .map((element: unknown) =>
        String((element as Record<string, unknown>)?.['name'] ?? '').trim(),
      )
      .filter((name) => name.length > 0);
    this.dialogElementNames.set(Array.from(new Set(names)).sort());
  }

  private loadReloadableElements(): void {
    const map = new Map<string, { name: string; dataSourceName: string }>();
    const collectFrom = (elements: Record<string, unknown>) => {
      Object.values(elements).forEach((element) => {
        if (!element || typeof element !== 'object') {
          return;
        }
        const record = element as Record<string, unknown>;
        const name = String(record['name'] ?? '').trim();
        const dataSourceName = this.resolveElementPrimaryDataSourceName(record);
        if (!name || !dataSourceName) {
          return;
        }
        map.set(name, { name, dataSourceName });
      });
    };
    collectFrom(this.structureService.getStructure()?.elements ?? {});
    collectFrom(this.structureService.getPreviewStructure()?.elements ?? {});
    this.reloadableElements.set(
      Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name)),
    );
  }

  private loadTargetElements(): void {
    const map = new Map<string, { name: string; dataPath: string }>();
    const collectFrom = (elements: Record<string, unknown>) => {
      Object.values(elements).forEach((element) => {
        if (!element || typeof element !== 'object') {
          return;
        }
        const record = element as Record<string, unknown>;
        const name = String(record['name'] ?? '').trim();
        if (!name) {
          return;
        }
        const dataPath = String(record['dataPath'] ?? '').trim();
        map.set(name, { name, dataPath });
      });
    };
    collectFrom(this.structureService.getStructure()?.elements ?? {});
    collectFrom(this.structureService.getPreviewStructure()?.elements ?? {});
    this.targetElements.set(Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name)));
  }

  private loadAllElementPaths(): void {
    const structureElements = Object.keys(this.structureService.getStructure()?.elements ?? {});
    const previewElements = Object.keys(
      this.structureService.getPreviewStructure()?.elements ?? {},
    );
    const variablePaths = this.collectVariablePaths();
    const tableRuntimePaths = this.collectTableRuntimePaths();
    const runtimePaths = [
      'row',
      'row.id',
      'row.name',
      'row.index',
      'panel.index',
      'parentIndex',
      'parentIndex.parentIndex',
      'item',
      'item.id',
      'item.name',
      'selectedItems',
      'selectedItems[0]',
      'selectedRows',
      'selectedRows[0]',
      'selectedRows[0].id',
      'selectedKeys',
      'selectedCount',
      'table',
      'table.selectedItems',
      'table.selectedItems[0]',
      'table.selectedRows',
      'table.selectedRows[0]',
      'table.selectedRows[0].id',
      'table.selectedKeys',
      'table.selectedCount',
      '__action.row',
      '__action.row.id',
      '__action.item',
      '__action.item.id',
    ];
    this.allElementPaths.set(
      Array.from(
        new Set([
          ...structureElements,
          ...previewElements,
          ...variablePaths,
          ...runtimePaths,
          ...tableRuntimePaths,
        ]),
      ).sort(),
    );
  }

  private collectVariablePaths(): string[] {
    const candidates = [
      this.structureService.getStructure()?.settings?.['variables'],
      this.structureService.getPreviewStructure()?.settings?.['variables'],
    ];
    const paths = new Set<string>();
    candidates.forEach((candidate) => {
      if (!Array.isArray(candidate)) {
        return;
      }
      candidate.forEach((entry) => {
        if (!entry || typeof entry !== 'object') {
          return;
        }
        const record = entry as IRuntimeVariableDefinition;
        const name = String(record['name'] ?? '').trim();
        if (!name) {
          return;
        }
        paths.add(name);
        paths.add(`__variables.${name}`);
        if (Boolean(record['includeInDataJson'])) {
          const targetPath = String(record['targetPath'] ?? '').trim() || name;
          paths.add(targetPath);
        }
      });
    });
    return Array.from(paths);
  }

  private collectTableRuntimePaths(): string[] {
    const paths = new Set<string>([
      '__table',
      '__table.selectedItems',
      '__table.selectedRows',
      '__table.selectedKeys',
      '__table.selectedCount',
    ]);
    const structures = [
      this.structureService.getStructure()?.elements ?? {},
      this.structureService.getPreviewStructure()?.elements ?? {},
    ];
    structures.forEach((elements) => {
      Object.values(elements).forEach((element: any) => {
        if (String(element?.type ?? '').trim() !== 'table') {
          return;
        }
        const tableName = String(element?.name ?? '').trim();
        if (!tableName) {
          return;
        }
        const basePath = `__table.${tableName}`;
        paths.add(basePath);
        paths.add(`${basePath}.selectedItems`);
        paths.add(`${basePath}.selectedItems[0]`);
        paths.add(`${basePath}.selectedRows`);
        paths.add(`${basePath}.selectedRows[0]`);
        paths.add(`${basePath}.selectedRows[0].id`);
        paths.add(`${basePath}.selectedKeys`);
        paths.add(`${basePath}.selectedCount`);
        paths.add(`${basePath}.page`);
        paths.add(`${basePath}.size`);
        paths.add(`${basePath}.sortField`);
        paths.add(`${basePath}.sortDirection`);
      });
    });
    return Array.from(paths);
  }

  private syncActionParamsBySource(action: IElementActionConfig): void {
    const sourceName = this.resolveActionSourceName(action);
    const source = this.getSourceByName(sourceName);
    const current = this.normalizeActionParams(action);
    if (!this.actionUsesSourceParams(action) || !source || !this.isRestSource(source)) {
      action.params = [];
      return;
    }
    const placeholders = this.collectSourcePlaceholderNames(source);
    if (placeholders.length === 0) {
      action.params = [];
      return;
    }
    const currentByName = new Map(current.map((param) => [param.name, param]));
    action.params = placeholders.map((name) => {
      const existing = currentByName.get(name);
      return {
        name,
        value: existing?.value ?? name,
        isPlainValue: existing?.isPlainValue ?? false,
      } as IDataSourceParamMapping;
    });
  }

  private actionUsesSourceParams(action: IElementActionConfig | null | undefined): boolean {
    const type = String(action?.type ?? '').trim();
    return type === 'dataSource' || type === 'navigate';
  }

  private resolveActionSourceName(action: IElementActionConfig | null | undefined): string {
    const type = String(action?.type ?? '').trim();
    if (type === 'navigate') {
      return String(action?.beforeNavigateDataSourceName ?? '').trim();
    }
    return String(action?.dataSourceName ?? '').trim();
  }

  private getSourceByName(sourceName: string): IDataSource | null {
    if (!sourceName) {
      return null;
    }
    const sourceList =
      this.structureService.getStructure()?.dataSources ??
      this.structureService.getPreviewStructure()?.dataSources ??
      [];
    return sourceList.find((source) => String(source?.name ?? '').trim() === sourceName) ?? null;
  }

  private isRestSource(source: IDataSource): boolean {
    return String(source?.type ?? '').toLowerCase() === 'rest';
  }

  private collectSourcePlaceholderNames(source: IDataSource): string[] {
    const placeholders = new Set<string>();
    const url = String(source.params?.['url'] ?? '');
    this.extractParamsFromUrl(url).forEach((name) => placeholders.add(name));
    if (this.shouldUseBodyPlaceholders(source)) {
      const bodyTemplate = source.params?.['body'] ?? source.params?.['payload'];
      this.extractParamsFromUnknown(bodyTemplate).forEach((name) => placeholders.add(name));
    }
    return Array.from(placeholders);
  }

  private shouldUseBodyPlaceholders(source: IDataSource): boolean {
    const method = String(source.params?.['method'] ?? 'GET')
      .trim()
      .toUpperCase();
    return method !== 'GET';
  }

  private extractParamsFromUrl(url: string): string[] {
    const regex = /\{([^}]+)\}/g;
    return Array.from(url.matchAll(regex), (match) => String(match[1] ?? '').trim()).filter(
      Boolean,
    );
  }

  private extractParamsFromUnknown(value: unknown): string[] {
    if (typeof value === 'string') {
      return this.extractParamsFromUrl(value);
    }
    if (Array.isArray(value)) {
      return Array.from(new Set(value.flatMap((item) => this.extractParamsFromUnknown(item))));
    }
    if (value && typeof value === 'object') {
      return Array.from(
        new Set(
          Object.values(value as Record<string, unknown>).flatMap((item) =>
            this.extractParamsFromUnknown(item),
          ),
        ),
      );
    }
    return [];
  }

  private normalizeActionParams(action: IElementActionConfig): IDataSourceParamMapping[] {
    const normalized = this.normalizeParams(action?.params);
    action.params = normalized;
    return normalized;
  }

  private normalizeReloadElementNames(value: unknown): string {
    if (Array.isArray(value)) {
      return value
        .map((item) => String(item ?? '').trim())
        .filter((item) => item.length > 0)
        .join(', ');
    }
    return String(value ?? '');
  }

  private normalizeResponseMode(value: unknown): 'none' | 'download' | 'setValue' {
    const normalized = String(value ?? 'none')
      .trim()
      .toLowerCase();
    if (normalized === 'download' || normalized === 'setvalue') {
      return normalized === 'setvalue' ? 'setValue' : 'download';
    }
    return 'none';
  }

  private normalizeSetValueMode(
    value: unknown,
  ): 'contextPath' | 'template' | 'json' | 'expression' {
    const normalized = String(value ?? 'contextPath')
      .trim()
      .toLowerCase();
    if (normalized === 'template' || normalized === 'json' || normalized === 'expression') {
      return normalized;
    }
    return 'contextPath';
  }

  private normalizeDebounceMs(value: unknown): number {
    const parsed = Number(value ?? 0);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return 0;
    }
    return Math.round(parsed);
  }

  private resolveElementPrimaryDataSourceName(record: Record<string, unknown>): string {
    const tableDataSourceName = String(record['tableDataSourceName'] ?? '').trim();
    if (tableDataSourceName) {
      return tableDataSourceName;
    }
    const dataSource = record['dataSource'];
    if (dataSource && typeof dataSource === 'object') {
      const nestedName = String((dataSource as Record<string, unknown>)['name'] ?? '').trim();
      if (nestedName) {
        return nestedName;
      }
    }
    return String(record['dataSourceName'] ?? '').trim();
  }

  private normalizeParams(raw: unknown): IDataSourceParamMapping[] {
    if (!Array.isArray(raw)) {
      return [];
    }
    return raw
      .map((item) => {
        const value = item as Record<string, unknown>;
        const name = String(value?.['name'] ?? value?.['paramCode'] ?? '').trim();
        if (!name) return null;
        return {
          name,
          value: String(value?.['value'] ?? value?.['paramValue'] ?? ''),
          isPlainValue: Boolean(value?.['isPlainValue']),
        } as IDataSourceParamMapping;
      })
      .filter((item): item is IDataSourceParamMapping => item !== null);
  }

  private normalizeDialogOperation(value: unknown): 'open' | 'close' | 'toggle' {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    if (normalized === 'open' || normalized === 'close' || normalized === 'toggle') {
      return normalized;
    }
    return 'open';
  }

  private emitChanges(): void {
    this.property().value = [...this.actions()];
    this.onValueChange.emit(this.property());
  }

  private resolveSuggestedActionIcon(value: unknown): string {
    const lookup = String(value ?? '')
      .trim()
      .toLowerCase();
    if (!lookup) {
      return '';
    }
    if (
      lookup.includes('view') ||
      lookup.includes('preview') ||
      lookup.includes('perziur') ||
      lookup.includes('rody')
    ) {
      return 'visibility';
    }
    if (
      lookup.includes('delete') ||
      lookup.includes('remove') ||
      lookup.includes('trint') ||
      lookup.includes('salin')
    ) {
      return 'delete';
    }
    if (lookup.includes('copy') || lookup.includes('kopij')) {
      return 'content_copy';
    }
    if (
      lookup.includes('edit') ||
      lookup.includes('update') ||
      lookup.includes('redag') ||
      lookup.includes('tais')
    ) {
      return 'edit';
    }
    return '';
  }

  private reorderActions(fromIndex: number, toIndex: number): void {
    const list = [...this.actions()];
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= list.length ||
      toIndex >= list.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    const [movedAction] = list.splice(fromIndex, 1);
    list.splice(toIndex, 0, movedAction);
    this.actions.set(list);
    this.emitChanges();
  }

  private normalizeToastVariant(value: unknown): 'error' | 'warning' | 'info' | 'success' {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    if (normalized === 'error' || normalized === 'risk' || normalized === 'danger') {
      return 'error';
    }
    if (normalized === 'warning' || normalized === 'warn') {
      return 'warning';
    }
    if (normalized === 'success' || normalized === 'ok') {
      return 'success';
    }
    if (normalized === 'info' || normalized === 'neutral') {
      return 'info';
    }
    return 'info';
  }

  private normalizeToastPosition(
    value: unknown,
  ): 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right' {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    if (
      normalized === 'top-left' ||
      normalized === 'top-center' ||
      normalized === 'top-right' ||
      normalized === 'bottom-left' ||
      normalized === 'bottom-center' ||
      normalized === 'bottom-right'
    ) {
      return normalized;
    }
    return 'top-right';
  }

  private normalizeActionButtonVariant(value: unknown): 'filled' | 'outlined' | 'text' {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    if (normalized === 'filled' || normalized === 'solid') {
      return 'filled';
    }
    if (normalized === 'text') {
      return 'text';
    }
    return 'outlined';
  }

  private normalizeActionButtonTone(value: unknown): 'primary' | 'risk' | 'neutral' {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    if (normalized === 'primary') {
      return 'primary';
    }
    if (normalized === 'risk' || normalized === 'danger' || normalized === 'error') {
      return 'risk';
    }
    return 'neutral';
  }

  private normalizeToastAutoHideMs(value: unknown): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 7000;
  }

  private resolveUseCustomButtonStyle(action: IElementActionConfig | null | undefined): boolean {
    if (typeof action?.useCustomButtonStyle === 'boolean') {
      return action.useCustomButtonStyle;
    }
    return this.hasLegacyCustomButtonStyle(action);
  }

  private hasLegacyCustomButtonStyle(action: IElementActionConfig | null | undefined): boolean {
    const variant = String(action?.buttonVariant ?? '')
      .trim()
      .toLowerCase();
    const tone = String(action?.buttonTone ?? '')
      .trim()
      .toLowerCase();
    return (
      (variant.length > 0 && variant !== 'outlined') ||
      (tone.length > 0 && tone !== 'neutral' && tone !== 'default')
    );
  }
}
