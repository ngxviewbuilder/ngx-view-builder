import { Injectable, Type } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class RuntimeComponentRegistryService {
  private readonly components = new Map<string, Type<any>>();

  registerComponent(type: string, component: Type<any>): void {
    const normalizedType = String(type ?? '').trim();
    if (!normalizedType || !component) {
      return;
    }
    this.components.set(normalizedType, component);
  }

  getComponent(type: string): Type<any> | null {
    return this.components.get(String(type ?? '').trim()) ?? null;
  }
}
