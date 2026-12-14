import { Injectable, signal } from '@angular/core';
import { collectElementNames, nextNumberedName } from '../utils/element-naming';
import { ElementBaseModel } from '../models/structure/element-base.model';
import { StructureModel } from '../models/structure/structure.model';
import { StructureService } from './structure.service';

@Injectable({
  providedIn: 'root',
})
export class CreatorStructureService extends StructureService {
  builderActivePageName = signal<string | null>(null);

  override setStructure(structureModel: StructureModel): void {
    this._structure.set(structureModel);
    this.ensureBuilderActivePageName();
  }

  override getElement(name: string): ElementBaseModel {
    return this._structure().elements[name] as ElementBaseModel;
  }

  override getNextElementName(type?: string): string {
    // Named after the type with a number (text1, dynamicTable2), unique across the
    // whole view including panel templates and page names.
    const reserved = collectElementNames(this.structure?.elements as Record<string, unknown>);
    (this.structure?.pages ?? []).forEach((page) => reserved.add(String(page?.name ?? '')));
    return nextNumberedName(String(type ?? '').trim() || 'element', reserved);
  }

  override set structure(obj: StructureModel) {
    this._structure.set(obj);
    this.ensureBuilderActivePageName();
    this.onStructureChanged.fire(obj);
  }

  override get structure() {
    return this._structure();
  }

  setBuilderActivePageName(pageName: string | null): void {
    const pages = Array.isArray(this._structure()?.pages) ? this._structure().pages : [];
    const normalizedPageName = String(pageName ?? '').trim();
    if (!normalizedPageName) {
      this.builderActivePageName.set(pages[0]?.name ?? null);
      return;
    }
    const existingPage = pages.find((page) => page.name === normalizedPageName);
    this.builderActivePageName.set(existingPage?.name ?? pages[0]?.name ?? null);
  }

  ensureBuilderActivePageName(): void {
    const pages = Array.isArray(this._structure()?.pages) ? this._structure().pages : [];
    if (pages.length === 0) {
      this.builderActivePageName.set(null);
      return;
    }
    const currentActivePageName = String(this.builderActivePageName() ?? '').trim();
    if (currentActivePageName && pages.some((page) => page.name === currentActivePageName)) {
      return;
    }
    this.builderActivePageName.set(pages[0]?.name ?? null);
  }
}
