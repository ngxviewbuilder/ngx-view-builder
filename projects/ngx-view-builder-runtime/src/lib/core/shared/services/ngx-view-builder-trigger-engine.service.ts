import { Injectable, inject } from '@angular/core';
import { EventEmitter } from '../events/event-emitter';
import { DataService } from './data.service';
import { ExpressionService } from './expression.service';
import { NgxViewBuilderActionExecutorService } from './ngx-view-builder-action-executor.service';
import { StructureService } from './structure.service';
import {
  INgxViewBuilderTriggerDefinition,
  NgxViewBuilderTriggerEvent,
} from '../interfaces/ngx-view-builder-platform.interface';
import type {
  INgxViewBuilderTriggerHandledEvent,
  INgxViewBuilderTriggerHandlingEvent,
} from './ngx-view-builder-api.types';
import { cloneValue } from '../utils/value-utils';

@Injectable({
  providedIn: 'root',
})
export class NgxViewBuilderTriggerEngineService {
  private dataService = inject(DataService);
  private expressionService = inject(ExpressionService);
  private actionExecutor = inject(NgxViewBuilderActionExecutorService);
  private structureService = inject(StructureService);

  private registeredTriggers = new Map<string, INgxViewBuilderTriggerDefinition>();

  onTriggerHandling = new EventEmitter<INgxViewBuilderTriggerHandlingEvent>();

  onTriggerHandled = new EventEmitter<INgxViewBuilderTriggerHandledEvent>();

  constructor() {
    this.dataService.onValueChanged.add((event) => {
      void this.handleEvent('valueChanged', {
        dataPath: event.dataPath,
        newValue: event.newValue,
        oldValue: event.oldValue,
        sender: event.sender,
        trigger: event.trigger,
      });
    });
  }

  registerTriggers(triggers: INgxViewBuilderTriggerDefinition[] | null | undefined): void {
    if (!Array.isArray(triggers)) {
      return;
    }
    triggers.forEach((trigger) => {
      const id = String(trigger?.id ?? '').trim();
      if (!id || !trigger?.event) {
        return;
      }
      this.registeredTriggers.set(id, cloneValue(trigger));
    });
  }

  async handleEvent(
    eventName: NgxViewBuilderTriggerEvent,
    runtimeContext?: Record<string, unknown>,
  ): Promise<void> {
    const activeTriggers = this.getActiveTriggers().filter((trigger) => {
      if (trigger.enabled === false) {
        return false;
      }
      if (trigger.event !== eventName) {
        return false;
      }
      if (
        eventName === 'valueChanged' &&
        Array.isArray(trigger.watchPaths) &&
        trigger.watchPaths.length > 0
      ) {
        const changedPath = String(runtimeContext?.['dataPath'] ?? '').trim();
        return trigger.watchPaths.some((path) => String(path ?? '').trim() === changedPath);
      }
      return true;
    });
    for (const trigger of activeTriggers) {
      const startedAt = Date.now();

      const baseEvent = {
        eventName,
        triggerId: String(trigger.id ?? '').trim(),
        triggerTitle: String(trigger.title ?? '').trim() || undefined,
        trigger: cloneValue(trigger),
        startedAt,
        actionCount: Array.isArray(trigger.actions) ? trigger.actions.length : 0,
        runtimeContext: runtimeContext ? { ...runtimeContext } : null,
      };

      this.onTriggerHandling.fire(baseEvent);

      const condition = String(trigger.condition ?? '').trim();
      const context = {
        eventName,
        trigger,
        ...(runtimeContext ?? {}),
      };
      if (condition) {
        try {
          const allowed = !!this.expressionService.runPropertyConditionSync(
            this.dataService.buildRuntimeContext(context),
            condition,
          );
          if (!allowed) {
            const finishedAt = Date.now();

            this.onTriggerHandled.fire({
              ...baseEvent,
              finishedAt,
              durationMs: finishedAt - startedAt,
              executed: false,
              reason: 'conditionFalse',
            });
            continue;
          }
        } catch {
          const finishedAt = Date.now();

          this.onTriggerHandled.fire({
            ...baseEvent,
            finishedAt,
            durationMs: finishedAt - startedAt,
            executed: false,
            reason: 'conditionError',
          });
          continue;
        }
      }
      await this.actionExecutor.executeActions(trigger.actions, {
        ...context,
      });

      const finishedAt = Date.now();

      this.onTriggerHandled.fire({
        ...baseEvent,
        finishedAt,
        durationMs: finishedAt - startedAt,
        executed: true,
        reason: 'completed',
      });
    }
  }

  private getActiveTriggers(): INgxViewBuilderTriggerDefinition[] {
    const result = new Map<string, INgxViewBuilderTriggerDefinition>();
    this.registeredTriggers.forEach((trigger, key) => {
      result.set(key, cloneValue(trigger));
    });
    const structure =
      (this.structureService.getStructure() as any) ??
      (this.structureService.getPreviewStructure() as any) ??
      null;
    const configuredTriggers = Array.isArray(structure?.settings?.triggers)
      ? structure.settings.triggers
      : [];
    configuredTriggers.forEach((trigger: INgxViewBuilderTriggerDefinition) => {
      const id = String(trigger?.id ?? '').trim();
      if (!id) {
        return;
      }
      result.set(id, cloneValue(trigger));
    });
    return Array.from(result.values());
  }

}
