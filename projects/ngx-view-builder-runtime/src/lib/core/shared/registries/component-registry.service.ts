import { inject, Injectable, Type } from '@angular/core';
import { TabsElement } from '../elements/tabs-element/tabs-element';
import { CustomHtmlElement } from '../elements/custom-html-element/custom-html-element';
import { ElementsService } from '../services/elements.service';
import { ToggleSwitchElement } from '../elements/toggle-switch-element/toggle-switch-element';

@Injectable({
  providedIn: 'root',
})
export class ComponentRegistryService {
  private components = new Map<string, Type<any>>();

  private extraComponents = new Map<string, Type<any>>();

  private isInitialized = false;

  private elementsService = inject(ElementsService);

  constructor() {
    this.elementsService.onRegistryChanged.add(() => {
      if (!this.isInitialized) {
        return;
      }
      this.registerElementComponent(true);
    });
  }

  registerElementComponent(force = false): void {
    if (this.isInitialized && !force) {
      return;
    }
    if (force) {
      this.components.clear();
    }
    this.elementsService.getAllElements().forEach((element) => {
      if (!element?.component) {
        return;
      }
      this.components.set(String(element.type), element.component);
    });
    this.components.set('tabsPro', TabsElement);
    this.components.set('htmlSnippet', CustomHtmlElement);
    this.components.set('toggleButton', ToggleSwitchElement);
    this.extraComponents.forEach((component, type) => {
      this.components.set(type, component);
    });
    this.isInitialized = true;
  }

  getElementComponent(type: any): Type<any> | null {
    if (!this.isInitialized) {
      this.registerElementComponent();
    }
    return this.components.get(String(type ?? '')) ?? null;
  }

  registerComponent(type: string, component: Type<any>): void {
    const normalizedType = String(type ?? '').trim();
    if (!normalizedType || !component) {
      return;
    }
    if (!this.isInitialized) {
      this.registerElementComponent();
    }
    this.extraComponents.set(normalizedType, component);
    this.components.set(normalizedType, component);
  }
}
