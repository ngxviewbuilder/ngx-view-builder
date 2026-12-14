import { inject, Injectable } from '@angular/core';
import { EventEmitter } from '../events/event-emitter';
import { elementGroups } from '../datasets/element-groups';
import { elements } from '../datasets/elements';
import { ElementGroup } from '../interfaces/element-group.interface';
import { IElementRef } from '../interfaces/element-ref.interface';
import { IconSvgService } from './icon-svg.service';

@Injectable({
  providedIn: 'root',
})
export class ElementsService {
  private iconSvgService = inject(IconSvgService);

  private groups = new Map<string, ElementGroup>();

  private elementsByType = new Map<string, IElementRef>();

  private defaultTypeCodes = new Set<string>();

  onRegistryChanged = new EventEmitter<void>();

  constructor() {
    this.resetToDefaults(false);
  }

  resetToDefaults(fireChange = true): void {
    this.groups.clear();
    this.elementsByType.clear();
    this.defaultTypeCodes.clear();
    elementGroups.forEach((group, index) => {
      const normalizedGroup = this.normalizeGroup(group, index * 100);
      if (!normalizedGroup) {
        return;
      }
      this.groups.set(normalizedGroup.code, normalizedGroup);
    });
    elements.forEach((element, index) => {
      const normalizedElement = this.normalizeElement(element, index * 100);
      if (!normalizedElement) {
        return;
      }
      this.elementsByType.set(normalizedElement.type, normalizedElement);
      this.defaultTypeCodes.add(normalizedElement.type);
    });
    if (fireChange) {
      this.onRegistryChanged.fire(undefined);
    }
  }

  registerElementGroup(group: ElementGroup): void {
    if (!this.registerElementGroupInternal(group)) {
      return;
    }
    this.onRegistryChanged.fire(undefined);
  }

  registerElementGroups(groups: ElementGroup[]): void {
    if (!Array.isArray(groups) || groups.length === 0) {
      return;
    }
    let changed = false;
    groups.forEach((group) => {
      changed = this.registerElementGroupInternal(group) || changed;
    });
    if (changed) {
      this.onRegistryChanged.fire(undefined);
    }
  }

  registerElement(element: IElementRef): void {
    if (!this.registerElementInternal(element)) {
      return;
    }
    this.onRegistryChanged.fire(undefined);
  }

  registerElements(items: IElementRef[]): void {
    if (!Array.isArray(items) || items.length === 0) {
      return;
    }
    let changed = false;
    items.forEach((item) => {
      changed = this.registerElementInternal(item) || changed;
    });
    if (changed) {
      this.onRegistryChanged.fire(undefined);
    }
  }

  getElementsByGroup(groupCode: string): IElementRef[] {
    const normalizedGroupCode = String(groupCode ?? '').trim();
    if (!normalizedGroupCode) {
      return [];
    }
    return this.sortElements(
      Array.from(this.elementsByType.values()).filter(
        (element) => element.groupCode === normalizedGroupCode,
      ),
    );
  }

  getElementGroups(): ElementGroup[] {
    return this.sortGroups(Array.from(this.groups.values())).filter(
      (group) => this.getElementsByGroup(group.code).length > 0,
    );
  }

  getCustomElements(): IElementRef[] {
    return this.sortElements(
      Array.from(this.elementsByType.values()).filter((element) =>
        this.isCustomElement(element.type),
      ),
    );
  }

  getCustomElementGroups(): ElementGroup[] {
    const customGroupCodes = new Set<string>(
      this.getCustomElements().map((element) => String(element.groupCode ?? '').trim()),
    );
    return this.sortGroups(Array.from(this.groups.values())).filter((group) =>
      customGroupCodes.has(group.code),
    );
  }

  getAllElements(): IElementRef[] {
    return this.sortElements(Array.from(this.elementsByType.values()));
  }

  getElementGroupByCode(code: string): ElementGroup | null {
    const normalizedCode = String(code ?? '').trim();
    if (!normalizedCode) {
      return null;
    }
    return this.groups.get(normalizedCode) ?? null;
  }

  getElementByType(type: string): IElementRef | null {
    const normalizedType = String(type ?? '').trim();
    if (!normalizedType) {
      return null;
    }
    return this.elementsByType.get(normalizedType) ?? null;
  }

  getElementIcon(type: string, fallback = 'help'): string {
    const icon = String(this.getElementByType(type)?.icon ?? '').trim();
    return icon || fallback;
  }

  getElementIconSvg(type: string, fallback = 'help'): string {
    const element = this.getElementByType(type);
    const directSvg = String(element?.iconSvg ?? '').trim();
    if (directSvg) {
      return directSvg;
    }
    const icon = String(element?.icon ?? '').trim() || fallback;
    return this.iconSvgService.getSvg(icon);
  }

  isCustomElement(type: string): boolean {
    const normalizedType = String(type ?? '').trim();
    if (!normalizedType) {
      return false;
    }
    return !this.defaultTypeCodes.has(normalizedType);
  }

  private registerElementGroupInternal(group: ElementGroup): boolean {
    const normalizedGroup = this.normalizeGroup(group);
    if (!normalizedGroup) {
      return false;
    }
    const current = this.groups.get(normalizedGroup.code);
    if (current && this.areGroupsEqual(current, normalizedGroup)) {
      return false;
    }
    this.groups.set(normalizedGroup.code, {
      ...current,
      ...normalizedGroup,
      order: normalizedGroup.order ?? current?.order ?? this.resolveAutoGroupOrder(),
    });
    return true;
  }

  private registerElementInternal(element: IElementRef): boolean {
    const normalizedElement = this.normalizeElement(element);
    if (!normalizedElement) {
      return false;
    }
    if (!this.groups.has(normalizedElement.groupCode)) {
      this.registerElementGroupInternal({
        code: normalizedElement.groupCode,
        label: this.toHumanReadableLabel(normalizedElement.groupCode),
        icon: 'extension',
      });
    }
    const current = this.elementsByType.get(normalizedElement.type);
    if (current && this.areElementsEqual(current, normalizedElement)) {
      return false;
    }
    this.elementsByType.set(normalizedElement.type, {
      ...current,
      ...normalizedElement,
      order: normalizedElement.order ?? current?.order ?? this.resolveAutoElementOrder(),
    });
    return true;
  }

  private normalizeGroup(group: ElementGroup, fallbackOrder?: number): ElementGroup | null {
    const code = String(group?.code ?? '').trim();
    const label = String(group?.label ?? '').trim();
    if (!code || !label) {
      return null;
    }
    return {
      ...group,
      code,
      label,
      icon: String(group?.icon ?? 'extension').trim() || 'extension',
      order:
        typeof group?.order === 'number' && Number.isFinite(group.order)
          ? group.order
          : fallbackOrder,
    };
  }

  private normalizeElement(element: IElementRef, fallbackOrder?: number): IElementRef | null {
    const type = String(element?.type ?? '').trim();
    const label = String(element?.label ?? '').trim();
    const icon = String(element?.icon ?? '').trim();
    const iconSvg = String(element?.iconSvg ?? '').trim();
    const groupCode = String(element?.groupCode ?? '').trim();
    if (!type || !label || !groupCode || (!icon && !iconSvg)) {
      return null;
    }
    const normalizedIcon = icon || 'help';
    const normalizedIconSvg = iconSvg || this.iconSvgService.getSvg(normalizedIcon);
    return {
      ...element,
      type,
      label,
      icon: normalizedIcon,
      iconSvg: normalizedIconSvg,
      groupCode,
      order:
        typeof element?.order === 'number' && Number.isFinite(element.order)
          ? element.order
          : fallbackOrder,
    };
  }

  private sortGroups(groups: ElementGroup[]): ElementGroup[] {
    return [...groups].sort((a, b) => {
      const orderCompare =
        (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER);
      if (orderCompare !== 0) {
        return orderCompare;
      }
      return String(a.label).localeCompare(String(b.label));
    });
  }

  private sortElements(items: IElementRef[]): IElementRef[] {
    return [...items].sort((a, b) => {
      const orderCompare =
        (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER);
      if (orderCompare !== 0) {
        return orderCompare;
      }
      return String(a.label).localeCompare(String(b.label));
    });
  }

  private resolveAutoGroupOrder(): number {
    const orders = Array.from(this.groups.values())
      .map((group) => group.order)
      .filter((order): order is number => typeof order === 'number' && Number.isFinite(order));
    const maxOrder = orders.length > 0 ? Math.max(...orders) : 0;
    return maxOrder + 100;
  }

  private resolveAutoElementOrder(): number {
    const orders = Array.from(this.elementsByType.values())
      .map((element) => element.order)
      .filter((order): order is number => typeof order === 'number' && Number.isFinite(order));
    const maxOrder = orders.length > 0 ? Math.max(...orders) : 0;
    return maxOrder + 100;
  }

  private toHumanReadableLabel(code: string): string {
    return String(code ?? '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[_\-]+/g, ' ')
      .trim()
      .replace(/^./, (value) => value.toUpperCase());
  }

  private areGroupsEqual(a: ElementGroup, b: ElementGroup): boolean {
    return (
      a.code === b.code &&
      a.label === b.label &&
      a.icon === b.icon &&
      (a.order ?? null) === (b.order ?? null)
    );
  }

  private areElementsEqual(a: IElementRef, b: IElementRef): boolean {
    return (
      a.type === b.type &&
      a.label === b.label &&
      a.icon === b.icon &&
      (a.iconSvg ?? null) === (b.iconSvg ?? null) &&
      a.groupCode === b.groupCode &&
      (a.order ?? null) === (b.order ?? null) &&
      a.component === b.component
    );
  }
}
