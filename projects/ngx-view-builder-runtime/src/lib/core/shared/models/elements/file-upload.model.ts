import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { DataService } from '../../services/data.service';
import { ElementBaseModel } from '../structure/element-base.model';
import { FileUploadStorageMode, IUploadedFileMeta } from './file-upload.types';

export type { FileUploadStorageMode, IUploadedFileMeta } from './file-upload.types';

export class FileUploadModel extends ElementBaseModel {
  multiple = false;

  accept = '';

  maxFiles = 5;

  maxFileSizeMb = 0;

  showPreview = true;

  displayMode: 'compact' | 'modern' | 'grid' = 'modern';

  dropzoneText = 'Drop files here or click to upload';

  /**
   * `base64` (default) stores each file's content in the value; `server` uploads it through
   * `uploadDataSourceName` and stores the returned `fileKey` instead.
   */
  storageMode: FileUploadStorageMode = 'base64';

  uploadDataSourceName = '';

  downloadDataSourceName = '';

  deleteDataSourceName = '';

  fileKeyField = 'key';

  fileNameField = 'name';

  fileTypeField = 'contentType';

  fileSizeField = 'size';

  uploadFormFieldName = 'file';

  @IgnoreInJson()
  dataService: DataService;

  constructor(data?: Partial<FileUploadModel>, dataService?: DataService) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    this.dataService = dataService as DataService;
    this.multiple = Boolean(this.multiple);
    this.showPreview = Boolean(this.showPreview);
    const normalizedDisplayMode = String(this.displayMode ?? 'modern')
      .trim()
      .toLowerCase();
    this.displayMode =
      normalizedDisplayMode === 'compact' || normalizedDisplayMode === 'grid'
        ? normalizedDisplayMode
        : 'modern';
    const parsedMaxFiles = Number(this.maxFiles);
    this.maxFiles =
      Number.isFinite(parsedMaxFiles) && parsedMaxFiles > 0 ? Math.floor(parsedMaxFiles) : 5;
    const parsedMaxFileSizeMb = Number(this.maxFileSizeMb);
    this.maxFileSizeMb =
      Number.isFinite(parsedMaxFileSizeMb) && parsedMaxFileSizeMb > 0 ? parsedMaxFileSizeMb : 0;
    this.uploadDataSourceName = String(this.uploadDataSourceName ?? '').trim();
    this.downloadDataSourceName = String(this.downloadDataSourceName ?? '').trim();
    this.deleteDataSourceName = String(this.deleteDataSourceName ?? '').trim();
    this.storageMode = FileUploadModel.resolveStorageMode(
      data?.storageMode,
      this.uploadDataSourceName,
    );
    this.fileKeyField = this.normalizeFieldName(this.fileKeyField, 'key');
    this.fileNameField = this.normalizeFieldName(this.fileNameField, 'name');
    this.fileTypeField = this.normalizeFieldName(this.fileTypeField, 'contentType');
    this.fileSizeField = this.normalizeFieldName(this.fileSizeField, 'size');
    this.uploadFormFieldName = this.normalizeFieldName(this.uploadFormFieldName, 'file');
  }

  /**
   * Views saved before `storageMode` existed uploaded whenever an upload source was set, so
   * a missing mode with a source keeps meaning `server`.
   */
  static resolveStorageMode(value: unknown, uploadDataSourceName: unknown): FileUploadStorageMode {
    const normalized = String(value ?? '').trim().toLowerCase();
    if (normalized === 'server' || normalized === 'base64') {
      return normalized;
    }
    return String(uploadDataSourceName ?? '').trim() ? 'server' : 'base64';
  }

  @IgnoreInJson()
  setFiles(files: IUploadedFileMeta[]): void {
    if (
      this.disabled ||
      this.readOnly ||
      Boolean((this as Record<string, unknown>)['__pfInteractionLocked'])
    ) {
      return;
    }
    const normalizedFiles = Array.isArray(files) ? files : [];
    const serializedFiles = normalizedFiles.map((file) => this.serializeFileMeta(file));
    const value = this.multiple ? serializedFiles : (serializedFiles[0] ?? null);
    if (!normalizedFiles.length) {
      const oldValue = this.value;
      this.value = this.multiple ? [] : null;
      this.dataService?.onClearValue.fire({
        dataPath: this.dataPath,
        sender: this,
        oldValue,
        trigger: 'change',
      });
      return;
    }
    this.dataService?.onValueChanging.fire({
      dataPath: this.dataPath,
      newValue: value,
      oldValue: this.value,
      sender: this,
      trigger: 'change',
    });
    this.value = value;
  }

  /**
   * Every file is stored in the same shape whatever the storage mode:
   * `{ name, size, type, lastModified, contentType }`, plus `base64` when the content is kept
   * in the form, or `fileKey` when the server holds it.
   */
  private serializeFileMeta(file: IUploadedFileMeta): Record<string, unknown> {
    const name = String(file?.name ?? '').trim();
    const type = String(file?.type ?? '').trim();
    const sizeRaw = Number(file?.size ?? 0);
    const size = Number.isFinite(sizeRaw) && sizeRaw >= 0 ? sizeRaw : 0;
    const lastModifiedRaw = Number(file?.lastModified ?? 0);
    const lastModified =
      Number.isFinite(lastModifiedRaw) && lastModifiedRaw >= 0 ? lastModifiedRaw : 0;
    const payload: Record<string, unknown> = {
      name,
      size,
      type,
      lastModified,
      [this.fileNameField]: name,
      [this.fileTypeField]: type,
      [this.fileSizeField]: size,
    };
    const base64 = String(file?.base64 ?? '').trim();
    if (base64) {
      payload['base64'] = base64;
    }
    const key = String(file?.fileKey ?? '').trim();
    if (key) {
      payload['fileKey'] = key;
    }
    return payload;
  }

  private normalizeFieldName(value: unknown, fallback: string): string {
    const normalized = String(value ?? '').trim();
    return normalized || fallback;
  }
}
