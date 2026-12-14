import { Type } from '@angular/core';
import type { ElementGroup } from './element-group.interface';
import type { IElementRef } from './element-ref.interface';
import type { PropertyModel } from '../models/property.model';
import type { IStructure } from './structure.interface';

export interface INgxViewBuilderBuilderAdapter {
  initializeDefaults(): void;
  syncStructure(structure: IStructure): void;
  getStructureModel(): unknown | null;
  getFlatModelMap(): Record<string, unknown>;
  getElementGroupByCode(code: string): ElementGroup | null;
  registerElementGroup(group: ElementGroup): void;
  registerElement(element: IElementRef): void;
  getElementComponent(type: string): Type<any> | null;
  registerComponent(type: string, component: Type<any>): void;
  registerModel(type: string, model: Type<any>): void;
  registerElementProperties(
    type: string,
    properties: Record<string, PropertyModel | Partial<PropertyModel>>,
    merge?: boolean,
  ): void;
  registerElementPropertiesMap(
    map: Record<string, Record<string, PropertyModel | Partial<PropertyModel>>>,
    merge?: boolean,
  ): void;
  registerGlobalProperties(
    properties: Record<string, PropertyModel | Partial<PropertyModel>>,
    merge?: boolean,
  ): void;
  getElementIcon(type: string, fallback?: string): string;
  getElementIconSvg(type: string, fallback?: string): string;
  /** Every element type currently offered in the sidebar, built in and custom alike. */
  getRegisteredElements(): IElementRef[];
  /** Resolved property catalog for one type, global properties included. */
  getElementProperties(type: string): Record<string, PropertyModel>;
  /** The settings a table column has on top of its element's own properties. */
  getTableColumnProperties?(): Record<string, PropertyModel>;
  /** Steps the builder's edit history. Returns false when there is nothing to step to. */
  undo(): boolean;
  redo(): boolean;
  /**
   * Pushes the current state onto the undo stack unless it is already the top entry.
   * Bracketing a programmatic edit with two of these turns the whole edit into a single
   * undo step, however many properties it touched. With `replaceLast` the current state
   * takes the place of the top entry instead, folding this edit into the previous one.
   */
  captureHistoryCheckpoint(options?: { replaceLast?: boolean }): void;
  /**
   * Identifies the top of the undo stack. Two equal markers mean nobody edited in
   * between, which is when consecutive AI batches may fold into one undo step.
   */
  historyMarker?(): string | null;
}
