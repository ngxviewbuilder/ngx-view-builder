import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { INgxViewBuilderBuilderSettings } from '../interfaces/ngx-view-builder-settings.interface';
import type { IStructure, NgxViewBuilderThemeMode } from '../interfaces/structure.interface';
import { INgxViewBuilderToastPayload, NgxViewBuilderApiService } from './ngx-view-builder-api.service';
import { cloneValue } from '../utils/value-utils';

export interface INgxViewBuilderAutomationValidateResponse {
  ok: boolean;
  isValid: boolean;
  issues: Array<{
    elementName?: string;
    dataPath?: string;
    errors?: string[];
  }>;
  result?: Record<string, unknown>;
}

export interface INgxViewBuilderAutomationExportResponse {
  ok: boolean;
  format: 'png' | 'jpeg' | 'pdf';
  mimeType: string;
  fileName: string;
  contentBase64: string;
  bytesLength: number;
}

interface INgxViewBuilderAutomationBaseOptions {
  backendUrl?: string | null;
  appUrl?: string | null;
  formJson?: IStructure | string | null;
  dataJson?: Record<string, unknown> | string | null;
  theme?: NgxViewBuilderThemeMode | null;
  language?: string | null;
  runtimeSettings?: INgxViewBuilderBuilderSettings | null;
  waitMs?: number | null;
  timeoutMs?: number | null;
}

export interface INgxViewBuilderAutomationDefaults extends INgxViewBuilderAutomationBaseOptions {
  selector?: string | null;
  fullPage?: boolean;
  viewportWidth?: number | null;
  viewportHeight?: number | null;
}

export interface INgxViewBuilderAutomationValidateOptions extends INgxViewBuilderAutomationBaseOptions {
  options?: Record<string, unknown>;
}

export interface INgxViewBuilderAutomationExportOptions extends INgxViewBuilderAutomationBaseOptions {
  selector?: string | null;
  fullPage?: boolean;
  viewportWidth?: number | null;
  viewportHeight?: number | null;
  format?: 'png' | 'jpeg' | 'pdf';
  fileName?: string | null;
  download?: boolean;
}

export interface INgxViewBuilderValidationToastOptions {
  title?: string;
  successMessage?: string;
  errorMessage?: string | ((issueCount: number) => string);
  position?: INgxViewBuilderToastPayload['position'];
}

@Injectable({
  providedIn: 'root',
})
export class NgxViewBuilderAutomationService {
  private readonly http = inject(HttpClient);
  private readonly ngxViewBuilderApi = inject(NgxViewBuilderApiService);
  private defaults: INgxViewBuilderAutomationDefaults = {};

  configure(options?: INgxViewBuilderAutomationDefaults | null): void {
    this.defaults = {
      ...this.defaults,
      ...(options ?? {}),
    };
  }

  async validate(
    options?: INgxViewBuilderAutomationValidateOptions | null,
  ): Promise<INgxViewBuilderAutomationValidateResponse> {
    const request = options ?? {};
    return await firstValueFrom(
      this.http.post<INgxViewBuilderAutomationValidateResponse>(
        `${this.resolveBackendUrl(request)}/playwright/validate`,
        {
          appUrl: this.resolveAppUrl(request),
          formJson: this.resolveFormJson(request),
          dataJson: this.resolveDataJson(request),
          options: request.options ?? {},
          waitMs: this.resolveNumber(request.waitMs, this.defaults.waitMs, 300),
          timeoutMs: this.resolveNumber(request.timeoutMs, this.defaults.timeoutMs, 45000),
          theme: this.resolveTheme(request),
          language: this.resolveLanguage(request),
          runtimeSettings: this.resolveRuntimeSettings(request),
        },
      ),
    );
  }

  async export(
    options?: INgxViewBuilderAutomationExportOptions | null,
  ): Promise<INgxViewBuilderAutomationExportResponse> {
    const request = options ?? {};
    const response = await firstValueFrom(
      this.http.post<INgxViewBuilderAutomationExportResponse>(
        `${this.resolveBackendUrl(request)}/playwright/export`,
        {
          appUrl: this.resolveAppUrl(request),
          formJson: this.resolveFormJson(request),
          dataJson: this.resolveDataJson(request),
          waitMs: this.resolveNumber(request.waitMs, this.defaults.waitMs, 400),
          timeoutMs: this.resolveNumber(request.timeoutMs, this.defaults.timeoutMs, 45000),
          theme: this.resolveTheme(request),
          language: this.resolveLanguage(request),
          runtimeSettings: this.resolveRuntimeSettings(request),
          selector: this.resolveSelector(request),
          fullPage: this.resolveFullPage(request),
          viewportWidth: this.resolveNumber(
            request.viewportWidth,
            this.defaults.viewportWidth,
            1366,
          ),
          viewportHeight: this.resolveNumber(
            request.viewportHeight,
            this.defaults.viewportHeight,
            900,
          ),
          format: this.resolveFormat(request.format),
          fileName: this.resolveFileName(request),
        },
      ),
    );

    if (request.download !== false) {
      this.download(response);
    }

    return response;
  }

  async exportPdf(
    options?: Omit<INgxViewBuilderAutomationExportOptions, 'format'> | null,
  ): Promise<INgxViewBuilderAutomationExportResponse> {
    return await this.export({
      ...(options ?? {}),
      format: 'pdf',
    });
  }

  async exportPng(
    options?: Omit<INgxViewBuilderAutomationExportOptions, 'format'> | null,
  ): Promise<INgxViewBuilderAutomationExportResponse> {
    return await this.export({
      ...(options ?? {}),
      format: 'png',
    });
  }

  showValidationToast(
    response: INgxViewBuilderAutomationValidateResponse,
    options?: INgxViewBuilderValidationToastOptions | null,
  ): void {
    const issueCount = response?.issues?.length ?? 0;
    const isValid = Boolean(response?.isValid);
    const position = options?.position ?? 'top-right';
    const title = String(options?.title ?? 'Serverio validacija').trim() || 'Serverio validacija';

    let message = '';
    if (isValid) {
      message =
        String(options?.successMessage ?? 'Testu serverio validacija klaidu neaptiko.').trim() ||
        'Testu serverio validacija klaidu neaptiko.';
    } else if (typeof options?.errorMessage === 'function') {
      message = String(options.errorMessage(issueCount) ?? '').trim();
    } else {
      message =
        String(
          options?.errorMessage ?? `Testu serverio validacija aptiko klaidu: ${issueCount}.`,
        ).trim() || `Testu serverio validacija aptiko klaidu: ${issueCount}.`;
    }

    this.ngxViewBuilderApi.showToast({
      variant: isValid ? 'success' : 'error',
      title,
      message,
      position,
      autoHide: true,
      autoHideMs: isValid ? 3200 : 120000,
      showIcon: true,
      icon: isValid ? 'check' : 'error',
    });
  }

  download(response: INgxViewBuilderAutomationExportResponse): void {
    const bytes = atob(String(response?.contentBase64 ?? ''));
    const array = new Uint8Array(bytes.length);
    for (let index = 0; index < bytes.length; index++) {
      array[index] = bytes.charCodeAt(index);
    }
    const blob = new Blob([array], {
      type: response?.mimeType || 'application/octet-stream',
    });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = response?.fileName || 'ngx-view-builder-export.bin';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
  }

  private resolveBackendUrl(value: INgxViewBuilderAutomationBaseOptions): string {
    return (
      this.normalizeUrl(value.backendUrl ?? this.defaults.backendUrl) || 'http://localhost:8010'
    );
  }

  private resolveAppUrl(value: INgxViewBuilderAutomationBaseOptions): string {
    const explicit = this.normalizeUrl(value.appUrl ?? this.defaults.appUrl);
    if (explicit) {
      return explicit;
    }
    if (typeof window !== 'undefined' && window.location?.href) {
      return window.location.href;
    }
    return 'http://localhost:4200/filler-headless';
  }

  private resolveFormJson(value: INgxViewBuilderAutomationBaseOptions): IStructure | string {
    const explicit = value.formJson ?? this.defaults.formJson;
    if (explicit !== null && explicit !== undefined) {
      return cloneValue(explicit);
    }
    return cloneValue(this.ngxViewBuilderApi.getStructure() ?? ({} as IStructure));
  }

  private resolveDataJson(
    value: INgxViewBuilderAutomationBaseOptions,
  ): Record<string, unknown> | string {
    const explicit = value.dataJson ?? this.defaults.dataJson;
    if (explicit !== null && explicit !== undefined) {
      return cloneValue(explicit);
    }
    return cloneValue(this.ngxViewBuilderApi.getData() ?? {});
  }

  private resolveTheme(value: INgxViewBuilderAutomationBaseOptions): NgxViewBuilderThemeMode {
    const explicit = value.theme ?? this.defaults.theme ?? this.ngxViewBuilderApi.getThemeMode();
    return explicit === 'dark' ? 'dark' : 'light';
  }

  private resolveLanguage(value: INgxViewBuilderAutomationBaseOptions): string {
    const explicit = String(value.language ?? this.defaults.language ?? '').trim();
    if (explicit) {
      return explicit;
    }
    const structureLanguage = String(
      this.ngxViewBuilderApi.getStructure()?.settings?.language ?? '',
    ).trim();
    if (structureLanguage) {
      return structureLanguage;
    }
    if (typeof document !== 'undefined') {
      const documentLanguage = String(document.documentElement?.lang ?? '').trim();
      if (documentLanguage) {
        return documentLanguage;
      }
    }
    return 'en';
  }

  private resolveRuntimeSettings(
    value: INgxViewBuilderAutomationBaseOptions,
  ): INgxViewBuilderBuilderSettings | null {
    const explicit = value.runtimeSettings ?? this.defaults.runtimeSettings ?? null;
    return explicit ? cloneValue(explicit) : null;
  }

  private resolveSelector(value: INgxViewBuilderAutomationExportOptions): string | null {
    const explicit = String(value.selector ?? this.defaults.selector ?? '').trim();
    return explicit || null;
  }

  private resolveFullPage(value: INgxViewBuilderAutomationExportOptions): boolean {
    if (typeof value.fullPage === 'boolean') {
      return value.fullPage;
    }
    if (typeof this.defaults.fullPage === 'boolean') {
      return this.defaults.fullPage;
    }
    return false;
  }

  private resolveFormat(
    value: INgxViewBuilderAutomationExportOptions['format'],
  ): 'png' | 'jpeg' | 'pdf' {
    return value === 'jpeg' || value === 'pdf' ? value : 'png';
  }

  private resolveFileName(value: INgxViewBuilderAutomationExportOptions): string | null {
    const explicit = String(value.fileName ?? '').trim();
    if (explicit) {
      return explicit;
    }
    const format = this.resolveFormat(value.format);
    return `ngx-view-builder-export.${format}`;
  }

  private resolveNumber(
    value: number | null | undefined,
    fallback: number | null | undefined,
    defaultValue: number,
  ): number {
    const explicit = Number(value);
    if (Number.isFinite(explicit) && explicit > 0) {
      return Math.floor(explicit);
    }
    const fallbackNumber = Number(fallback);
    if (Number.isFinite(fallbackNumber) && fallbackNumber > 0) {
      return Math.floor(fallbackNumber);
    }
    return defaultValue;
  }

  private normalizeUrl(value: string | null | undefined): string {
    return String(value ?? '')
      .trim()
      .replace(/\/+$/, '');
  }

}
