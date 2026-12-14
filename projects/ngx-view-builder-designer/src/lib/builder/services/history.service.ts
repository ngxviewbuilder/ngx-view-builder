import { Injectable, inject, signal } from '@angular/core';
import { IBuilderPropertyMutationPayload, IStructure } from '@ngxviewbuilder/runtime';
import { RendererService } from '@ngxviewbuilder/runtime';
import { EventService } from '@ngxviewbuilder/runtime';
import { CreatorRendererService } from './creator-renderer.service';
import { CreatorStructureService } from '@ngxviewbuilder/runtime';
import { DragAndDropService } from '@ngxviewbuilder/runtime';
import { ElementFocusService } from '@ngxviewbuilder/runtime';
import { IHistorySnapshot } from './history.types';

@Injectable({
  providedIn: 'root',
})
export class HistoryService {
  private readonly maxSnapshots = 80;

  private readonly propertyChangeDebounceMs = 180;

  private creatorStructureService = inject(CreatorStructureService);

  private creatorRendererService = inject(CreatorRendererService);

  private rendererService = inject(RendererService);

  private eventService = inject(EventService);

  private dragAndDropService = inject(DragAndDropService);

  private elementFocusService = inject(ElementFocusService);

  private undoStack: IHistorySnapshot[] = [];

  private redoStack: IHistorySnapshot[] = [];

  private captureTimer: ReturnType<typeof setTimeout> | null = null;

  private trackingStarted = false;

  private trackingRefCount = 0;

  private restoringSnapshot = false;

  private focusedElementName: string | null = null;

  canUndo = signal<boolean>(false);

  canRedo = signal<boolean>(false);

  private readonly onDropHandler = (): void => {
    this.captureCheckpoint(0);
  };

  private readonly onAfterPropertyChangedHandler = (event?: {
    payload?: IBuilderPropertyMutationPayload | null;
  }): void => {
    // A rule hiding a panel or an expression setting a property is the view evaluating
    // itself, not an edit. Recording it as a step cleared the redo stack right after an
    // undo in every view with a visibleIf.
    if (event?.payload?.origin === 'logic') {
      return;
    }
    this.captureCheckpoint(this.propertyChangeDebounceMs);
  };

  private readonly onElementFocusHandler = (event: { payload?: unknown }): void => {
    const payload = event?.payload as Record<string, unknown> | null;
    const elementName = String(payload?.['name'] ?? '').trim();
    this.focusedElementName = elementName || null;
  };

  private readonly onKeyDownHandler = (event: KeyboardEvent): void => {
    const key = String(event.key ?? '').toLowerCase();
    const ctrlOrCmd = event.ctrlKey || event.metaKey;
    if (ctrlOrCmd && key === 's') {
      event.preventDefault();
      this.eventService.onBuilderSaveRequested.fire({ payload: 'hotkey' });
      return;
    }
    if (this.isEditableTarget(event.target)) {
      return;
    }
    // Ctrl/Cmd+Z undoes, Ctrl/Cmd+Y or Shift+Ctrl/Cmd+Z redoes. Text fields keep their own
    // undo, which the check above leaves to them.
    if (ctrlOrCmd && !event.altKey && (key === 'z' || key === 'y')) {
      const isRedo = key === 'y' || event.shiftKey;
      if (isRedo ? this.redo() : this.undo()) {
        event.preventDefault();
      }
      return;
    }
    if (ctrlOrCmd && key === 'd' && !event.shiftKey && !event.altKey) {
      if (this.duplicateFocusedElementFromKeyboard()) {
        event.preventDefault();
      }
      return;
    }
    if (!ctrlOrCmd && key === 'delete') {
      const isDeleted = this.deleteFocusedElementFromKeyboard();
      if (isDeleted) {
        event.preventDefault();
      }
      return;
    }
  };

  beginTracking(): void {
    this.trackingRefCount += 1;
    if (this.trackingStarted) {
      return;
    }
    this.trackingStarted = true;
    this.eventService.onDrop.add(this.onDropHandler);
    this.eventService.afterPropertyChanged.add(this.onAfterPropertyChangedHandler);
    this.eventService.onElementFocus.add(this.onElementFocusHandler);
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.onKeyDownHandler);
    }
  }

  stopTracking(): void {
    this.trackingRefCount = Math.max(0, this.trackingRefCount - 1);
    if (!this.trackingStarted || this.trackingRefCount > 0) {
      return;
    }
    this.trackingStarted = false;
    this.eventService.onDrop.remove(this.onDropHandler);
    this.eventService.afterPropertyChanged.remove(this.onAfterPropertyChangedHandler);
    this.eventService.onElementFocus.remove(this.onElementFocusHandler);
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.onKeyDownHandler);
    }
    this.clearCaptureTimer();
  }

  /**
   * With `replaceLast` the current state takes the place of the top entry, folding this
   * change into the previous step (an AI build sent in several batches undoes whole).
   */
  syncWithCurrentState(reset = false, replaceLast = false): void {
    const snapshot = this.createSnapshot();
    if (!snapshot) {
      return;
    }
    if (reset || this.undoStack.length === 0) {
      this.undoStack = [snapshot];
      this.redoStack = [];
      this.updateAvailabilitySignals();
      return;
    }
    const lastSnapshot = this.undoStack[this.undoStack.length - 1];
    if (lastSnapshot?.hash === snapshot.hash) {
      return;
    }
    if (replaceLast && this.undoStack.length > 1) {
      this.undoStack.pop();
    }
    this.undoStack.push(snapshot);
    this.trimUndoStack();
    this.redoStack = [];
    this.updateAvailabilitySignals();
  }

  /** Identifies the top of the undo stack; it changes whenever a step is pushed or taken. */
  marker(): string | null {
    const top = this.undoStack[this.undoStack.length - 1];
    return top ? `${this.undoStack.length}:${top.timestamp}:${top.hash.length}` : null;
  }

  undo(): boolean {
    if (this.undoStack.length <= 1) {
      return false;
    }
    this.clearCaptureTimer();
    const currentSnapshot = this.undoStack.pop();
    if (!currentSnapshot) {
      return false;
    }
    const targetSnapshot = this.undoStack[this.undoStack.length - 1];
    if (!targetSnapshot) {
      this.undoStack.push(currentSnapshot);
      return false;
    }
    this.redoStack.push(currentSnapshot);
    this.restoreSnapshot(targetSnapshot);
    this.updateAvailabilitySignals();
    return true;
  }

  redo(): boolean {
    if (this.redoStack.length === 0) {
      return false;
    }
    this.clearCaptureTimer();
    const snapshot = this.redoStack.pop();
    if (!snapshot) {
      return false;
    }
    this.undoStack.push(snapshot);
    this.trimUndoStack();
    this.restoreSnapshot(snapshot);
    this.updateAvailabilitySignals();
    return true;
  }

  private captureCheckpoint(debounceMs: number): void {
    if (this.restoringSnapshot) {
      return;
    }
    this.clearCaptureTimer();
    this.captureTimer = setTimeout(
      () => {
        this.captureTimer = null;
        if (this.restoringSnapshot) {
          return;
        }
        const snapshot = this.createSnapshot();
        if (!snapshot) {
          return;
        }
        const lastSnapshot = this.undoStack[this.undoStack.length - 1];
        if (lastSnapshot?.hash === snapshot.hash) {
          return;
        }
        this.undoStack.push(snapshot);
        this.trimUndoStack();
        this.redoStack = [];
        this.updateAvailabilitySignals();
      },
      Math.max(0, debounceMs),
    );
  }

  private createSnapshot(): IHistorySnapshot | null {
    const structure = this.creatorStructureService.getStructure();
    if (!structure) {
      return null;
    }
    const structureJson = this.rendererService.toJson(structure);
    return {
      structureJson,
      hash: structureJson,
      timestamp: Date.now(),
    };
  }

  private restoreSnapshot(snapshot: IHistorySnapshot): void {
    if (!snapshot?.structureJson) {
      return;
    }
    this.restoringSnapshot = true;
    try {
      const parsed = JSON.parse(snapshot.structureJson) as IStructure;
      // Only the builder's own models are rebuilt. The Preview tab rebuilds its runtime
      // from the structure change the event below announces. Building it here as well, on
      // any tab, ran a runtime session behind the canvas: its defaults went into the shared
      // data, the canvas fields copied them into the builder's models as values, and they
      // ended up in the next snapshot and in the exported view.
      this.creatorRendererService.toModel(parsed);
      const focusedElement = this.resolveFocusedElement();
      if (focusedElement) {
        this.eventService.onElementFocus.fire({ payload: focusedElement });
      }
      this.eventService.afterPropertyChanged.fire({
        payload: {
          key: '__history',
          value: snapshot.timestamp,
          elementName: null,
        },
      });
    } catch (error) {
      console.warn('[HistoryService] Failed to restore snapshot.', error);
    } finally {
      queueMicrotask(() => {
        this.restoringSnapshot = false;
      });
    }
  }

  private updateAvailabilitySignals(): void {
    this.canUndo.set(this.undoStack.length > 1);
    this.canRedo.set(this.redoStack.length > 0);
  }

  private trimUndoStack(): void {
    if (this.undoStack.length <= this.maxSnapshots) {
      return;
    }
    this.undoStack.splice(0, this.undoStack.length - this.maxSnapshots);
  }

  private clearCaptureTimer(): void {
    if (!this.captureTimer) {
      return;
    }
    clearTimeout(this.captureTimer);
    this.captureTimer = null;
  }

  private isEditableTarget(target: EventTarget | null): boolean {
    if (!target || typeof Element === 'undefined' || !(target instanceof Element)) {
      return false;
    }
    if (target.closest('.cm-editor')) {
      return true;
    }
    return Boolean(
      target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'),
    );
  }

  private duplicateFocusedElementFromKeyboard(): boolean {
    const focusedElement = this.resolveFocusedElement();
    const elementName = String(focusedElement?.['name'] ?? '').trim();
    const elementType = String(focusedElement?.['type'] ?? '').trim().toLowerCase();
    if (!elementName || elementType === 'page') {
      return false;
    }
    const copy = this.dragAndDropService.duplicateElement(elementName);
    if (!copy) {
      return false;
    }
    setTimeout(() => this.elementFocusService.setFocus(copy));
    return true;
  }

  private deleteFocusedElementFromKeyboard(): boolean {
    const focusedElement = this.resolveFocusedElement();
    const elementName = String(focusedElement?.['name'] ?? '').trim();
    if (!elementName) {
      return false;
    }
    const elementType = String(focusedElement?.['type'] ?? '')
      .trim()
      .toLowerCase();
    if (elementType === 'page') {
      return false;
    }
    this.creatorStructureService.removeFromElement(elementName);
    this.creatorStructureService.removeFromPage(elementName);
    this.focusedElementName = null;
    this.eventService.onElementFocus.fire({ payload: null });
    this.eventService.onDrop.fire({ payload: null });
    return true;
  }

  private resolveFocusedElement(): Record<string, unknown> | null {
    const structure = this.creatorStructureService.getStructure();
    if (!structure?.elements) {
      return null;
    }
    const focusedName = String(this.focusedElementName ?? '').trim();
    if (focusedName) {
      const foundByName = this.findElementByNameInMap(
        structure.elements as Record<string, unknown>,
        focusedName,
      );
      if (foundByName) {
        return foundByName;
      }
    }
    const fallbackPageName = String(structure.pages?.[0]?.name ?? '').trim();
    if (!fallbackPageName) {
      return null;
    }
    return this.findElementByNameInMap(
      structure.elements as Record<string, unknown>,
      fallbackPageName,
    );
  }

  private findElementByNameInMap(
    elementsMap: Record<string, unknown>,
    elementName: string,
    visited: WeakSet<object> = new WeakSet(),
  ): Record<string, unknown> | null {
    if (!elementsMap || typeof elementsMap !== 'object') {
      return null;
    }
    const normalizedName = String(elementName ?? '').trim();
    if (!normalizedName) {
      return null;
    }
    for (const key of Object.keys(elementsMap)) {
      const candidate = elementsMap[key];
      if (!candidate || typeof candidate !== 'object') {
        continue;
      }
      if (visited.has(candidate as object)) {
        continue;
      }
      visited.add(candidate as object);
      const target = candidate as Record<string, unknown>;
      if (String(target['name'] ?? '').trim() === normalizedName) {
        return target;
      }
      const template = target['template'];
      if (template && typeof template === 'object') {
        const inTemplate = this.findElementByNameInMap(
          template as Record<string, unknown>,
          normalizedName,
          visited,
        );
        if (inTemplate) {
          return inTemplate;
        }
      }
    }
    return null;
  }
}
