import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { NgxViewBuilderApiService } from '../core/shared/services/ngx-view-builder-api.service';
import type { IStructure } from '../core/shared/interfaces/structure.interface';
import type {
  INgxViewBuilderValidatorError,
  INgxViewBuilderValidatorResponse,
  INgxViewBuilderValidatorValidateOptions,
} from './ngx-view-builder-validator.types';

export type {
  INgxViewBuilderValidatorError,
  INgxViewBuilderValidatorIssue,
  INgxViewBuilderValidatorResponse,
  INgxViewBuilderValidatorValidateOptions,
} from './ngx-view-builder-validator.types';

@Component({
  selector: 'ngx-view-builder-validator',
  templateUrl: './ngx-view-builder-validator.html',
  styleUrl: './ngx-view-builder-validator.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NgxViewBuilderValidator {
  private readonly http = inject(HttpClient);

  private readonly api = inject(NgxViewBuilderApiService);

  /**
   * Remote mode: the request goes to a validation service at this url. Left empty, the
   * component validates in the page itself with the same rules the runtime uses.
   */
  backendUrl = input<string | null>(null);
  validatePath = input<string>('/validate');
  appUrl = input<string | null>(null);
  pageJson = input<IStructure | string | null>(null);
  dataJson = input<Record<string, unknown> | string | null>(null);
  options = input<Record<string, unknown> | null>(null);
  waitMs = input<number | null>(300);
  timeoutMs = input<number | null>(45000);
  headlessApiKey = input<string>('__NGX_VIEW_BUILDER__');
  sessionHeaderName = input<string>('x-session-key');
  sessionKey = input<string | null>(null);
  requestHeaders = input<Record<string, string> | null>(null);
  autoValidateOnInit = input<boolean>(true);
  autoValidateDelayMs = input<number>(0);

  busy = signal(false);
  lastResponse = signal<INgxViewBuilderValidatorResponse | null>(null);
  lastError = signal<INgxViewBuilderValidatorError | null>(null);

  validated = output<INgxViewBuilderValidatorResponse>();
  validationError = output<INgxViewBuilderValidatorError>();

  ngOnInit(): void {
    const shouldAutoValidate = this.autoValidateOnInit();
    if (!shouldAutoValidate) {
      return;
    }
    const delayMs = this.resolvePositiveInteger(this.autoValidateDelayMs(), 0);
    if (delayMs > 0) {
      setTimeout(() => {
        void this.runAutoValidation();
      }, delayMs);
      return;
    }
    queueMicrotask(() => {
      void this.runAutoValidation();
    });
  }

  async validate(
    overrides?: INgxViewBuilderValidatorValidateOptions | null,
  ): Promise<INgxViewBuilderValidatorResponse> {
    if (this.isLocalMode(overrides)) {
      return this.validateLocally(overrides);
    }
    const request = this.resolveRequest(overrides);
    this.busy.set(true);
    this.lastError.set(null);
    try {
      const response = await firstValueFrom(
        this.http.post<INgxViewBuilderValidatorResponse>(request.url, request.body, {
          headers: request.headers,
        }),
      );
      const normalized = this.normalizeResponse(response);
      this.lastResponse.set(normalized);
      this.validated.emit(normalized);
      return normalized;
    } catch (error) {
      const normalizedError = this.normalizeError(error);
      this.lastError.set(normalizedError);
      this.validationError.emit(normalizedError);
      throw normalizedError;
    } finally {
      this.busy.set(false);
    }
  }

  private isLocalMode(overrides?: INgxViewBuilderValidatorValidateOptions | null): boolean {
    const backendUrl = this.normalizeString(overrides?.backendUrl ?? this.backendUrl());
    const validatePath = this.normalizeString(overrides?.validatePath ?? this.validatePath());
    return !backendUrl && !/^https?:\/\//i.test(validatePath);
  }

  private async validateLocally(
    overrides?: INgxViewBuilderValidatorValidateOptions | null,
  ): Promise<INgxViewBuilderValidatorResponse> {
    const pageJson = overrides?.pageJson ?? this.pageJson();
    const dataJson = overrides?.dataJson ?? this.dataJson();
    this.busy.set(true);
    this.lastError.set(null);
    try {
      if (pageJson === null || pageJson === undefined) {
        throw {
          status: 0,
          message:
            'pageJson is required. Provide [pageJson] input or pass it to validate({ pageJson }).',
        } satisfies INgxViewBuilderValidatorError;
      }
      const options = (overrides?.options ?? this.options() ?? {}) as Record<string, unknown>;
      const result = await this.api.validateData(pageJson, dataJson ?? {}, {
        includeHidden: Boolean(options['includeHidden']),
        includeDisabled: Boolean(options['includeDisabled']),
        emitValidationEvent: false,
      });
      const response: INgxViewBuilderValidatorResponse = {
        ok: true,
        isValid: result.isValid,
        issues: result.issues.map((issue) => ({ ...issue, errors: [...(issue.errors ?? [])] })),
      };
      this.lastResponse.set(response);
      this.validated.emit(response);
      return response;
    } catch (error) {
      const normalizedError = this.normalizeError(error);
      this.lastError.set(normalizedError);
      this.validationError.emit(normalizedError);
      throw normalizedError;
    } finally {
      this.busy.set(false);
    }
  }

  private resolveRequest(overrides?: INgxViewBuilderValidatorValidateOptions | null): {
    url: string;
    body: Record<string, unknown>;
    headers: HttpHeaders;
  } {
    const merged = {
      backendUrl: overrides?.backendUrl ?? this.backendUrl(),
      validatePath: overrides?.validatePath ?? this.validatePath(),
      appUrl: overrides?.appUrl ?? this.appUrl(),
      pageJson: overrides?.pageJson ?? this.pageJson(),
      dataJson: overrides?.dataJson ?? this.dataJson(),
      options: overrides?.options ?? this.options(),
      waitMs: overrides?.waitMs ?? this.waitMs(),
      timeoutMs: overrides?.timeoutMs ?? this.timeoutMs(),
      headlessApiKey: overrides?.headlessApiKey ?? this.headlessApiKey(),
      sessionHeaderName: overrides?.sessionHeaderName ?? this.sessionHeaderName(),
      sessionKey: overrides?.sessionKey ?? this.sessionKey(),
      requestHeaders: overrides?.requestHeaders ?? this.requestHeaders(),
      autoValidateOnInit: overrides?.autoValidateOnInit ?? this.autoValidateOnInit(),
      autoValidateDelayMs: overrides?.autoValidateDelayMs ?? this.autoValidateDelayMs(),
    };

    if (merged.pageJson === null || merged.pageJson === undefined) {
      throw {
        status: 0,
        message:
          'pageJson is required. Provide [pageJson] input or pass it to validate({ pageJson }).',
      } satisfies INgxViewBuilderValidatorError;
    }

    const body: Record<string, unknown> = {
      pageJson: merged.pageJson,
      dataJson: merged.dataJson ?? {},
    };

    const appUrl = this.normalizeString(merged.appUrl);
    if (appUrl) {
      body['appUrl'] = appUrl;
    }

    const options =
      merged.options && typeof merged.options === 'object' ? this.cloneData(merged.options) : null;
    if (options && Object.keys(options).length > 0) {
      body['options'] = options;
    }

    const waitMs = this.resolvePositiveInteger(merged.waitMs, 0);
    body['waitMs'] = waitMs;

    const timeoutMs = this.resolvePositiveInteger(merged.timeoutMs, 45000);
    body['timeoutMs'] = timeoutMs;

    const headlessApiKey = this.normalizeString(merged.headlessApiKey);
    if (headlessApiKey) {
      body['headlessApiKey'] = headlessApiKey;
    }

    const sessionHeaderName = this.resolveSessionHeaderName(merged.sessionHeaderName);
    const sessionKey = this.normalizeString(merged.sessionKey);
    if (sessionHeaderName && sessionKey) {
      body['sessionHeaderName'] = sessionHeaderName;
    }

    const headers = this.buildHeaders(merged.requestHeaders, sessionHeaderName, sessionKey);

    return {
      url: this.resolveValidateUrl(merged.backendUrl, merged.validatePath),
      body,
      headers,
    };
  }

  private resolveValidateUrl(
    backendUrl: string | null | undefined,
    validatePath: string | null | undefined,
  ): string {
    const explicitPath = this.normalizeString(validatePath);
    if (/^https?:\/\//i.test(explicitPath)) {
      return explicitPath.replace(/\/+$/, '');
    }
    const baseUrl = this.normalizeUrl(backendUrl) || 'http://127.0.0.1:8010';
    const normalizedPath = explicitPath
      ? explicitPath.startsWith('/')
        ? explicitPath
        : `/${explicitPath}`
      : '/validate';
    return `${baseUrl}${normalizedPath}`;
  }

  private buildHeaders(
    sourceHeaders: Record<string, string> | null | undefined,
    sessionHeaderName: string,
    sessionKey: string,
  ): HttpHeaders {
    let headers = new HttpHeaders();
    Object.entries(sourceHeaders ?? {}).forEach(([key, value]) => {
      const normalizedKey = this.normalizeString(key);
      if (!normalizedKey) {
        return;
      }
      headers = headers.set(normalizedKey, String(value ?? ''));
    });
    if (sessionKey) {
      headers = headers.set(sessionHeaderName, sessionKey);
    }
    return headers;
  }

  private resolveSessionHeaderName(value: string | null | undefined): string {
    return this.normalizeString(value);
  }

  private resolvePositiveInteger(value: number | null | undefined, fallback: number): number {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
      return fallback;
    }
    if (numeric < 0) {
      return fallback;
    }
    return Math.floor(numeric);
  }

  private normalizeResponse(response: INgxViewBuilderValidatorResponse): INgxViewBuilderValidatorResponse {
    const issues = Array.isArray(response?.issues)
      ? response.issues.filter((issue) => Boolean(issue && typeof issue === 'object'))
      : [];
    return {
      ok: Boolean(response?.ok),
      isValid: Boolean(response?.isValid),
      issues,
      result:
        response?.result && typeof response.result === 'object'
          ? this.cloneData(response.result)
          : undefined,
    };
  }

  private normalizeError(error: unknown): INgxViewBuilderValidatorError {
    if (error && typeof error === 'object' && 'status' in error && 'message' in error) {
      return error as INgxViewBuilderValidatorError;
    }
    if (error instanceof HttpErrorResponse) {
      const payload = error.error;
      const payloadMessage =
        typeof payload === 'string'
          ? payload
          : typeof payload?.error === 'string'
            ? payload.error
            : '';
      return {
        status: Number(error.status || 0),
        message: payloadMessage || error.message || 'Validation request failed.',
        responseBody: payload,
      };
    }
    if (error instanceof Error) {
      return {
        status: 0,
        message: error.message,
      };
    }
    return {
      status: 0,
      message: 'Validation request failed.',
    };
  }

  private normalizeUrl(value: string | null | undefined): string {
    return this.normalizeString(value).replace(/\/+$/, '');
  }

  private normalizeString(value: unknown): string {
    return String(value ?? '').trim();
  }

  private cloneData<T>(value: T): T {
    if (value === null || value === undefined || typeof value !== 'object') {
      return value;
    }
    try {
      if (typeof structuredClone === 'function') {
        return structuredClone(value);
      }
    } catch {}
    return JSON.parse(JSON.stringify(value)) as T;
  }

  private async runAutoValidation(): Promise<void> {
    try {
      await this.validate();
    } catch {
      return;
    }
  }
}
