import { Injectable, Injector, inject } from '@angular/core';
import { DataService } from './data.service';
import { ExpressionService } from './expression.service';
import { RuntimeVariablesService } from './runtime-variables.service';
import { StructureService } from './structure.service';
import {
  INgxViewBuilderProcessDefinition,
  INgxViewBuilderProcessStateDefinition,
  INgxViewBuilderProcessTransitionDefinition,
} from '../interfaces/ngx-view-builder-platform.interface';
import { NgxViewBuilderActionExecutorService } from './ngx-view-builder-action-executor.service';
import { cloneValue } from '../utils/value-utils';

@Injectable({
  providedIn: 'root',
})
export class NgxViewBuilderProcessService {
  private dataService = inject(DataService);
  private expressionService = inject(ExpressionService);
  private runtimeVariablesService = inject(RuntimeVariablesService);
  private structureService = inject(StructureService);
  private injector = inject(Injector);

  private registeredProcess: INgxViewBuilderProcessDefinition | null = null;

  registerProcess(process: INgxViewBuilderProcessDefinition | null | undefined): void {
    this.registeredProcess = process ? cloneValue(process) : null;
    this.ensureInitialized();
  }

  getCurrentStateId(): string | null {
    const process = this.getActiveProcess();
    if (!process) {
      return null;
    }
    const dataPath = this.getProcessDataPath(process);
    const currentState = String(this.dataService.getValue(dataPath) ?? '').trim();
    if (currentState) {
      this.publishProcessContext(process, currentState);
      return currentState;
    }
    const initialState =
      String(process.initialState ?? '').trim() || String(process.states?.[0]?.id ?? '').trim();
    if (!initialState) {
      return null;
    }
    void this.setCurrentState(initialState);
    return initialState;
  }

  getCurrentState(): INgxViewBuilderProcessStateDefinition | null {
    const process = this.getActiveProcess();
    const currentStateId = this.getCurrentStateId();
    if (!process || !currentStateId) {
      return null;
    }
    return (
      process.states?.find((state) => String(state?.id ?? '').trim() === currentStateId) ?? null
    );
  }

  getAvailableTransitions(): INgxViewBuilderProcessTransitionDefinition[] {
    const process = this.getActiveProcess();
    const currentStateId = this.getCurrentStateId();
    if (!process || !currentStateId) {
      return [];
    }
    return this.getAvailableTransitionsForState(process, currentStateId);
  }

  ensureInitialized(): void {
    const process = this.getActiveProcess();
    if (!process) {
      this.runtimeVariablesService.setExternalVariables(
        {
          process: null,
        },
        true,
      );
      return;
    }
    const currentStateId = this.getCurrentStateId();
    if (!currentStateId) {
      return;
    }
    this.publishProcessContext(process, currentStateId);
  }

  async setCurrentState(
    stateId: string,
    runtimeContext?: Record<string, unknown>,
  ): Promise<boolean> {
    const process = this.getActiveProcess();
    const normalizedStateId = String(stateId ?? '').trim();
    if (!process || !normalizedStateId) {
      return false;
    }
    const state = this.resolveState(process, normalizedStateId);
    if (!state) {
      return false;
    }
    await this.dataService.setValue(this.getProcessDataPath(process), normalizedStateId, {
      trigger: 'programmatic',
    });
    this.publishProcessContext(process, normalizedStateId);
    const readonly = state.readonly === true;
    if (readonly) {
      this.runtimeVariablesService.setExternalVariables(
        {
          processReadonly: true,
        },
        true,
      );
    } else {
      this.runtimeVariablesService.setExternalVariables(
        {
          processReadonly: false,
        },
        true,
      );
    }
    if (runtimeContext) {
      this.runtimeVariablesService.setExternalVariables(
        {
          processContext: cloneValue(runtimeContext),
        },
        true,
      );
    }
    return true;
  }

  async transition(
    transitionId: string,
    runtimeContext?: Record<string, unknown>,
  ): Promise<boolean> {
    const process = this.getActiveProcess();
    const normalizedTransitionId = String(transitionId ?? '').trim();
    const currentStateId = this.getCurrentStateId();
    if (!process || !normalizedTransitionId || !currentStateId) {
      return false;
    }
    const transition = (process.transitions ?? []).find(
      (candidate) => String(candidate?.id ?? '').trim() === normalizedTransitionId,
    );
    if (!transition || !this.isTransitionAllowedFromState(transition, currentStateId)) {
      return false;
    }
    const context = this.buildRuntimeContext(process, currentStateId, {
      ...(runtimeContext ?? {}),
      transition,
    });
    const condition = String(transition.condition ?? '').trim();
    if (condition) {
      try {
        const allowed = !!this.expressionService.runPropertyConditionSync(context, condition);
        if (!allowed) {
          return false;
        }
      } catch {
        return false;
      }
    }
    const stateChanged = await this.setCurrentState(transition.to, {
      ...(runtimeContext ?? {}),
      transition,
    });
    if (!stateChanged) {
      return false;
    }
    const actions = Array.isArray(transition.actions) ? transition.actions : [];
    if (actions.length > 0) {
      await this.getActionExecutor().executeActions(actions, {
        ...(runtimeContext ?? {}),
        process,
        processState: transition.to,
        processTransition: transition,
      });
    }
    return true;
  }

  private getActiveProcess(): INgxViewBuilderProcessDefinition | null {
    const structure =
      (this.structureService.getStructure() as any) ??
      (this.structureService.getPreviewStructure() as any) ??
      null;
    const structureProcess = structure?.settings?.process;
    return cloneValue(structureProcess ?? this.registeredProcess ?? null);
  }

  private getProcessDataPath(process: INgxViewBuilderProcessDefinition): string {
    return String(process.dataPath ?? '__process.currentState').trim() || '__process.currentState';
  }

  private resolveState(
    process: INgxViewBuilderProcessDefinition,
    stateId: string,
  ): INgxViewBuilderProcessStateDefinition | null {
    return process.states?.find((state) => String(state?.id ?? '').trim() === stateId) ?? null;
  }

  private isTransitionAllowedFromState(
    transition: INgxViewBuilderProcessTransitionDefinition,
    currentStateId: string,
  ): boolean {
    const fromStates = Array.isArray(transition.from)
      ? transition.from.map((value) => String(value ?? '').trim()).filter(Boolean)
      : [];
    if (fromStates.length === 0) {
      return true;
    }
    return fromStates.includes(currentStateId);
  }

  private publishProcessContext(
    process: INgxViewBuilderProcessDefinition,
    currentStateId: string,
  ): void {
    const state = this.resolveState(process, currentStateId);
    this.runtimeVariablesService.setExternalVariables(
      {
        process: {
          id: process.id,
          title: process.title ?? '',
          currentState: currentStateId,
          state,
          availableTransitions: this.getAvailableTransitionsForState(process, currentStateId).map(
            (transition) => ({
              id: transition.id,
              label: transition.label ?? transition.id,
              to: transition.to,
            }),
          ),
        },
      },
      true,
    );
  }

  private getAvailableTransitionsForState(
    process: INgxViewBuilderProcessDefinition,
    currentStateId: string,
  ): INgxViewBuilderProcessTransitionDefinition[] {
    return (process.transitions ?? []).filter((transition) =>
      this.isTransitionAllowedFromState(transition, currentStateId),
    );
  }

  private buildRuntimeContext(
    process: INgxViewBuilderProcessDefinition,
    currentStateId: string,
    runtimeContext?: Record<string, unknown>,
  ): Record<string, unknown> {
    const payload = {
      process: {
        id: process.id,
        title: process.title ?? '',
        currentState: currentStateId,
        state: this.resolveState(process, currentStateId),
      },
      ...(runtimeContext ?? {}),
    };
    return this.dataService.buildRuntimeContext(payload);
  }

  private getActionExecutor(): NgxViewBuilderActionExecutorService {
    return this.injector.get(NgxViewBuilderActionExecutorService);
  }

}
