export interface IUploadedFileMeta {
  name: string;

  size: number;

  type: string;

  lastModified: number;

  fileKey?: string;

  /** File content without the `data:` prefix, set when the element stores files as base64. */
  base64?: string;

  raw?: Record<string, unknown>;
}

/**
 * Where an uploaded file ends up. `base64` keeps the content in the form value, `server`
 * sends it to the upload data source and keeps only the key the server returns.
 */
export type FileUploadStorageMode = 'base64' | 'server';
