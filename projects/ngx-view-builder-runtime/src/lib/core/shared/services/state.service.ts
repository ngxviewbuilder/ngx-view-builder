import { Injectable, signal } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class StateService {
  static isEditor = signal<boolean>(true);
  static isPreview = signal<boolean>(false);
  static isBuilderLoaded = signal<boolean>(false);
  static allowRuntimeVariableDataSources = signal<boolean>(false);
}
