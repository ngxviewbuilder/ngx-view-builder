import { Injectable, inject } from '@angular/core';
import { IStructure } from '../interfaces/structure.interface';
import {
  INgxViewBuilderValidateDataOptions,
  INgxViewBuilderValidationEvent,
  NgxViewBuilderApiService,
} from './ngx-view-builder-api.service';

export interface INgxViewBuilderHeadlessValidateRequest {
  formJson: IStructure | string;

  dataJson?: Record<string, unknown> | string | null;

  options?: INgxViewBuilderValidateDataOptions;
}

export interface INgxViewBuilderHeadlessApi {
  /** `validateData({ formJson, dataJson, options })` or `validateData(formJson, dataJson, options)`. */
  validateData: (
    request: INgxViewBuilderHeadlessValidateRequest | IStructure | string,
    dataJson?: Record<string, unknown> | string | null,
    options?: INgxViewBuilderValidateDataOptions,
  ) => Promise<INgxViewBuilderValidationEvent>;

  ping: () => 'ok';
}

export interface INgxViewBuilderHeadlessOptions {
  globalKey?: string;

  replaceExisting?: boolean;
}

const DEFAULT_NGX_VIEW_BUILDER_HEADLESS_KEY = '__NGX_VIEW_BUILDER__';

@Injectable({
  providedIn: 'root',
})
export class NgxViewBuilderHeadlessService {
  private ngxViewBuilderApiService = inject(NgxViewBuilderApiService);

  registerGlobalApi(options?: INgxViewBuilderHeadlessOptions): boolean {
    const host = this.resolveGlobalHost();
    if (!host) {
      return false;
    }
    const globalKey = this.resolveGlobalKey(options);
    const existingValue = host[globalKey];
    if (!options?.replaceExisting && existingValue && typeof existingValue === 'object') {
      return false;
    }
    const api: INgxViewBuilderHeadlessApi = {
      validateData: async (
        request: INgxViewBuilderHeadlessValidateRequest | IStructure | string,
        dataJson?: Record<string, unknown> | string | null,
        options?: INgxViewBuilderValidateDataOptions,
      ) => {
        const isRequestObject =
          !!request && typeof request === 'object' && 'formJson' in (request as object);
        const normalizedRequest: INgxViewBuilderHeadlessValidateRequest = isRequestObject
          ? (request as INgxViewBuilderHeadlessValidateRequest)
          : { formJson: request as IStructure | string, dataJson, options };
        return await this.ngxViewBuilderApiService.validateData(
          normalizedRequest.formJson,
          normalizedRequest.dataJson,
          {
            emitValidationEvent: false,
            ...(normalizedRequest.options ?? {}),
          },
        );
      },
      ping: () => 'ok',
    };
    host[globalKey] = api as unknown;
    return true;
  }

  unregisterGlobalApi(options?: INgxViewBuilderHeadlessOptions): boolean {
    const host = this.resolveGlobalHost();
    if (!host) {
      return false;
    }
    const globalKey = this.resolveGlobalKey(options);
    if (!(globalKey in host)) {
      return false;
    }
    delete host[globalKey];
    return true;
  }

  getGlobalApi(options?: INgxViewBuilderHeadlessOptions): INgxViewBuilderHeadlessApi | null {
    const host = this.resolveGlobalHost();
    if (!host) {
      return null;
    }
    const globalKey = this.resolveGlobalKey(options);
    const api = host[globalKey];
    if (!api || typeof api !== 'object') {
      return null;
    }
    return api as INgxViewBuilderHeadlessApi;
  }

  private resolveGlobalKey(options?: INgxViewBuilderHeadlessOptions): string {
    const key = String(options?.globalKey ?? '').trim();
    return key || DEFAULT_NGX_VIEW_BUILDER_HEADLESS_KEY;
  }

  private resolveGlobalHost(): Record<string, unknown> | null {
    if (typeof globalThis === 'undefined') {
      return null;
    }
    return globalThis as unknown as Record<string, unknown>;
  }
}
