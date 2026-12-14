import { HttpResponse } from '@angular/common/http';
import { inject, Injectable, Injector } from '@angular/core';
import { NavigationExtras, Router } from '@angular/router';
import { get } from 'lodash-es';
import { firstValueFrom } from 'rxjs';
import {
  ElementActionTrigger,
  IElementActionConfig,
  IElementActionRunEvent,
} from '../interfaces/element/element-action.interface';
import { IElementDataSource, IRuntimeVariableDefinition } from '../interfaces/structure.interface';
import { ElementBaseModel } from '../models/structure/element-base.model';
import { DataService } from './data.service';
import { DataSourceService } from './data-source.service';
import { ExpressionService } from './expression.service';
import { ValidatorService } from './validator.service';
import { ConfirmDialogService } from './confirm-dialog.service';
import { RuntimeToastService } from './runtime-toast.service';
import { StructureService } from './structure.service';
import { EventService } from './event.service';
import { UiTranslationService } from './ui-translation.service';
import { MarkupSecurityService } from './markup-security.service';
import { NgxViewBuilderApiService } from './ngx-view-builder-api.service';
import { normalizeStringList } from '../utils/value-utils';
import { applyElementRowContext } from '../utils/element-row-context';
import { EventEmitter } from '../events/event-emitter';

@Injectable({
  providedIn: 'root',
})
export class ElementActionService {
  /**
   * Fires after every action an element runs, whatever its type.
   *
   * The action system is declarative: a button's `events` say `navigate`, `dataSource`,
   * `toast` and so on, and none of that reaches the host application as a callback. This
   * is the seam for the cases where it has to - a button that should run host code rather
   * than one of the built-in action types. Give the action an `actionCode`, listen here,
   * and match on it.
   */
  readonly onActionRun = new EventEmitter<IElementActionRunEvent>();

  private dataSourceService = inject(DataSourceService);

  private dataService = inject(DataService);

  private expressionService = inject(ExpressionService);

  private validatorService = inject(ValidatorService);

  private confirmDialogService = inject(ConfirmDialogService);

  private runtimeToastService = inject(RuntimeToastService);

  private structureService = inject(StructureService);

  private uiTranslationService = inject(UiTranslationService);

  private markupSecurityService = inject(MarkupSecurityService);

  private eventService = inject(EventService);

  // Resolved lazily via Injector (not injected directly): NgxViewBuilderApiService's
  // own APP_INITIALIZER chain constructs this service, so eager injection here would
  // create a circular dependency (NG0200).
  private injector = inject(Injector);

  private router = inject(Router, { optional: true });

  private debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();

  async runActions(
    element: ElementBaseModel,
    actions: IElementActionConfig[] | undefined,
    trigger: ElementActionTrigger = 'click',
    runtimeContext?: Record<string, unknown>,
  ): Promise<void> {
    if (this.isInteractionLocked(element)) {
      return;
    }
    if (!Array.isArray(actions) || actions.length === 0) {
      return;
    }
    const actionList = actions.filter((action) => {
      const actionTrigger = action?.trigger ?? 'click';
      return actionTrigger === 'always' || actionTrigger === trigger;
    });
    for (const action of actionList) {
      if (this.shouldDebounceAction(action, trigger)) {
        this.scheduleDebouncedAction(element, action, trigger, runtimeContext);
        continue;
      }
      const actionSucceeded = await this.runAction(element, action, runtimeContext);
      if (!actionSucceeded) {
        break;
      }
    }
  }

  async runAction(
    element: ElementBaseModel,
    action: IElementActionConfig | undefined,
    inputRuntimeContext?: Record<string, unknown>,
  ): Promise<boolean> {
    if (this.isInteractionLocked(element)) {
      return false;
    }
    if (!action) {
      return true;
    }
    // Elements rendered inside a data row (table cells) carry their row with
    // them, so every action they run resolves {row.*}/{index} without each
    // element component having to know it lives in a row.
    const runtimeContext = applyElementRowContext(element, inputRuntimeContext);
    const normalizedAction = this.normalizeAction(action);
    const canRun = await this.evaluateCondition(
      element,
      normalizedAction.condition,
      runtimeContext,
    );
    if (!canRun) {
      return true;
    }
    if (normalizedAction.validateForm) {
      const isValid = await this.validatorService.validateForm();
      if (!isValid) {
        console.warn('[ElementAction] Action stopped because form is invalid.', {
          element: element?.name,
          actionId: normalizedAction?.id,
          actionLabel: normalizedAction?.label,
          type: normalizedAction?.type,
        });
        return false;
      }
    }
    const isConfirmed = await this.ensureActionConfirmed(normalizedAction, runtimeContext);
    if (!isConfirmed) {
      return true;
    }
    const actionType = String(normalizedAction.type ?? '').trim();
    let actionSucceeded = false;
    if (actionType === 'navigate') {
      actionSucceeded = await this.executeNavigate(element, normalizedAction, runtimeContext);
    } else if (actionType === 'dataSource') {
      actionSucceeded = await this.executeDataSource(element, normalizedAction, runtimeContext);
    } else if (actionType === 'sendMessage') {
      actionSucceeded = this.executeSendMessage(element, normalizedAction, runtimeContext);
    } else if (actionType === 'setValue') {
      actionSucceeded = await this.executeSetValue(normalizedAction, runtimeContext);
    } else if (actionType === 'setOptions') {
      actionSucceeded = await this.executeSetOptions(normalizedAction, runtimeContext);
    } else if (actionType === 'reloadElements') {
      actionSucceeded = await this.executeReloadElements(element, normalizedAction, runtimeContext);
    } else if (actionType === 'dialog') {
      actionSucceeded = await this.executeDialog(normalizedAction, runtimeContext);
    } else if (actionType === 'toast') {
      this.executeToast(normalizedAction, runtimeContext);
      actionSucceeded = true;
    } else if (actionType === 'validate') {
      actionSucceeded = await this.executeValidate();
    } else if (actionType === 'submit') {
      actionSucceeded = await this.executeSubmit();
    }
    // Announced even for an action with no type at all: an action that carries only an
    // `actionCode` is exactly the "let the host handle this" case, and it must not be
    // swallowed by the early return below.
    this.onActionRun.fire({
      element,
      action: normalizedAction,
      actionCode: String(normalizedAction.actionCode ?? '').trim(),
      trigger: normalizedAction.trigger ?? 'click',
      succeeded: actionSucceeded,
      runtimeContext,
    });
    if (!actionType) {
      return false;
    }
    if (actionSucceeded && actionType !== 'toast') {
      this.executePostActionToast(normalizedAction, runtimeContext);
    }
    return actionSucceeded;
  }

  private shouldDebounceAction(
    action: IElementActionConfig,
    trigger: ElementActionTrigger,
  ): boolean {
    // Debounce is "the delay between the trigger and the action", for any trigger the
    // creator puts it on, not only typing; load triggers run once and are never delayed.
    const normalizedTrigger = String(trigger ?? '').trim();
    if (['beforeLoad', 'onLoad', 'afterLoad'].includes(normalizedTrigger)) {
      return false;
    }
    return this.normalizeDebounceMs(action?.debounceMs) > 0;
  }

  private scheduleDebouncedAction(
    element: ElementBaseModel,
    action: IElementActionConfig,
    trigger: ElementActionTrigger,
    runtimeContext?: Record<string, unknown>,
  ): void {
    const normalizedAction = this.normalizeAction(action);
    const key = this.resolveDebounceKey(element, normalizedAction, trigger);
    const currentTimer = this.debounceTimers.get(key);
    if (currentTimer) {
      clearTimeout(currentTimer);
    }
    const contextSnapshot = runtimeContext ? { ...runtimeContext } : undefined;
    const timer = setTimeout(() => {
      this.debounceTimers.delete(key);
      void this.runAction(element, normalizedAction, contextSnapshot);
    }, this.normalizeDebounceMs(normalizedAction.debounceMs));
    this.debounceTimers.set(key, timer);
  }

  private resolveDebounceKey(
    element: ElementBaseModel,
    action: IElementActionConfig,
    trigger: ElementActionTrigger,
  ): string {
    const elementKey =
      String(element?.name ?? '').trim() || String(element?.dataPath ?? '').trim() || 'element';
    const actionKey =
      String(action?.id ?? '').trim() ||
      String(action?.actionCode ?? '').trim() ||
      String(action?.label ?? '').trim() ||
      String(action?.type ?? '').trim() ||
      'action';
    return `${elementKey}:${trigger}:${actionKey}`;
  }

  private async evaluateCondition(
    element: ElementBaseModel,
    condition: string | undefined,
    runtimeContext?: Record<string, unknown>,
  ): Promise<boolean> {
    const normalized = String(condition ?? '').trim();
    if (!normalized) {
      return true;
    }
    try {
      const expression = this.expressionService
        .applyContextToExpression(this.normalizeConditionExpression(normalized), element)
        .trim();
      if (!expression) {
        return true;
      }
      const context = this.dataService.buildRuntimeContext(runtimeContext);
      const result = await this.expressionService.runPropertyCondition(context, expression);
      return !!result;
    } catch {
      return false;
    }
  }

  private normalizeConditionExpression(expression: string): string {
    return String(expression ?? '')
      .replace(/\{([^}]+)\}/g, (_: string, token: string) => String(token ?? '').trim())
      .trim();
  }

  private isInteractionLocked(element: ElementBaseModel | null | undefined): boolean {
    if (!element) {
      return false;
    }
    if (Boolean((element as Record<string, unknown>)['__pfInteractionLocked'])) {
      return true;
    }
    return Boolean(element.readOnly) || Boolean(element.disabled);
  }

  private async executeNavigate(
    element: ElementBaseModel,
    action: IElementActionConfig,
    runtimeContext?: Record<string, unknown>,
  ): Promise<boolean> {
    const resolverResult = await this.executeBeforeNavigateDataSource(
      element,
      action,
      runtimeContext,
    );
    if (!resolverResult.succeeded) {
      return false;
    }
    const resolvedTarget = this.resolveTemplate(String(action.navigateTo ?? ''), runtimeContext);
    const target = this.markupSecurityService.sanitizeNavigationUrl(resolvedTarget);
    if (!target) {
      return false;
    }
    if (action.openInNewTab) {
      if (typeof window !== 'undefined' && typeof window.open === 'function') {
        window.open(target, '_blank', 'noopener,noreferrer');
      }
      return true;
    }
    if (target.startsWith('/') && this.router) {
      const navigationExtras = this.buildNavigationStateExtras(
        action,
        resolverResult.responseData,
      );
      await this.router.navigateByUrl(target, navigationExtras).catch(() => {
        this.navigateWithWindow(target);
      });
      return true;
    }
    this.navigateWithWindow(target);
    return true;
  }

  /**
   * Turns the before-navigate data source's response into `NavigationExtras.state`,
   * Angular's built-in way to carry a value into the next route without round-tripping
   * it through the URL. The target page reads it back via `__route.state`
   * (see `RuntimeVariablesService`).
   */
  private buildNavigationStateExtras(
    action: IElementActionConfig,
    responseData: unknown,
  ): NavigationExtras | undefined {
    if (!action.passResponseAsNavigationState || responseData === undefined) {
      return undefined;
    }
    const stateKey = String(action.navigationStateKey ?? '').trim();
    const isPlainObject =
      typeof responseData === 'object' && responseData !== null && !Array.isArray(responseData);
    const state = stateKey
      ? { [stateKey]: responseData }
      : isPlainObject
        ? (responseData as Record<string, unknown>)
        : { value: responseData };
    return { state };
  }

  private async executeBeforeNavigateDataSource(
    element: ElementBaseModel,
    action: IElementActionConfig,
    runtimeContext?: Record<string, unknown>,
  ): Promise<{ succeeded: boolean; responseData?: unknown }> {
    const dataSourceName = this.resolveTemplate(
      String(action.beforeNavigateDataSourceName ?? ''),
      runtimeContext,
    );
    if (!dataSourceName) {
      return { succeeded: true };
    }
    if (runtimeContext?.['item'] !== undefined) {
      this.dataService.setValue('__action.item', runtimeContext['item']);
    }
    if (runtimeContext?.['row'] !== undefined) {
      this.dataService.setValue('__action.row', runtimeContext['row']);
    }
    const sourceRef: IElementDataSource = {
      name: dataSourceName,
      useFor: 'value',
      params: Array.isArray(action.params) ? [...action.params] : [],
    };
    try {
      const result = await firstValueFrom(
        this.dataSourceService.reloadDataSource$(sourceRef, element, runtimeContext),
      );
      const responseData = this.resolveResponseData(result, action.responseDataPath);
      const targetPath = this.resolveTemplate(
        String(action.responseTargetPath ?? ''),
        runtimeContext,
      );
      if (targetPath) {
        await this.assignActionResponseValue(
          element,
          {
            ...action,
            responseTargetPath: targetPath,
          },
          responseData,
          runtimeContext,
        );
      }
      return { succeeded: true, responseData };
    } catch (error) {
      console.error('[ElementAction] Failed to execute navigate resolver dataSource.', {
        element: element?.name,
        actionId: action?.id,
        actionLabel: action?.label,
        dataSourceName,
        error: error instanceof Error ? error.message : error,
      });
      return { succeeded: false };
    }
  }

  /**
   * Pushes a message into a websocket source that is already connected. The socket stays
   * the one the view is listening on, so whatever the server broadcasts in reply arrives
   * through the very same source - no second connection, no REST detour.
   */
  private executeSendMessage(
    element: ElementBaseModel,
    action: IElementActionConfig,
    runtimeContext?: Record<string, unknown>,
  ): boolean {
    const dataSourceName = this.resolveTemplate(
      String(action.dataSourceName ?? ''),
      runtimeContext,
    );
    if (!dataSourceName) {
      console.warn('[ElementAction] sendMessage action skipped: dataSourceName not specified.', {
        element: element?.name,
        actionId: action?.id,
        actionLabel: action?.label,
      });
      return false;
    }
    const payload = this.resolveMessagePayload(
      String(action.messagePayload ?? ''),
      runtimeContext,
    );
    return this.dataSourceService.sendWebsocketMessage(
      dataSourceName,
      payload,
      element,
      runtimeContext,
    );
  }

  /**
   * A JSON message is parsed before placeholders are filled in, never after: the plain
   * `{token}` substitution cannot tell `{"action":"publish"}` from a placeholder and would
   * swallow the whole object. Only the string values inside carry placeholders.
   */
  private resolveMessagePayload(
    rawPayload: string,
    runtimeContext?: Record<string, unknown>,
  ): unknown {
    const trimmed = String(rawPayload ?? '').trim();
    if (!trimmed) {
      return '';
    }
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return this.resolvePayloadPlaceholders(JSON.parse(trimmed), runtimeContext);
      } catch {
        // Not JSON after all - fall through and treat it as plain text.
      }
    }
    return this.resolveTemplate(trimmed, runtimeContext);
  }

  private resolvePayloadPlaceholders(
    value: unknown,
    runtimeContext?: Record<string, unknown>,
  ): unknown {
    if (typeof value === 'string') {
      return this.resolveTemplate(value, runtimeContext);
    }
    if (Array.isArray(value)) {
      return value.map((entry) => this.resolvePayloadPlaceholders(entry, runtimeContext));
    }
    if (value && typeof value === 'object') {
      const source = value as Record<string, unknown>;
      const resolved: Record<string, unknown> = {};
      Object.keys(source).forEach((key) => {
        resolved[key] = this.resolvePayloadPlaceholders(source[key], runtimeContext);
      });
      return resolved;
    }
    return value;
  }

  private async executeDataSource(
    element: ElementBaseModel,
    action: IElementActionConfig,
    runtimeContext?: Record<string, unknown>,
  ): Promise<boolean> {
    const dataSourceName = this.resolveTemplate(
      String(action.dataSourceName ?? ''),
      runtimeContext,
    );
    if (!dataSourceName) {
      console.warn('[ElementAction] dataSource action skipped: dataSourceName not specified.', {
        element: element?.name,
        actionId: action?.id,
        actionLabel: action?.label,
      });
      return false;
    }
    if (runtimeContext?.['item'] !== undefined) {
      this.dataService.setValue('__action.item', runtimeContext['item']);
    }
    if (runtimeContext?.['row'] !== undefined) {
      this.dataService.setValue('__action.row', runtimeContext['row']);
    }
    const sourceRef: IElementDataSource = {
      name: dataSourceName,
      useFor: 'value',
      params: Array.isArray(action.params) ? [...action.params] : [],
    };
    const requestRuntimeContext = this.shouldRequestBinaryDownload(action)
      ? {
          ...(runtimeContext ?? {}),
          __pfDataSourceResponseType: 'blob',
          __pfObserveResponse: true,
        }
      : runtimeContext;
    try {
      const result = await firstValueFrom(
        this.dataSourceService.reloadDataSource$(sourceRef, element, requestRuntimeContext),
      );
      await this.handleActionResponse(element, action, result, runtimeContext);
      await this.reloadCurrentElementIfNeeded(element, action, runtimeContext, dataSourceName);
      await this.reloadLinkedDataSources(element, action, runtimeContext, dataSourceName);
      // "Elements to reload" after a successful call (save, then refresh the list).
      if (this.parseNameList(action.reloadElementNames).length > 0) {
        await this.executeReloadElements(element, action, runtimeContext);
      }
      this.queueReloadOnReturnIfNeeded(action);
      const shouldMarkPristine =
        action.validateForm === true ||
        String(action.trigger ?? '')
          .trim()
          .toLowerCase() === 'submit';
      if (shouldMarkPristine) {
        this.dataService.markPristine();
      }
      return true;
    } catch (error) {
      console.error('[ElementAction] Failed to execute dataSource action.', {
        element: element?.name,
        actionId: action?.id,
        actionLabel: action?.label,
        dataSourceName,
        error: error instanceof Error ? error.message : error,
      });
      return false;
    }
  }

  private async executeDialog(
    action: IElementActionConfig,
    runtimeContext?: Record<string, unknown>,
  ): Promise<boolean> {
    const resolvedDialogName = this.resolveTemplate(
      String(action.dialogName ?? ''),
      runtimeContext,
    );
    const openPath = this.resolveDialogOpenPath(resolvedDialogName);
    if (!openPath) {
      console.warn('[ElementAction] dialog action skipped: dialogName not specified.', {
        actionId: action?.id,
        actionLabel: action?.label,
      });
      return false;
    }

    const operation = this.normalizeDialogOperation(action.dialogOperation);
    const currentValue = Boolean(this.dataService.getValue(openPath));
    const nextValue = operation === 'open' ? true : operation === 'close' ? false : !currentValue;

    await this.dataService.setValue(openPath, nextValue);
    return true;
  }

  private async executeSetValue(
    action: IElementActionConfig,
    runtimeContext?: Record<string, unknown>,
  ): Promise<boolean> {
    const targetPath = this.resolveTemplate(String(action.setValueTargetPath ?? ''), runtimeContext);
    if (!targetPath) {
      console.warn('[ElementAction] setValue action skipped: target path not specified.', {
        actionId: action?.id,
        actionLabel: action?.label,
      });
      return false;
    }
    const value = this.resolveSetValuePayload(action, runtimeContext);
    const targetPaths = this.resolveActionTargetPaths(targetPath);
    if (targetPaths.length === 0) {
      return false;
    }
    for (const path of targetPaths) {
      await this.dataService.setValue(path, value);
    }
    return true;
  }

  private async executeSetOptions(
    action: IElementActionConfig,
    runtimeContext?: Record<string, unknown>,
  ): Promise<boolean> {
    const targetElementName = this.resolveTemplate(
      String(action.setOptionsTargetElement ?? ''),
      runtimeContext,
    );
    const targetElement = this.resolveElementByName(targetElementName);
    if (!targetElement) {
      console.warn('[ElementAction] setOptions action skipped: target element not found.', {
        actionId: action?.id,
        actionLabel: action?.label,
        targetElementName,
      });
      return false;
    }
    const value = this.resolveSetOptionsPayload(action, runtimeContext);
    const targetRecord = targetElement as ElementBaseModel & {
      setOptions?: (result: unknown) => void;
      options?: unknown[];
      dataSourceLoaded?: boolean;
      afterDataSourceLoad?: { fire?: () => void };
    };
    if (typeof targetRecord.setOptions === 'function') {
      targetRecord.setOptions(value);
    } else if (Array.isArray(value)) {
      targetRecord.options = value;
    } else {
      console.warn('[ElementAction] setOptions action skipped: target cannot consume options.', {
        actionId: action?.id,
        actionLabel: action?.label,
        targetElementName,
      });
      return false;
    }
    targetRecord.dataSourceLoaded = true;
    targetRecord.afterDataSourceLoad?.fire?.();
    // Radio, checkbox, list box and the other choice elements re-read their options on a
    // property change, the same signal setElementProperty('options') sends.
    this.eventService.afterPropertyChanged.fire({
      payload: {
        elementNameOrPath: String(targetElement.dataPath ?? targetElement.name ?? ''),
        propertyKey: 'options',
        value: targetRecord.options,
      },
    });
    return true;
  }

  private async executeReloadElements(
    element: ElementBaseModel,
    action: IElementActionConfig,
    runtimeContext?: Record<string, unknown>,
  ): Promise<boolean> {
    const elementNames = this.parseNameList(action.reloadElementNames);
    if (elementNames.length === 0) {
      console.warn('[ElementAction] reloadElements action skipped: no elements specified.', {
        element: element?.name,
        actionId: action?.id,
        actionLabel: action?.label,
      });
      return false;
    }
    let successCount = 0;
    for (const elementName of elementNames) {
      const targetElement = this.resolveElementByName(elementName);
      if (!targetElement) {
        console.warn('[ElementAction] Element not found for reload.', {
          sourceElement: element?.name,
          actionId: action?.id,
          actionLabel: action?.label,
          targetElementName: elementName,
        });
        continue;
      }
      const dataSourceName = this.resolvePrimaryDataSourceName(targetElement);
      if (!dataSourceName) {
        console.warn('[ElementAction] Element does not have a primary data source for reload.', {
          sourceElement: element?.name,
          actionId: action?.id,
          actionLabel: action?.label,
          targetElementName: elementName,
        });
        continue;
      }
      try {
        await firstValueFrom(
          this.dataSourceService.reloadDataSource$(dataSourceName, targetElement, runtimeContext),
        );
        successCount += 1;
      } catch (error) {
        console.warn('[ElementAction] Failed to reload element data source.', {
          sourceElement: element?.name,
          actionId: action?.id,
          actionLabel: action?.label,
          targetElementName: elementName,
          dataSourceName,
          error: error instanceof Error ? error.message : error,
        });
      }
    }
    return successCount > 0;
  }

  private async executeValidate(): Promise<boolean> {
    const isValid = await this.validatorService.validateForm();
    const issues = this.validatorService.getValidationIssues();
    this.getApiService().notifyValidationResult(isValid, issues);
    return isValid;
  }

  private async executeSubmit(): Promise<boolean> {
    const isValid = await this.validatorService.validateForm();
    const issues = this.validatorService.getValidationIssues();
    if (isValid) {
      await this.runFormSubmitTriggers();
    }
    const payload = this.structureService.buildSubmitPayload();
    this.getApiService().notifyComplete(isValid, payload, issues);
    if (isValid) {
      this.dataService.markPristine();
    }
    return isValid;
  }

  /**
   * The `submit` trigger: when the form is submitted, every element's submit actions run
   * before the data is handed to the host. A button's own submit actions already run on
   * its click, so buttons are left out here.
   */
  async runFormSubmitTriggers(): Promise<void> {
    const elements = Object.values(this.structureService.flatModelMap ?? {}) as ElementBaseModel[];
    for (const element of elements) {
      if (!element || String(element.type ?? '') === 'button') {
        continue;
      }
      const events = (element as ElementBaseModel & { events?: IElementActionConfig[] }).events;
      if (!Array.isArray(events) || !events.some((action) => action?.trigger === 'submit')) {
        continue;
      }
      await this.runActions(
        element,
        events.filter((action) => action?.trigger === 'submit'),
        'submit',
      );
    }
  }

  private getApiService(): NgxViewBuilderApiService {
    return this.injector.get(NgxViewBuilderApiService);
  }

  private async handleActionResponse(
    element: ElementBaseModel,
    action: IElementActionConfig,
    result: unknown,
    runtimeContext?: Record<string, unknown>,
  ): Promise<void> {
    const mode = this.normalizeResponseMode(action.responseMode);
    if (mode === 'none') {
      return;
    }
    const responseData = this.resolveResponseData(result, action.responseDataPath);
    if (mode === 'download') {
      await this.downloadActionResponse(responseData, action, runtimeContext);
      return;
    }
    if (mode === 'setValue') {
      await this.assignActionResponseValue(element, action, responseData, runtimeContext);
    }
  }

  private async reloadCurrentElementIfNeeded(
    element: ElementBaseModel,
    action: IElementActionConfig,
    runtimeContext: Record<string, unknown> | undefined,
    primaryDataSourceName: string,
  ): Promise<void> {
    if (!action.reloadCurrentElementAfterSuccess) {
      return;
    }
    const currentElementSourceName = this.resolvePrimaryDataSourceName(element);
    if (!currentElementSourceName || currentElementSourceName === primaryDataSourceName) {
      return;
    }
    try {
      await firstValueFrom(
        this.dataSourceService.reloadDataSource$(currentElementSourceName, element, runtimeContext),
      );
    } catch (error) {
      console.warn('[ElementAction] Failed to reload current element data source.', {
        element: element?.name,
        actionId: action?.id,
        actionLabel: action?.label,
        dataSourceName: currentElementSourceName,
        error: error instanceof Error ? error.message : error,
      });
    }
  }

  private async reloadLinkedDataSources(
    element: ElementBaseModel,
    action: IElementActionConfig,
    runtimeContext: Record<string, unknown> | undefined,
    primaryDataSourceName: string,
  ): Promise<void> {
    const dataSourceNames = this.parseLinkedDataSourceNames(action.reloadDataSourceNames).filter(
      (name) => name !== primaryDataSourceName,
    );
    for (const name of dataSourceNames) {
      try {
        const contextElements = this.resolveDataSourceConsumerElements(name, element);
        for (const contextElement of contextElements) {
          await firstValueFrom(
            this.dataSourceService.reloadDataSource$(name, contextElement, runtimeContext),
          );
        }
      } catch (error) {
        console.warn('[ElementAction] Failed to reload linked dataSource.', {
          element: element?.name,
          actionId: action?.id,
          actionLabel: action?.label,
          dataSourceName: name,
          error: error instanceof Error ? error.message : error,
        });
      }
    }
  }

  private parseLinkedDataSourceNames(value: unknown): string[] {
    return this.parseNameList(value);
  }

  private queueReloadOnReturnIfNeeded(action: IElementActionConfig): void {
    const elementNames = this.parseNameList(action.reloadOnReturnElementNames);
    if (elementNames.length === 0) {
      return;
    }
    this.dataSourceService.queueReturnReloadForElements(elementNames);
  }

  private parseNameList(value: unknown): string[] {
    return normalizeStringList(value);
  }

  private resolveResponseData(result: unknown, responsePath: unknown): unknown {
    const normalizedPath = String(responsePath ?? '').trim();
    if (!normalizedPath) {
      return result;
    }
    const direct = get(result as Record<string, unknown>, normalizedPath);
    return direct === undefined ? result : direct;
  }

  private resolveDataSourceConsumerElements(
    dataSourceName: string,
    fallbackElement: ElementBaseModel,
  ): ElementBaseModel[] {
    const normalizedName = String(dataSourceName ?? '').trim();
    if (!normalizedName) {
      return [fallbackElement];
    }
    const found = new Map<string, ElementBaseModel>();
    const visited = new WeakSet<object>();
    const skippedKeys = new Set([
      'dataService',
      'modelService',
      'structureService',
      'parentElement',
      'onDataSourceChanged',
      'onOptionChanged',
      'onValueChanging',
      'onValueChanged',
    ]);
    const visit = (value: unknown): void => {
      if (!value || typeof value !== 'object') {
        return;
      }
      if (visited.has(value)) {
        return;
      }
      visited.add(value);
      const record = value as Record<string, unknown>;
      if (this.elementUsesDataSource(record, normalizedName)) {
        const key = String(record['name'] ?? '').trim() || String(found.size);
        found.set(key, value as ElementBaseModel);
      }
      for (const [key, child] of Object.entries(record)) {
        if (skippedKeys.has(key)) {
          continue;
        }
        if (Array.isArray(child)) {
          child.forEach(visit);
        } else if (child && typeof child === 'object') {
          visit(child);
        }
      }
    };
    const structure =
      this.structureService.getPreviewStructure() ?? this.structureService.getStructure();
    Object.values(structure?.elements ?? {}).forEach(visit);
    return found.size > 0 ? Array.from(found.values()) : [fallbackElement];
  }

  private elementUsesDataSource(record: Record<string, unknown>, dataSourceName: string): boolean {
    const directNames = [
      record['tableDataSourceName'],
      record['dataSourceName'],
      record['columnSettingsDataSourceName'],
      record['headerMenuDataSourceName'],
    ];
    if (directNames.some((value) => String(value ?? '').trim() === dataSourceName)) {
      return true;
    }
    const dataSource = record['dataSource'] as Record<string, unknown> | undefined;
    return String(dataSource?.['name'] ?? '').trim() === dataSourceName;
  }

  private resolveElementByName(elementName: string): ElementBaseModel | null {
    const normalized = String(elementName ?? '').trim();
    if (!normalized) {
      return null;
    }
    return (
      this.structureService.getPreviewElement(normalized) ??
      this.structureService.getElement(normalized) ??
      null
    );
  }

  private resolvePrimaryDataSourceName(element: ElementBaseModel | null | undefined): string {
    const record =
      element && typeof element === 'object' ? (element as Record<string, unknown>) : null;
    if (!record) {
      return '';
    }
    const tableDataSourceName = String(record['tableDataSourceName'] ?? '').trim();
    if (tableDataSourceName) {
      return tableDataSourceName;
    }
    const dataSource = record['dataSource'];
    if (dataSource && typeof dataSource === 'object') {
      const dataSourceName = String((dataSource as Record<string, unknown>)['name'] ?? '').trim();
      if (dataSourceName) {
        return dataSourceName;
      }
    }
    return String(record['dataSourceName'] ?? '').trim();
  }

  private normalizeResponseMode(value: unknown): 'none' | 'download' | 'setValue' {
    const normalized = String(value ?? 'none')
      .trim()
      .toLowerCase();
    if (normalized === 'download') {
      return 'download';
    }
    if (normalized === 'setvalue') {
      return 'setValue';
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

  private async downloadActionResponse(
    value: unknown,
    action: IElementActionConfig,
    runtimeContext?: Record<string, unknown>,
  ): Promise<void> {
    const fileName =
      this.resolveTemplate(String(action.responseFileName ?? ''), runtimeContext) || 'file';
    const resource = this.isBlobHttpResponse(value)
      ? await this.resolveHttpDownloadResponse(value, fileName)
      : await this.resolveDownloadResource(value, fileName);
    if (!resource) {
      return;
    }
    this.triggerLinkDownload(resource.url, resource.fileName);
    if (resource.revokeOnDispose) {
      setTimeout(() => URL.revokeObjectURL(resource.url), 1000);
    }
  }

  private async assignActionResponseValue(
    element: ElementBaseModel,
    action: IElementActionConfig,
    value: unknown,
    runtimeContext?: Record<string, unknown>,
  ): Promise<void> {
    const explicitPath = this.resolveTemplate(String(action.responseTargetPath ?? ''), runtimeContext);
    let targetPath = explicitPath;
    if (!targetPath) {
      const targetElementName = this.resolveTemplate(
        String(action.responseTargetElement ?? ''),
        runtimeContext,
      );
      const targetElement = this.resolveElementByName(targetElementName);
      targetPath = String(targetElement?.dataPath ?? '').trim();
      if (!targetPath) {
        targetPath = targetElementName;
      }
    }
    if (!targetPath) {
      console.warn('[ElementAction] response setValue skipped: target path not specified.', {
        element: element?.name,
        actionId: action?.id,
        actionLabel: action?.label,
      });
      return;
    }
    const targetPaths = this.resolveActionTargetPaths(targetPath);
    for (const path of targetPaths) {
      await this.dataService.setValue(path, value);
    }
  }

  private resolveSetValuePayload(
    action: IElementActionConfig,
    runtimeContext?: Record<string, unknown>,
  ): unknown {
    const mode = this.normalizeSetValueMode(action.setValueMode);
    const rawValue = String(action.setValueValue ?? '');
    if (mode === 'expression') {
      const expression = rawValue.trim();
      if (!expression) {
        return null;
      }
      const context = this.dataService.buildRuntimeContext(runtimeContext);
      const result = this.expressionService.runPropertyConditionSync(context, expression);
      return result === undefined ? null : result;
    }
    if (mode === 'template') {
      // A template that is itself JSON keeps its shape; tokens are filled in its strings.
      const structured = this.resolveJsonWithTokens(rawValue, runtimeContext, false);
      return structured !== undefined ? structured : this.resolveTemplate(rawValue, runtimeContext);
    }
    if (mode === 'json') {
      // In a setValue JSON value every string is a context path ("row.id"), as documented.
      const structured = this.resolveJsonWithTokens(rawValue, runtimeContext, true);
      if (structured !== undefined) {
        return structured;
      }
      const resolved = this.resolveTemplate(rawValue, runtimeContext).trim();
      if (!resolved) {
        return null;
      }
      try {
        return JSON.parse(resolved);
      } catch {
        return resolved;
      }
    }
    return this.resolveContextValue(rawValue, runtimeContext);
  }

  private resolveSetOptionsPayload(
    action: IElementActionConfig,
    runtimeContext?: Record<string, unknown>,
  ): unknown {
    const mode = this.normalizeSetValueMode(action.setOptionsMode);
    const rawValue = String(action.setOptionsValue ?? '');
    // Option lists hold literal labels and values; only {tokens} inside them are resolved.
    if (mode === 'json' || mode === 'template') {
      const structured = this.resolveJsonWithTokens(rawValue, runtimeContext, false);
      if (structured !== undefined) {
        return structured;
      }
    }
    return this.resolveSetValuePayload(
      {
        ...action,
        setValueMode: action.setOptionsMode,
        setValueValue: action.setOptionsValue,
      },
      runtimeContext,
    );
  }

  /**
   * Parses a JSON literal before any token replacement (its own braces would otherwise read
   * as a {token}), then fills tokens inside its strings. A string that is exactly one token
   * keeps the value's type. With `stringsArePaths`, a plain string naming a context path is
   * replaced by that value. Returns undefined when the text is not JSON.
   */
  private resolveJsonWithTokens(
    rawValue: string,
    runtimeContext: Record<string, unknown> | undefined,
    stringsArePaths: boolean,
  ): unknown {
    const text = String(rawValue ?? '').trim();
    if (!text || (!text.startsWith('{') && !text.startsWith('['))) {
      return undefined;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return undefined;
    }
    const context = this.dataService.buildRuntimeContext(runtimeContext);
    const resolveString = (value: string): unknown => {
      const single = value.match(/^\{\{?\s*([^{}]+?)\s*\}?\}$/);
      if (single) {
        const resolved = get(context, single[1].trim());
        return resolved === undefined ? null : resolved;
      }
      if (/\{[^}]+\}/.test(value)) {
        return this.resolveTemplate(value, runtimeContext);
      }
      if (stringsArePaths) {
        const resolved = get(context, value.trim());
        if (resolved !== undefined) {
          return resolved;
        }
      }
      return value;
    };
    const walk = (node: unknown): unknown => {
      if (typeof node === 'string') {
        return resolveString(node);
      }
      if (Array.isArray(node)) {
        return node.map((item) => walk(item));
      }
      if (node && typeof node === 'object') {
        return Object.fromEntries(
          Object.entries(node as Record<string, unknown>).map(([key, value]) => [key, walk(value)]),
        );
      }
      return node;
    };
    return walk(parsed);
  }

  private resolveContextValue(
    valuePath: string,
    runtimeContext?: Record<string, unknown>,
  ): unknown {
    const normalizedPath = String(valuePath ?? '')
      .trim()
      .replace(/^\{+/, '')
      .replace(/\}+$/, '')
      .trim();
    if (!normalizedPath) {
      return null;
    }
    const context = this.dataService.buildRuntimeContext(runtimeContext);
    const resolved = get(context, normalizedPath);
    return resolved === undefined ? null : resolved;
  }

  private resolveActionTargetPaths(targetPath: string): string[] {
    const normalizedPath = String(targetPath ?? '').trim();
    if (!normalizedPath) {
      return [];
    }
    const targets = new Set<string>();
    const variableDefinitions = this.getRuntimeVariableDefinitions();
    const directVariableName = normalizedPath.startsWith('__variables.')
      ? normalizedPath.slice('__variables.'.length).trim()
      : normalizedPath;
    const variableDefinition =
      variableDefinitions.find((entry) => String(entry?.name ?? '').trim() === directVariableName) ??
      null;

    if (normalizedPath.startsWith('__variables.')) {
      targets.add(normalizedPath);
    } else if (variableDefinition) {
      targets.add(`__variables.${directVariableName}`);
    } else {
      targets.add(normalizedPath);
    }

    if (variableDefinition && Boolean(variableDefinition.includeInDataJson)) {
      const projectedPath = String(variableDefinition.targetPath ?? '').trim() || directVariableName;
      if (projectedPath) {
        targets.add(projectedPath);
      }
    }

    return Array.from(targets);
  }

  private getRuntimeVariableDefinitions(): IRuntimeVariableDefinition[] {
    const candidates = [
      this.structureService.getPreviewStructure()?.settings?.['variables'],
      this.structureService.getStructure()?.settings?.['variables'],
    ];
    for (const candidate of candidates) {
      if (Array.isArray(candidate)) {
        return candidate.filter((entry) => entry && typeof entry === 'object');
      }
    }
    return [];
  }

  private async resolveDownloadResource(
    value: unknown,
    fallbackName: string,
  ): Promise<{ url: string; fileName: string; revokeOnDispose: boolean } | null> {
    if (value === null || value === undefined) {
      return null;
    }
    if (value instanceof Blob) {
      return this.createDownloadResource(value, fallbackName, true);
    }
    if (value instanceof ArrayBuffer) {
      return this.createDownloadResource(
        new Blob([value], { type: 'application/octet-stream' }),
        fallbackName,
        true,
      );
    }
    if (value instanceof Uint8Array) {
      return this.createDownloadResource(
        new Blob([value.slice()], { type: 'application/octet-stream' }),
        fallbackName,
        true,
      );
    }
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed) {
        return null;
      }
      if (
        trimmed.startsWith('http://') ||
        trimmed.startsWith('https://') ||
        trimmed.startsWith('blob:') ||
        trimmed.startsWith('data:')
      ) {
        return { url: trimmed, fileName: fallbackName, revokeOnDispose: false };
      }
      const nested = this.parseStructuredResponse(trimmed);
      if (nested !== trimmed) {
        return this.resolveDownloadResource(nested, fallbackName);
      }
      const base64Blob = this.createBlobFromBase64(trimmed);
      if (base64Blob) {
        return this.createDownloadResource(base64Blob, fallbackName, true);
      }
      return this.createDownloadResource(
        new Blob([trimmed], { type: 'text/plain;charset=utf-8' }),
        fallbackName,
        true,
      );
    }
    if (typeof value === 'object') {
      const record = value as Record<string, unknown>;
      const fileName = String(
        record['fileName'] ?? record['name'] ?? record['filename'] ?? fallbackName,
      ).trim() || fallbackName;
      const directUrl = String(
        record['url'] ?? record['downloadUrl'] ?? record['href'] ?? record['src'] ?? '',
      ).trim();
      if (directUrl) {
        return { url: directUrl, fileName, revokeOnDispose: false };
      }
      const nestedContent =
        record['content'] ??
        record['data'] ??
        record['base64'] ??
        record['blob'] ??
        record['file'] ??
        record['result'] ??
        null;
      if (nestedContent !== null && nestedContent !== undefined && nestedContent !== value) {
        return this.resolveDownloadResource(nestedContent, fileName);
      }
    }
    return null;
  }

  private isBlobHttpResponse(value: unknown): value is HttpResponse<Blob> {
    return value instanceof HttpResponse && value.body instanceof Blob;
  }

  private async resolveHttpDownloadResponse(
    response: HttpResponse<Blob>,
    fallbackName: string,
  ): Promise<{ url: string; fileName: string; revokeOnDispose: boolean } | null> {
    const body = response.body;
    if (!(body instanceof Blob)) {
      return null;
    }
    const contentType = String(
      response.headers.get('content-type') || body.type || 'application/octet-stream',
    );
    const disposition = response.headers.get('content-disposition');
    const fileName = this.parseContentDispositionFileName(disposition) || fallbackName || 'file';
    if (this.shouldUseBlobAsFile(contentType, disposition)) {
      return this.createDownloadResource(body, fileName, true);
    }
    const text = await body.text();
    const structuredPayload = this.parseStructuredResponse(text);
    const resolved = await this.resolveDownloadResource(structuredPayload, fileName);
    if (resolved) {
      return resolved;
    }
    return this.createDownloadResource(body, fileName, true);
  }

  private shouldUseBlobAsFile(contentType: string, disposition: string | null): boolean {
    const normalizedType = String(contentType ?? '')
      .trim()
      .toLowerCase();
    const normalizedDisposition = String(disposition ?? '')
      .trim()
      .toLowerCase();
    if (normalizedDisposition.includes('attachment')) {
      return true;
    }
    if (!normalizedType) {
      return true;
    }
    if (
      normalizedType.startsWith('image/') ||
      normalizedType.includes('pdf') ||
      normalizedType.includes('octet-stream') ||
      normalizedType.includes('zip') ||
      normalizedType.includes('excel') ||
      normalizedType.includes('spreadsheet') ||
      normalizedType.includes('msword') ||
      normalizedType.includes('officedocument')
    ) {
      return true;
    }
    return !(
      normalizedType.includes('json') ||
      normalizedType.startsWith('text/') ||
      normalizedType.includes('javascript') ||
      normalizedType.includes('xml')
    );
  }

  private parseContentDispositionFileName(value: string | null): string {
    const text = String(value ?? '').trim();
    if (!text) {
      return '';
    }
    const utfMatch = text.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
    if (utfMatch?.[1]) {
      try {
        return decodeURIComponent(utfMatch[1].trim().replace(/^"|"$/g, ''));
      } catch {
        return utfMatch[1].trim().replace(/^"|"$/g, '');
      }
    }
    const basicMatch = text.match(/filename\s*=\s*("?)([^";]+)\1/i);
    return String(basicMatch?.[2] ?? '').trim();
  }

  private parseStructuredResponse(value: string): unknown {
    const text = String(value ?? '').trim();
    if (
      (text.startsWith('{') && text.endsWith('}')) ||
      (text.startsWith('[') && text.endsWith(']'))
    ) {
      try {
        return JSON.parse(text);
      } catch {
        return value;
      }
    }
    return value;
  }

  private createBlobFromBase64(value: string): Blob | null {
    const normalized = String(value ?? '').replace(/\s+/g, '');
    if (!normalized || normalized.length < 16 || normalized.length % 4 !== 0) {
      return null;
    }
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(normalized)) {
      return null;
    }
    try {
      const binary = atob(normalized);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) {
        bytes[index] = binary.charCodeAt(index);
      }
      return new Blob([bytes], { type: 'application/octet-stream' });
    } catch {
      return null;
    }
  }

  private createDownloadResource(
    blob: Blob,
    fileName: string,
    revokeOnDispose: boolean,
  ): { url: string; fileName: string; revokeOnDispose: boolean } {
    // Some mobile browsers open a blob instead of saving it, on this page's origin: a
    // response typed as HTML, SVG, XML or script is saved as plain bytes instead.
    const safeBlob = /html|xml|svg|javascript|ecmascript/i.test(blob.type)
      ? new Blob([blob], { type: 'application/octet-stream' })
      : blob;
    return {
      url: URL.createObjectURL(safeBlob),
      fileName: fileName || 'file',
      revokeOnDispose,
    };
  }

  private triggerLinkDownload(url: string, fileName: string): void {
    if (typeof document === 'undefined') {
      return;
    }
    // The link comes from a server response: a `javascript:` or inline HTML one is dropped.
    const safeUrl = this.markupSecurityService.sanitizeFileUrl(url);
    if (!safeUrl) {
      return;
    }
    const anchor = document.createElement('a');
    anchor.href = safeUrl;
    anchor.download = fileName || 'file';
    anchor.target = '_blank';
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  }

  private executePostActionToast(
    action: IElementActionConfig,
    runtimeContext?: Record<string, unknown>,
  ): void {
    if (!action?.showToastAfter) {
      return;
    }
    this.executeToast(action, runtimeContext);
  }

  private navigateWithWindow(target: string): void {
    if (typeof window === 'undefined') {
      return;
    }
    if (typeof window.location?.assign === 'function') {
      window.location.assign(target);
    }
  }

  private executeToast(
    action: IElementActionConfig,
    runtimeContext?: Record<string, unknown>,
  ): void {
    const title = this.resolveTemplate(
      String(action.toastTitle ?? action.label ?? ''),
      runtimeContext,
    );
    const message = this.resolveTemplate(String(action.toastMessage ?? ''), runtimeContext);
    const icon = this.resolveTemplate(String(action.toastIcon ?? ''), runtimeContext);
    const timeoutValue = Number(action.toastAutoHideMs);
    this.runtimeToastService.show({
      title,
      message,
      variant: this.normalizeToastVariant(action.toastVariant),
      position: this.normalizeToastPosition(action.toastPosition),
      autoHide: action.toastAutoHide !== false,
      autoHideMs:
        Number.isFinite(timeoutValue) && timeoutValue >= 0 ? Math.floor(timeoutValue) : 7000,
      showIcon: action.toastShowIcon !== false,
      icon,
    });
  }

  private resolveTemplate(value: string, runtimeContext?: Record<string, unknown>): string {
    const template = String(value ?? '').trim();
    if (!template) {
      return '';
    }
    const context = this.dataService.buildRuntimeContext(runtimeContext);
    const resolveToken = (token: string): string => {
      const path = token.trim();
      if (!path) {
        return '';
      }
      const resolved = get(context, path);
      if (resolved === null || resolved === undefined) {
        return '';
      }
      if (Array.isArray(resolved)) {
        return resolved.length ? String(resolved[0] ?? '') : '';
      }
      return String(resolved);
    };
    const withMustache = template.replace(/\{\{([^}]+)\}\}/g, (_: string, token: string) =>
      resolveToken(token),
    );
    return withMustache.replace(/\{([^}]+)\}/g, (_: string, token: string) => resolveToken(token));
  }

  private normalizeToastVariant(variant: unknown): 'error' | 'warning' | 'info' | 'success' {
    const normalized = String(variant ?? '')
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
    position: unknown,
  ): 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right' {
    const normalized = String(position ?? '')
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

  private normalizeDialogOperation(value: unknown): 'open' | 'close' | 'toggle' {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    if (normalized === 'open' || normalized === 'close' || normalized === 'toggle') {
      return normalized;
    }
    return 'open';
  }

  private resolveDialogOpenPath(dialogName: string): string {
    const normalizedValue = String(dialogName ?? '').trim();
    if (!normalizedValue) {
      return '';
    }
    if (normalizedValue.startsWith('__dialog.') && normalizedValue.endsWith('.open')) {
      return normalizedValue;
    }

    const normalizedName = normalizedValue
      .replace(/^__dialog\./, '')
      .replace(/\.open$/, '')
      .trim();
    if (!normalizedName) {
      return '';
    }

    const dialogElement = this.resolveDialogElementByName(normalizedName);
    const configuredPath = String(
      (dialogElement as Record<string, unknown> | undefined)?.['openDataPath'] ?? '',
    ).trim();
    if (configuredPath) {
      return configuredPath;
    }
    return `__dialog.${normalizedName}.open`;
  }

  private resolveDialogElementByName(dialogName: string): Record<string, unknown> | null {
    const lookup = String(dialogName ?? '').trim();
    if (!lookup) {
      return null;
    }
    const elements =
      this.structureService.getPreviewStructure()?.elements ??
      this.structureService.getStructure()?.elements ??
      {};
    return (Object.values(elements).find(
      (element) =>
        String((element as Record<string, unknown>)?.['type'] ?? '').trim() === 'dialog' &&
        String((element as Record<string, unknown>)?.['name'] ?? '').trim() === lookup,
    ) ?? null) as Record<string, unknown> | null;
  }

  private async ensureActionConfirmed(
    action: IElementActionConfig,
    runtimeContext?: Record<string, unknown>,
  ): Promise<boolean> {
    const confirmEnabled = this.coerceBoolean(action?.confirmEnabled);
    const confirmOnDirty = this.coerceBoolean(action?.confirmOnDirty);
    if (!confirmEnabled && !confirmOnDirty) {
      return true;
    }
    if (confirmOnDirty && !this.dataService.isDirty()) {
      return true;
    }
    const title = this.resolveTemplate(String(action?.confirmTitle ?? ''), runtimeContext);
    const message = this.resolveTemplate(String(action?.confirmMessage ?? ''), runtimeContext);
    const confirmLabel = this.resolveTemplate(
      String(action?.confirmConfirmLabel ?? ''),
      runtimeContext,
    );
    const cancelLabel = this.resolveTemplate(
      String(action?.confirmCancelLabel ?? ''),
      runtimeContext,
    );
    return this.confirmDialogService.open({
      title:
        title ||
        (confirmOnDirty
          ? this.uiTranslationService.translate('confirm.dirtyTitle', 'Unsaved changes')
          : this.uiTranslationService.translate('confirm.title', 'Confirmation')),
      message:
        message ||
        (confirmOnDirty
          ? this.uiTranslationService.translate(
              'confirm.dirtyMessage',
              'The form has unsaved changes. Continue?',
            )
          : this.uiTranslationService.translate(
              'confirm.actionMessage',
              'Are you sure you want to perform this action?',
            )),
      confirmLabel:
        confirmLabel || this.uiTranslationService.translate('confirm.confirm', 'Continue'),
      cancelLabel: cancelLabel || this.uiTranslationService.translate('confirm.cancel', 'Cancel'),
    });
  }

  private normalizeAction(action: IElementActionConfig): IElementActionConfig {
    return {
      ...action,
      id: String(action?.id ?? '').trim(),
      trigger: (String(action?.trigger ?? 'click').trim() as ElementActionTrigger) || 'click',
      debounceMs: this.normalizeDebounceMs(action?.debounceMs),
      label: String(action?.label ?? ''),
      actionCode: String(action?.actionCode ?? '').trim(),
      icon: String(action?.icon ?? '').trim(),
      type: String(action?.type ?? '').trim() as IElementActionConfig['type'],
      validateForm: this.coerceBoolean(action?.validateForm),
      confirmEnabled: this.coerceBoolean(action?.confirmEnabled),
      confirmOnDirty: this.coerceBoolean(action?.confirmOnDirty),
      confirmTitle: String(action?.confirmTitle ?? ''),
      confirmMessage: String(action?.confirmMessage ?? ''),
      confirmConfirmLabel: String(action?.confirmConfirmLabel ?? ''),
      confirmCancelLabel: String(action?.confirmCancelLabel ?? ''),
      condition: String(action?.condition ?? ''),
      navigateTo: String(action?.navigateTo ?? ''),
      openInNewTab: this.coerceBoolean(action?.openInNewTab),
      beforeNavigateDataSourceName: String(action?.beforeNavigateDataSourceName ?? ''),
      passResponseAsNavigationState: this.coerceBoolean(action?.passResponseAsNavigationState),
      navigationStateKey: String(action?.navigationStateKey ?? ''),
      dataSourceName: String(action?.dataSourceName ?? ''),
      reloadCurrentElementAfterSuccess: this.coerceBoolean(
        action?.reloadCurrentElementAfterSuccess,
      ),
      reloadOnReturnElementNames: Array.isArray(action?.reloadOnReturnElementNames)
        ? action.reloadOnReturnElementNames
        : String(action?.reloadOnReturnElementNames ?? ''),
      responseMode: this.normalizeResponseMode(action?.responseMode),
      responseDataPath: String(action?.responseDataPath ?? ''),
      responseTargetElement: String(action?.responseTargetElement ?? ''),
      responseTargetPath: String(action?.responseTargetPath ?? ''),
      responseFileName: String(action?.responseFileName ?? ''),
      setValueTargetPath: String(action?.setValueTargetPath ?? ''),
      setValueMode: this.normalizeSetValueMode(action?.setValueMode),
      setValueValue: String(action?.setValueValue ?? ''),
      setOptionsTargetElement: String(action?.setOptionsTargetElement ?? ''),
      setOptionsMode: this.normalizeSetValueMode(action?.setOptionsMode),
      setOptionsValue: String(action?.setOptionsValue ?? ''),
      dialogName: String(action?.dialogName ?? ''),
      dialogOperation: this.normalizeDialogOperation(action?.dialogOperation),
      reloadDataSourceNames: String(action?.reloadDataSourceNames ?? ''),
      reloadElementNames: Array.isArray(action?.reloadElementNames)
        ? action.reloadElementNames
        : String(action?.reloadElementNames ?? ''),
      params: Array.isArray(action?.params) ? [...action.params] : [],
      showToastAfter: this.coerceBoolean(action?.showToastAfter),
      toastTitle: String(action?.toastTitle ?? ''),
      toastMessage: String(action?.toastMessage ?? ''),
      toastVariant: this.normalizeToastVariant(action?.toastVariant),
      toastPosition: this.normalizeToastPosition(action?.toastPosition),
      toastAutoHide:
        action?.toastAutoHide === undefined ? true : this.coerceBoolean(action?.toastAutoHide),
      toastAutoHideMs: Number(action?.toastAutoHideMs ?? 7000),
      toastShowIcon:
        action?.toastShowIcon === undefined ? true : this.coerceBoolean(action?.toastShowIcon),
      toastIcon: String(action?.toastIcon ?? ''),
    };
  }

  private coerceBoolean(value: unknown): boolean {
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (!normalized) {
        return false;
      }
      return (
        normalized !== 'false' && normalized !== '0' && normalized !== 'off' && normalized !== 'no'
      );
    }
    return Boolean(value);
  }

  private shouldRequestBinaryDownload(action: IElementActionConfig): boolean {
    return this.normalizeResponseMode(action?.responseMode) === 'download';
  }
}
