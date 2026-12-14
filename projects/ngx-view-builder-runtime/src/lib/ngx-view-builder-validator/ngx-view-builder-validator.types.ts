import type { IStructure } from '../core/shared/interfaces/structure.interface';

export interface INgxViewBuilderValidatorIssue {
  elementName?: string;
  dataPath?: string;
  errors?: string[];
}

export interface INgxViewBuilderValidatorResponse {
  ok: boolean;
  isValid: boolean;
  issues: INgxViewBuilderValidatorIssue[];
  result?: Record<string, unknown>;
}

export interface INgxViewBuilderValidatorError {
  status: number;
  message: string;
  responseBody?: unknown;
}

export interface INgxViewBuilderValidatorValidateOptions {
  backendUrl?: string | null;
  validatePath?: string | null;
  appUrl?: string | null;
  pageJson?: IStructure | string | null;
  dataJson?: Record<string, unknown> | string | null;
  options?: Record<string, unknown> | null;
  waitMs?: number | null;
  timeoutMs?: number | null;
  headlessApiKey?: string | null;
  sessionHeaderName?: string | null;
  sessionKey?: string | null;
  requestHeaders?: Record<string, string> | null;
  autoValidateOnInit?: boolean | null;
  autoValidateDelayMs?: number | null;
}
