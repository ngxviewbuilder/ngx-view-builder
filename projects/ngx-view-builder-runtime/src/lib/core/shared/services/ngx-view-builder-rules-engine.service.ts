import { Injectable, inject } from '@angular/core';
import { EventEmitter } from '../events/event-emitter';
import { DataService } from './data.service';
import { ExpressionService } from './expression.service';
import { NgxViewBuilderActionExecutorService } from './ngx-view-builder-action-executor.service';
import { StructureService } from './structure.service';
import {
  INgxViewBuilderRuleDefinition,
  NgxViewBuilderRuleRunMode,
} from '../interfaces/ngx-view-builder-platform.interface';
import type {
  INgxViewBuilderRuleEvaluatedEvent,
  INgxViewBuilderRuleEvaluatingEvent,
} from './ngx-view-builder-api.types';
import { cloneValue } from '../utils/value-utils';

@Injectable({
  providedIn: 'root',
})
export class NgxViewBuilderRulesEngineService {
  private dataService = inject(DataService);
  private expressionService = inject(ExpressionService);
  private actionExecutor = inject(NgxViewBuilderActionExecutorService);
  private structureService = inject(StructureService);

  private registeredRules = new Map<string, INgxViewBuilderRuleDefinition>();
  private isEvaluating = false;

  onRuleEvaluating = new EventEmitter<INgxViewBuilderRuleEvaluatingEvent>();

  onRuleEvaluated = new EventEmitter<INgxViewBuilderRuleEvaluatedEvent>();

  constructor() {
    this.dataService.onDataMutated.add((event) => {
      void this.evaluate('change', {
        dataPath: event.dataPath,
        newValue: event.newValue,
        oldValue: event.oldValue,
        sender: event.sender,
        trigger: event.trigger,
      });
    });
  }

  registerRules(rules: INgxViewBuilderRuleDefinition[] | null | undefined): void {
    if (!Array.isArray(rules)) {
      return;
    }
    rules.forEach((rule) => {
      const id = String(rule?.id ?? '').trim();
      if (!id) {
        return;
      }
      this.registeredRules.set(id, cloneValue(rule));
    });
  }

  async evaluate(
    runMode: NgxViewBuilderRuleRunMode = 'manual',
    runtimeContext?: Record<string, unknown>,
  ): Promise<void> {
    if (this.isEvaluating) {
      return;
    }
    this.isEvaluating = true;
    try {
      const activeRules = this.getActiveRules().filter((rule) => {
        if (rule.enabled === false) {
          return false;
        }
        const configuredMode = rule.runMode ?? 'always';
        if (configuredMode === 'always') {
          return true;
        }
        if (configuredMode !== runMode) {
          return false;
        }
        if (runMode === 'change' && Array.isArray(rule.watchPaths) && rule.watchPaths.length > 0) {
          const changedPath = String(runtimeContext?.['dataPath'] ?? '').trim();
          return rule.watchPaths.some((path) => String(path ?? '').trim() === changedPath);
        }
        return true;
      });
      for (const rule of activeRules) {
        const startedAt = Date.now();

        const actionCount = Array.isArray(rule.actions) ? rule.actions.length : 0;

        const otherwiseActionCount = Array.isArray(rule.otherwiseActions)
          ? rule.otherwiseActions.length
          : 0;

        const baseEvent = {
          runMode,
          ruleId: String(rule.id ?? '').trim(),
          ruleTitle: String(rule.title ?? '').trim() || undefined,
          rule: cloneValue(rule),
          startedAt,
          actionCount,
          otherwiseActionCount,
          runtimeContext: runtimeContext ? { ...runtimeContext } : null,
        };

        this.onRuleEvaluating.fire(baseEvent);

        const context = {
          ...(runtimeContext ?? {}),
          rule,
          ruleRunMode: runMode,
        };
        let canRun = true;
        let conditionEvaluationFailed = false;
        const condition = String(rule.condition ?? '').trim();
        if (condition) {
          try {
            canRun = !!this.expressionService.runPropertyConditionSync(
              this.dataService.buildRuntimeContext(context),
              condition,
            );
          } catch {
            canRun = false;
            conditionEvaluationFailed = true;
          }
        }
        if (canRun) {
          await this.actionExecutor.executeActions(rule.actions, context);

          const finishedAt = Date.now();

          this.onRuleEvaluated.fire({
            ...baseEvent,
            finishedAt,
            durationMs: finishedAt - startedAt,
            executedBranch: 'actions',
            reason: 'completed',
          });
        } else if (Array.isArray(rule.otherwiseActions) && rule.otherwiseActions.length > 0) {
          await this.actionExecutor.executeActions(rule.otherwiseActions, context);

          const finishedAt = Date.now();

          this.onRuleEvaluated.fire({
            ...baseEvent,
            finishedAt,
            durationMs: finishedAt - startedAt,
            executedBranch: 'otherwise',
            reason: 'conditionFalse',
          });
        } else if (conditionEvaluationFailed) {
          const finishedAt = Date.now();

          this.onRuleEvaluated.fire({
            ...baseEvent,
            finishedAt,
            durationMs: finishedAt - startedAt,
            executedBranch: 'skipped',
            reason: 'conditionError',
          });
        } else if (condition) {
          const finishedAt = Date.now();

          this.onRuleEvaluated.fire({
            ...baseEvent,
            finishedAt,
            durationMs: finishedAt - startedAt,
            executedBranch: 'skipped',
            reason: 'conditionFalse',
          });
        }
      }
    } finally {
      this.isEvaluating = false;
    }
  }

  private getActiveRules(): INgxViewBuilderRuleDefinition[] {
    const result = new Map<string, INgxViewBuilderRuleDefinition>();
    this.registeredRules.forEach((rule, key) => {
      result.set(key, cloneValue(rule));
    });
    const structure =
      (this.structureService.getStructure() as any) ??
      (this.structureService.getPreviewStructure() as any) ??
      null;
    const configuredRules = Array.isArray(structure?.settings?.rules)
      ? structure.settings.rules
      : [];
    configuredRules.forEach((rule: INgxViewBuilderRuleDefinition) => {
      const id = String(rule?.id ?? '').trim();
      if (!id) {
        return;
      }
      result.set(id, cloneValue(rule));
    });
    return Array.from(result.values());
  }

}
