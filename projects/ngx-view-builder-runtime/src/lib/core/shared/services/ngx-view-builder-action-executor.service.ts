import { Injectable, Injector, inject } from '@angular/core';
import { DataService } from './data.service';
import { ElementActionService } from './element-action.service';
import { EventService } from './event.service';
import { ExpressionService } from './expression.service';
import { NgxViewBuilderProcessService } from './ngx-view-builder-process.service';
import { RuntimeVariablesService } from './runtime-variables.service';
import { StructureService } from './structure.service';
import { ElementBaseModel } from '../models/structure/element-base.model';
import { IElementActionConfig } from '../interfaces/element/element-action.interface';
import { INgxViewBuilderAutomationAction } from '../interfaces/ngx-view-builder-platform.interface';

@Injectable({
  providedIn: 'root',
})
export class NgxViewBuilderActionExecutorService {
  private dataService = inject(DataService);
  private elementActionService = inject(ElementActionService);
  private eventService = inject(EventService);
  private expressionService = inject(ExpressionService);
  private runtimeVariablesService = inject(RuntimeVariablesService);
  private structureService = inject(StructureService);
  private injector = inject(Injector);

  async executeActions(
    actions: Array<INgxViewBuilderAutomationAction | IElementActionConfig> | null | undefined,
    runtimeContext?: Record<string, unknown>,
  ): Promise<void> {
    const actionList = Array.isArray(actions) ? actions : [];
    for (const action of actionList) {
      await this.executeAction(action, runtimeContext);
    }
  }

  async executeAction(
    action: INgxViewBuilderAutomationAction | IElementActionConfig | null | undefined,
    runtimeContext?: Record<string, unknown>,
  ): Promise<boolean> {
    if (!action) {
      return true;
    }
    const normalizedType = String(action.type ?? '').trim();
    const targetElement = this.resolveElement(
      String(
        (action as INgxViewBuilderAutomationAction).targetElement ??
          runtimeContext?.['targetElement'] ??
          '',
      ),
    );
    const context = this.dataService.buildRuntimeContext({
      ...(runtimeContext ?? {}),
      targetElement: targetElement?.name ?? null,
      targetElementDataPath: targetElement?.dataPath ?? null,
    });
    const condition = String(action.condition ?? '').trim();
    if (condition) {
      try {
        const allowed = !!this.expressionService.runPropertyConditionSync(context, condition);
        if (!allowed) {
          return true;
        }
      } catch {
        return false;
      }
    }

    if (
      normalizedType === 'navigate' ||
      normalizedType === 'dataSource' ||
      normalizedType === 'toast' ||
      normalizedType === 'dialog'
    ) {
      return await this.elementActionService.runAction(
        targetElement as ElementBaseModel,
        action as IElementActionConfig,
        context,
      );
    }

    switch (normalizedType) {
      case 'setValue':
        return await this.executeSetValue(action as INgxViewBuilderAutomationAction, context);
      case 'setElementProperty':
        return this.executeSetElementProperty(action as INgxViewBuilderAutomationAction, context);
      case 'refreshRuntimeVariables':
        this.runtimeVariablesService.refresh();
        return true;
      case 'transitionProcess':
        return await this.getProcessService().transition(
          String((action as INgxViewBuilderAutomationAction).processTransitionId ?? '').trim(),
          context,
        );
      case 'setProcessState':
        return await this.getProcessService().setCurrentState(
          String((action as INgxViewBuilderAutomationAction).processState ?? '').trim(),
          context,
        );
      default:
        return false;
    }
  }

  private async executeSetValue(
    action: INgxViewBuilderAutomationAction,
    runtimeContext: Record<string, unknown>,
  ): Promise<boolean> {
    const explicitPath = String(action.dataPath ?? '').trim();
    const targetElement = this.resolveElement(String(action.targetElement ?? '').trim());
    const dataPath = explicitPath || String(targetElement?.dataPath ?? '').trim();
    if (!dataPath) {
      return false;
    }
    const nextValue = this.resolveActionValue(action, runtimeContext, targetElement);
    await this.dataService.setValue(dataPath, nextValue, {
      trigger: 'programmatic',
    });
    return true;
  }

  private executeSetElementProperty(
    action: INgxViewBuilderAutomationAction,
    runtimeContext: Record<string, unknown>,
  ): boolean {
    const propertyKey = String(action.propertyKey ?? '').trim();
    const targetElement = this.resolveElement(String(action.targetElement ?? '').trim());
    if (!propertyKey || !targetElement) {
      return false;
    }
    const oldValue = (targetElement as Record<string, unknown>)[propertyKey];
    const nextValue = this.resolveActionValue(action, runtimeContext, targetElement);
    this.structureService.onElementChanging.fire({
      schemaPath: String(
        targetElement.schemaPath ?? targetElement.dataPath ?? targetElement.name ?? '',
      ),
      key: propertyKey,
      newValue: nextValue,
      oldValue,
      sender: targetElement,
    });
    (targetElement as Record<string, unknown>)[propertyKey] = nextValue;
    this.structureService.onElementChanged.fire({
      schemaPath: String(
        targetElement.schemaPath ?? targetElement.dataPath ?? targetElement.name ?? '',
      ),
      key: propertyKey,
      newValue: nextValue,
      sender: targetElement,
    });
    this.eventService.afterPropertyChanged.fire({ payload: null });
    return true;
  }

  private resolveActionValue(
    action: INgxViewBuilderAutomationAction,
    runtimeContext: Record<string, unknown>,
    element?: ElementBaseModel | null,
  ): unknown {
    const expression = String(action.valueExpression ?? '').trim();
    if (expression) {
      try {
        return this.expressionService.runPropertyConditionSync(runtimeContext, expression);
      } catch {
        return this.expressionService.evaluateInlineExpression(expression, element);
      }
    }
    return action.value;
  }

  private resolveElement(identifier: string): ElementBaseModel | null {
    const normalized = String(identifier ?? '').trim();
    if (!normalized) {
      return null;
    }
    const flatModelMap = this.structureService.flatModelMap ?? {};
    const directMatch = flatModelMap[normalized];
    if (directMatch && typeof directMatch === 'object') {
      return directMatch as ElementBaseModel;
    }
    const matches = Object.values(flatModelMap).find((element) => {
      if (!element || typeof element !== 'object') {
        return false;
      }
      const model = element as ElementBaseModel;
      return (
        String(model.name ?? '').trim() === normalized ||
        String(model.dataPath ?? '').trim() === normalized ||
        String(model.schemaPath ?? '').trim() === normalized
      );
    });
    return (matches as ElementBaseModel) ?? null;
  }

  private getProcessService() {
    return this.injector.get(NgxViewBuilderProcessService);
  }
}
