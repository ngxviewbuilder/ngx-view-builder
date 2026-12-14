import { HttpResponse } from '@angular/common/http';
import { NgClass } from '@angular/common';
import { SafeResourceUrl, DomSanitizer } from '@angular/platform-browser';
import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  inject,
  input,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { get } from 'lodash-es';
import { firstValueFrom } from 'rxjs';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { FileUploadModel, IUploadedFileMeta } from '../../models/elements/file-upload.model';
import { DataSourceModel } from '../../models/structure/data-source.model';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';
import { DataService } from '../../services/data.service';
import { DataSourceService } from '../../services/data-source.service';
import { ElementActionService } from '../../services/element-action.service';
import { EventService } from '../../services/event.service';
import { NgxViewBuilderApiService } from '../../services/ngx-view-builder-api.service';
import { MarkupSecurityService } from '../../services/markup-security.service';

import { createElementTestId } from '../../utils/element-test-id';
type FileEntryStatus = 'ready' | 'pending' | 'error';
type FilePreviewKind = 'image' | 'pdf';

interface IFilePreviewEntry {
  id: string;

  meta: IUploadedFileMeta;

  iconName: string;

  status: FileEntryStatus;

  localFile: File | null;

  errorMessage: string;
}

interface IResolvedFileResource {
  fileName: string;

  contentType: string;

  sourceUrl: string;

  revokeOnDispose: boolean;
}

@Component({
  selector: 'file-upload-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ElementWrapper, NgClass, DynamicTextPipe, UiTranslatePipe],
  templateUrl: './file-upload-element.html',
  styleUrl: './file-upload-element.scss',
})
export class FileUploadElement implements OnInit, OnDestroy {
  model = input.required<FileUploadModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-file-upload', 'file-upload');

  @ViewChild('fileInput')
  fileInput?: ElementRef<HTMLInputElement>;

  isDragOver = signal<boolean>(false);

  requestInFlight = signal<boolean>(false);

  previewItems = signal<IFilePreviewEntry[]>([]);

  previewOpen = signal<boolean>(false);

  previewUrl = signal<string>('');

  previewKind = signal<FilePreviewKind | null>(null);

  previewName = signal<string>('');

  previewFrameUrl = signal<SafeResourceUrl | null>(null);

  private elementActionService = inject(ElementActionService);

  private dataSourceService = inject(DataSourceService);

  private dataService = inject(DataService);

  private eventService = inject(EventService);

  private ngxViewBuilderApiService = inject(NgxViewBuilderApiService);

  private cdr = inject(ChangeDetectorRef);

  private sanitizer = inject(DomSanitizer);

  private markupSecurityService = inject(MarkupSecurityService);

  private previewObjectUrl: string | null = null;

  private activePreviewResource: IResolvedFileResource | null = null;

  private readonly onPropertyChangedHandler = (event: any): void => {
    const dataPath = String(this.model()?.dataPath ?? '').trim();
    if (!dataPath) {
      return;
    }
    const changedPath = String(event?.payload?.elementNameOrPath ?? '').trim();
    if (changedPath !== dataPath) {
      return;
    }
    this.cdr.markForCheck();
  };

  ngOnInit(): void {
    this.syncPreviewFromModelValue();
    this.eventService.afterPropertyChanged.add(this.onPropertyChangedHandler);
  }

  ngOnDestroy(): void {
    this.closePreview();
    this.eventService.afterPropertyChanged.remove(this.onPropertyChangedHandler);
  }

  openPicker(): void {
    if (this.isInteractionLocked()) {
      return;
    }

    this.fileInput?.nativeElement.click();
  }

  onFileInputChange(event: Event): void {
    if (this.isInteractionLocked()) {
      return;
    }

    const target = event.target as HTMLInputElement | null;
    const files = target?.files ? Array.from(target.files) : [];
    void this.applyFiles(files);

    if (target) {
      target.value = '';
    }
  }

  onDragOver(event: DragEvent): void {
    if (this.isInteractionLocked()) {
      return;
    }

    event.preventDefault();
    this.isDragOver.set(true);
  }

  onDragLeave(event: DragEvent): void {
    if (this.isInteractionLocked()) {
      return;
    }

    event.preventDefault();
    this.isDragOver.set(false);
  }

  onDrop(event: DragEvent): void {
    if (this.isInteractionLocked()) {
      return;
    }

    event.preventDefault();
    this.isDragOver.set(false);

    const files = event.dataTransfer?.files ? Array.from(event.dataTransfer.files) : [];
    void this.applyFiles(files);
  }

  onEntryActivate(entry: IFilePreviewEntry, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();

    if (this.canPreviewEntry(entry)) {
      void this.previewFileAsync(entry);
      return;
    }

    if (this.canDownload(entry)) {
      void this.downloadFileAsync(entry);
    }
  }

  removeFile(index: number, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();

    if (this.isInteractionLocked()) {
      return;
    }

    void this.removeFileAsync(index);
  }

  downloadFile(entry: IFilePreviewEntry, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();

    if (this.isInteractionLocked()) {
      return;
    }

    void this.downloadFileAsync(entry);
  }

  previewFile(entry: IFilePreviewEntry, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();

    if (this.isInteractionLocked()) {
      return;
    }

    void this.previewFileAsync(entry);
  }

  clearFiles(event?: MouseEvent): void {
    event?.preventDefault();
    event?.stopPropagation();

    if (this.isInteractionLocked()) {
      return;
    }

    this.closePreview();
    this.previewItems.set([]);
    this.model().setFiles([]);
    this.emitChangeActions();
  }

  closePreview(event?: MouseEvent): void {
    event?.preventDefault();
    event?.stopPropagation();

    this.previewOpen.set(false);
    this.previewUrl.set('');
    this.previewKind.set(null);
    this.previewName.set('');
    this.previewFrameUrl.set(null);
    this.activePreviewResource = null;

    if (this.previewObjectUrl) {
      URL.revokeObjectURL(this.previewObjectUrl);
      this.previewObjectUrl = null;
    }
  }

  formatSize(bytes: number): string {
    const size = Number(bytes);

    if (!Number.isFinite(size) || size < 0) {
      return '0 B';
    }

    if (size < 1024) {
      return `${size} B`;
    }

    if (size < 1024 * 1024) {
      return `${(size / 1024).toFixed(1)} KB`;
    }

    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }

  resolveDisplayMode(): 'compact' | 'modern' | 'grid' {
    const normalized = String(this.model().displayMode ?? 'modern')
      .trim()
      .toLowerCase();
    if (normalized === 'compact' || normalized === 'grid') {
      return normalized;
    }
    return 'modern';
  }

  resolveStatusText(entry: IFilePreviewEntry): string {
    if (entry.status === 'pending') {
      return this.isBase64Mode() ? 'Reading file...' : 'Uploading...';
    }
    if (entry.status === 'error') {
      return entry.errorMessage || 'Upload failed';
    }
    return '';
  }

  canOpenEntry(entry: IFilePreviewEntry): boolean {
    return this.canPreviewEntry(entry) || this.canDownload(entry);
  }

  canDownload(entry: IFilePreviewEntry): boolean {
    if (entry.localFile || entry.meta.base64) {
      return true;
    }

    const sourceName = String(this.model().downloadDataSourceName ?? '').trim();
    if (!sourceName) {
      return false;
    }

    return Boolean(this.resolveMetaKey(entry.meta));
  }

  canPreviewEntry(entry: IFilePreviewEntry): boolean {
    if (!this.model().showPreview) {
      return false;
    }

    return this.resolvePreviewKind(entry.meta) !== null && this.canDownload(entry);
  }

  private async applyFiles(files: File[]): Promise<void> {
    if (this.isInteractionLocked()) {
      return;
    }

    const isMultiple = Boolean(this.model().multiple);
    const existingEntries = isMultiple ? [...this.previewItems()] : [];
    const normalizedFiles = this.normalizeFiles(files, existingEntries.length);

    if (normalizedFiles.length === 0) {
      return;
    }

    const nextEntries = isMultiple ? [...existingEntries] : [];
    const requiresEncoding = this.isBase64Mode();
    const requiresUpload =
      !requiresEncoding && String(this.model().uploadDataSourceName ?? '').trim().length > 0;
    const optimisticEntries = normalizedFiles.map((file, index) =>
      this.createPreviewEntry(
        this.createLocalMeta(file),
        file,
        requiresUpload || requiresEncoding ? 'pending' : 'ready',
        '',
        `${Date.now()}-${index}-${file.name}`,
      ),
    );

    nextEntries.push(...optimisticEntries);
    this.commitPreviewEntries(nextEntries);
    this.emitChangeActions();

    this.ngxViewBuilderApiService.notifyFileUploadFilesAdded({
      elementName: this.model().name,

      elementDataPath: this.model().dataPath,

      element: this.model(),

      files: nextEntries.map((entry) => entry.meta),

      addedFiles: optimisticEntries.map((entry) => entry.meta),
    });

    if (requiresEncoding) {
      await this.encodeEntries(optimisticEntries);
      return;
    }

    if (!requiresUpload) {
      return;
    }

    this.requestInFlight.set(true);
    let shouldEmitFollowUpChange = false;

    try {
      for (const entry of optimisticEntries) {
        const localFile = entry.localFile;
        if (!localFile) {
          continue;
        }

        try {
          const uploadedMeta = await this.uploadFileIfNeeded(localFile);
          const changed = this.updatePreviewEntry(entry.id, (current) => ({
            ...current,
            meta: uploadedMeta,
            iconName: this.resolveFileTypeIcon(uploadedMeta),
            status: 'ready',
            errorMessage: '',
          }));
          shouldEmitFollowUpChange = shouldEmitFollowUpChange || changed;
        } catch {
          const changed = this.updatePreviewEntry(entry.id, (current) => ({
            ...current,
            status: 'error',
            errorMessage: 'Upload failed',
          }));
          shouldEmitFollowUpChange = shouldEmitFollowUpChange || changed;
        }
      }
    } finally {
      this.requestInFlight.set(false);
    }

    if (shouldEmitFollowUpChange) {
      this.emitChangeActions();
    }
  }

  /** Reads each new file into its meta as base64, so the content travels with the value. */
  private async encodeEntries(entries: IFilePreviewEntry[]): Promise<void> {
    let changedAny = false;
    for (const entry of entries) {
      const localFile = entry.localFile;
      if (!localFile) {
        continue;
      }
      try {
        const base64 = await this.readFileAsBase64(localFile);
        changedAny =
          this.updatePreviewEntry(entry.id, (current) => ({
            ...current,
            meta: { ...current.meta, base64 },
            status: 'ready',
            errorMessage: '',
          })) || changedAny;
      } catch {
        changedAny =
          this.updatePreviewEntry(entry.id, (current) => ({
            ...current,
            status: 'error',
            errorMessage: 'Could not read the file',
          })) || changedAny;
      }
    }
    if (changedAny) {
      this.emitChangeActions();
    }
  }

  private readFileAsBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result ?? '');
        const commaIndex = result.indexOf(',');
        resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
      };
      reader.onerror = () => reject(reader.error ?? new Error('Could not read the file.'));
      reader.readAsDataURL(file);
    });
  }

  private isBase64Mode(): boolean {
    return this.model().storageMode !== 'server';
  }

  private async removeFileAsync(index: number): Promise<void> {
    const nextEntries = [...this.previewItems()];

    if (index < 0 || index >= nextEntries.length) {
      return;
    }

    const removedEntry = nextEntries[index];
    const key = this.resolveMetaKey(removedEntry.meta);
    const deleteSourceName = String(this.model().deleteDataSourceName ?? '').trim();

    if (deleteSourceName && key) {
      const deleted = await this.deleteFileFromServer(removedEntry.meta, deleteSourceName, key);
      if (!deleted) {
        return;
      }
    }

    nextEntries.splice(index, 1);
    this.previewItems.set(nextEntries);
    this.model().setFiles(nextEntries.map((entry) => entry.meta));

    if (this.previewOpen() && this.previewName() === this.resolveMetaName(removedEntry.meta)) {
      this.closePreview();
    }

    this.emitChangeActions();

    this.ngxViewBuilderApiService.notifyFileUploadFileRemoved({
      elementName: this.model().name,

      elementDataPath: this.model().dataPath,

      element: this.model(),

      files: nextEntries.map((entry) => entry.meta),

      removedFile: removedEntry.meta,

      removedIndex: index,
    });
  }

  private async downloadFileAsync(entry: IFilePreviewEntry): Promise<void> {
    const resource = await this.resolveEntryResource(entry);
    if (!resource) {
      return;
    }

    this.downloadResource(resource);
  }

  private async previewFileAsync(entry: IFilePreviewEntry): Promise<void> {
    const previewKind = this.resolvePreviewKind(entry.meta);
    if (!this.model().showPreview || !previewKind) {
      await this.downloadFileAsync(entry);
      return;
    }

    const resource = await this.resolveEntryResource(entry);
    if (!resource) {
      return;
    }

    this.openPreview(previewKind, resource);
  }

  private async resolveEntryResource(
    entry: IFilePreviewEntry,
  ): Promise<IResolvedFileResource | null> {
    const fileKey = this.resolveMetaKey(entry.meta);

    if (fileKey) {
      const remoteResource = await this.fetchRemoteEntryResource(entry, fileKey);
      if (remoteResource) {
        return remoteResource;
      }
    }

    if (entry.localFile) {
      return this.createResourceFromBlob(
        entry.localFile,
        this.resolveMetaName(entry.meta),
        this.resolveMetaType(entry.meta) || entry.localFile.type,
      );
    }

    if (entry.meta.base64) {
      const blob = this.decodeBase64(entry.meta.base64, this.resolveMetaType(entry.meta));
      if (blob) {
        return this.createResourceFromBlob(
          blob,
          this.resolveMetaName(entry.meta),
          this.resolveMetaType(entry.meta),
        );
      }
    }

    // Fallback: resolve url / base64 stored directly in the raw server response.
    // Covers cases where the upload endpoint returns a hosted link or base64 payload
    // and no separate downloadDataSourceName is configured.
    if (entry.meta.raw) {
      const rawResource = await this.resolveResourceFromUnknown(
        entry.meta.raw,
        this.resolveMetaName(entry.meta),
        this.resolveMetaType(entry.meta),
      );
      if (rawResource) {
        return rawResource;
      }
    }

    return null;
  }

  private async fetchRemoteEntryResource(
    entry: IFilePreviewEntry,
    fileKey: string,
  ): Promise<IResolvedFileResource | null> {
    const sourceName = String(this.model().downloadDataSourceName ?? '').trim();
    if (!sourceName) {
      return null;
    }

    const source = this.dataSourceService.getSource(sourceName);
    if (!source) {
      return null;
    }

    const runtimeContext = this.buildRuntimeContext(
      entry.meta,
      fileKey,
      entry.localFile ?? undefined,
    );
    const method = this.resolveSourceMethod(source, 'GET');
    const url = this.resolveSourceUrl(source, runtimeContext);

    if (!url) {
      return null;
    }

    this.requestInFlight.set(true);

    try {
      const payload =
        method === 'GET'
          ? undefined
          : this.resolveSourcePayload(source, runtimeContext, {
              [this.model().fileKeyField]: fileKey,
            });

      const response = (await firstValueFrom(
        this.dataSourceService.request(method, url, payload, {
          responseType: 'blob',
          observeResponse: true,
        }),
      )) as HttpResponse<Blob>;

      return await this.resolveHttpDownloadResponse(
        response,
        this.resolveMetaName(entry.meta),
        this.resolveMetaType(entry.meta),
      );
    } catch {
      return null;
    } finally {
      this.requestInFlight.set(false);
    }
  }

  private async uploadFileIfNeeded(file: File): Promise<IUploadedFileMeta> {
    const sourceName = String(this.model().uploadDataSourceName ?? '').trim();
    if (!sourceName) {
      return this.createLocalMeta(file);
    }

    const source = this.dataSourceService.getSource(sourceName);
    if (!source) {
      return this.createLocalMeta(file);
    }

    const runtimeContext = this.buildRuntimeContext(this.createLocalMeta(file), undefined, file);
    const method = this.resolveSourceMethod(source, 'POST');
    const url = this.resolveSourceUrl(source, runtimeContext);

    if (!url) {
      return this.createLocalMeta(file);
    }

    const formData = new FormData();
    const fieldName = String(this.model().uploadFormFieldName ?? 'file').trim() || 'file';
    formData.append(fieldName, file, file.name);

    const response = await firstValueFrom(this.dataSourceService.request(method, url, formData));
    const record = this.extractFirstRecord(response);

    if (record) {
      return this.createMetaFromRecord(record, file);
    }

    return this.createLocalMeta(file);
  }

  private async deleteFileFromServer(
    meta: IUploadedFileMeta,
    sourceName: string,
    fileKey: string,
  ): Promise<boolean> {
    const source = this.dataSourceService.getSource(sourceName);
    if (!source) {
      return false;
    }

    const runtimeContext = this.buildRuntimeContext(meta, fileKey);
    const method = this.resolveSourceMethod(source, 'DELETE');
    const url = this.resolveSourceUrl(source, runtimeContext);

    if (!url) {
      return false;
    }

    const payload =
      method === 'GET'
        ? undefined
        : this.resolveSourcePayload(source, runtimeContext, {
            [this.model().fileKeyField]: fileKey,
            fileKey,
            filKey: fileKey,
            key: fileKey,
            fil_key: fileKey,
            id: fileKey,
            fileId: fileKey,
            uuid: fileKey,
          });

    this.requestInFlight.set(true);

    try {
      await firstValueFrom(this.dataSourceService.request(method, url, payload));
      return true;
    } catch {
      return false;
    } finally {
      this.requestInFlight.set(false);
    }
  }

  private normalizeFiles(files: File[], currentFileCount = 0): File[] {
    if (!Array.isArray(files) || files.length === 0) {
      return [];
    }

    const maxFilesRaw = Number(this.model()?.maxFiles ?? 1);
    const maxFiles = Number.isFinite(maxFilesRaw) && maxFilesRaw > 0 ? Math.floor(maxFilesRaw) : 1;

    if (!this.model().multiple) {
      return this.filterByMaxFileSize([files[0]]);
    }

    const safeCurrentCount = Math.max(0, Math.floor(Number(currentFileCount) || 0));
    const availableSlots = Math.max(0, maxFiles - safeCurrentCount);

    if (availableSlots <= 0) {
      return [];
    }

    return this.filterByMaxFileSize(files).slice(0, availableSlots);
  }

  private filterByMaxFileSize(files: File[]): File[] {
    const maxSizeMb = Number((this.model() as unknown as Record<string, unknown>)['maxFileSizeMb']);
    if (!Number.isFinite(maxSizeMb) || maxSizeMb <= 0) {
      return files;
    }

    const maxBytes = maxSizeMb * 1024 * 1024;
    return files.filter((file) => Number(file?.size ?? 0) <= maxBytes);
  }

  private commitPreviewEntries(entries: IFilePreviewEntry[]): void {
    const nextEntries = [...entries];
    this.previewItems.set(nextEntries);
    this.model().setFiles(nextEntries.map((entry) => entry.meta));
  }

  private updatePreviewEntry(
    entryId: string,
    updater: (entry: IFilePreviewEntry) => IFilePreviewEntry,
  ): boolean {
    let changed = false;
    const nextEntries = this.previewItems().map((entry) => {
      if (entry.id !== entryId) {
        return entry;
      }
      changed = true;
      return updater(entry);
    });

    if (!changed) {
      return false;
    }

    this.commitPreviewEntries(nextEntries);
    return true;
  }

  private syncPreviewFromModelValue(): void {
    const records = this.extractRecords(this.model().value);

    if (records.length === 0) {
      this.previewItems.set([]);
      return;
    }

    this.previewItems.set(
      records.map((record, index) =>
        this.createPreviewEntry(
          this.createMetaFromRecord(record),
          null,
          'ready',
          '',
          `saved-${index}`,
        ),
      ),
    );
  }

  private createPreviewEntry(
    meta: IUploadedFileMeta,
    localFile: File | null,
    status: FileEntryStatus,
    errorMessage: string,
    id: string,
  ): IFilePreviewEntry {
    return {
      id,
      meta,
      iconName: this.resolveFileTypeIcon(meta),
      status,
      localFile,
      errorMessage,
    };
  }

  private createLocalMeta(file: File): IUploadedFileMeta {
    return {
      name: file.name,
      size: file.size,
      type: file.type,
      lastModified: file.lastModified,
    };
  }

  private createMetaFromRecord(
    record: Record<string, unknown>,
    fallbackFile?: File,
  ): IUploadedFileMeta {
    const name =
      this.readRecordString(record, [this.model().fileNameField, 'name', 'fileName', 'fil_name']) ||
      fallbackFile?.name ||
      'file';

    const type =
      this.readRecordString(record, [
        this.model().fileTypeField,
        'type',
        'contentType',
        'mimeType',
        'fil_content_type',
      ]) ||
      fallbackFile?.type ||
      '';

    const size =
      this.readRecordNumber(record, [this.model().fileSizeField, 'size', 'fil_size']) ??
      Number(fallbackFile?.size ?? 0);

    const key =
      this.readRecordString(record, [
        this.model().fileKeyField,
        'fileKey',
        'filKey',
        'key',
        'fil_key',
        'id',
        'fileId',
        'uuid',
      ]) || undefined;

    const lastModified =
      this.readRecordNumber(record, ['lastModified']) ?? Number(fallbackFile?.lastModified ?? 0);

    const base64 = typeof record['base64'] === 'string' ? record['base64'].trim() : '';

    return {
      name,
      type,
      size: Number.isFinite(size) && size >= 0 ? size : 0,
      lastModified: Number.isFinite(lastModified) && lastModified >= 0 ? lastModified : 0,
      fileKey: key,
      ...(base64 ? { base64 } : {}),
      raw: { ...record },
    };
  }

  private resolveFileTypeIcon(meta: IUploadedFileMeta): string {
    const mimeType = String(meta?.type ?? '')
      .trim()
      .toLowerCase();
    const extension = this.resolveFileExtension(meta?.name);

    if (
      mimeType.startsWith('image/') ||
      ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg'].includes(extension)
    ) {
      return 'image';
    }

    if (mimeType.includes('pdf') || extension === 'pdf') {
      return 'picture_as_pdf';
    }

    if (
      mimeType.includes('spreadsheet') ||
      mimeType.includes('excel') ||
      mimeType.includes('csv') ||
      ['csv', 'xls', 'xlsx', 'ods'].includes(extension)
    ) {
      return 'table_view';
    }

    if (
      mimeType.includes('word') ||
      mimeType.includes('opendocument.text') ||
      ['doc', 'docx', 'rtf', 'odt'].includes(extension)
    ) {
      return 'draft';
    }

    if (mimeType.startsWith('video/') || ['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(extension)) {
      return 'smart_display';
    }

    if (
      mimeType.includes('html') ||
      mimeType.includes('xml') ||
      mimeType.includes('json') ||
      mimeType.includes('javascript') ||
      mimeType.includes('typescript') ||
      mimeType.includes('css') ||
      mimeType.includes('text/') ||
      ['txt', 'json', 'xml', 'html', 'htm', 'js', 'ts', 'css', 'md', 'yml', 'yaml'].includes(
        extension,
      )
    ) {
      return 'html';
    }

    if (
      mimeType.includes('zip') ||
      mimeType.includes('compressed') ||
      ['zip', 'rar', '7z', 'tar', 'gz'].includes(extension)
    ) {
      return 'extension';
    }

    return 'description';
  }

  private resolvePreviewKind(meta: IUploadedFileMeta): FilePreviewKind | null {
    const mimeType = String(meta?.type ?? '')
      .trim()
      .toLowerCase();
    const extension = this.resolveFileExtension(meta?.name);

    if (
      mimeType.startsWith('image/') ||
      ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg'].includes(extension)
    ) {
      return 'image';
    }

    if (mimeType.includes('pdf') || extension === 'pdf') {
      return 'pdf';
    }

    return null;
  }

  private resolveFileExtension(fileName: string | undefined): string {
    const normalizedName = String(fileName ?? '')
      .trim()
      .toLowerCase();

    if (!normalizedName) {
      return '';
    }

    const dotIndex = normalizedName.lastIndexOf('.');

    if (dotIndex < 0 || dotIndex === normalizedName.length - 1) {
      return '';
    }

    return normalizedName.slice(dotIndex + 1);
  }

  private resolveMetaKey(meta: IUploadedFileMeta): string {
    const explicit = String(meta?.fileKey ?? '').trim();

    if (explicit) {
      return explicit;
    }

    if (!meta?.raw || typeof meta.raw !== 'object') {
      return '';
    }

    return this.readRecordString(meta.raw, [
      this.model().fileKeyField,
      'fileKey',
      'filKey',
      'key',
      'fil_key',
      'id',
      'fileId',
      'uuid',
    ]);
  }

  private resolveMetaName(meta: IUploadedFileMeta): string {
    return String(meta?.name ?? '').trim() || 'file';
  }

  private resolveMetaType(meta: IUploadedFileMeta): string {
    return String(meta?.type ?? '').trim() || 'application/octet-stream';
  }

  private buildRuntimeContext(
    meta: IUploadedFileMeta,
    fileKey?: string,
    file?: File,
  ): Record<string, unknown> {
    const runtimeContext: Record<string, unknown> = {
      value: this.model().value,
      files: this.model().value,
      file,
      fileMeta: meta?.raw ?? meta,
      fileRow: meta?.raw ?? meta,
      fileName: this.resolveMetaName(meta),
      fileType: this.resolveMetaType(meta),
      fileSize: Number(meta?.size ?? 0),
      item: meta?.raw ?? meta,
      row: meta?.raw ?? meta,
    };

    if (fileKey) {
      runtimeContext[this.model().fileKeyField] = fileKey;
      runtimeContext['fileKey'] = fileKey;
      runtimeContext['filKey'] = fileKey;
      runtimeContext['fil_key'] = fileKey;
      runtimeContext['key'] = fileKey;
      runtimeContext['id'] = fileKey;
      runtimeContext['fileId'] = fileKey;
      runtimeContext['uuid'] = fileKey;
    }

    const elementName = String(this.model().name ?? '').trim();
    if (elementName) {
      runtimeContext[elementName] = this.model().value;
    }

    return runtimeContext;
  }

  private resolveSourceMethod(source: DataSourceModel, fallback: string): string {
    const method = String(source?.params?.['method'] ?? fallback)
      .trim()
      .toUpperCase();

    return method || fallback;
  }

  private resolveSourceUrl(
    source: DataSourceModel,
    runtimeContext: Record<string, unknown>,
  ): string {
    const template = String(source?.params?.['url'] ?? '').trim();

    if (!template) {
      return '';
    }

    return template.replace(/\{([^}]+)\}/g, (_: string, token: string) => {
      const value = this.resolveContextValue(String(token ?? '').trim(), runtimeContext);
      return encodeURIComponent(this.serializeForUrl(value));
    });
  }

  private resolveSourcePayload(
    source: DataSourceModel,
    runtimeContext: Record<string, unknown>,
    fallback: unknown,
  ): unknown {
    const rawPayload = source?.params?.['body'] ?? source?.params?.['payload'];

    if (rawPayload === null || rawPayload === undefined) {
      return fallback;
    }

    const normalized = this.normalizePayloadTemplate(rawPayload);

    if (normalized === undefined) {
      return fallback;
    }

    return this.replacePayloadPlaceholders(normalized, runtimeContext);
  }

  private normalizePayloadTemplate(value: unknown): unknown {
    if (typeof value !== 'string') {
      return value;
    }

    const trimmed = value.trim();

    if (!trimmed) {
      return undefined;
    }

    if (/^\{[^{}]+\}$/.test(trimmed)) {
      return trimmed;
    }

    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
      return value;
    }

    try {
      return JSON.parse(trimmed);
    } catch {
      return value;
    }
  }

  private replacePayloadPlaceholders(
    value: unknown,
    runtimeContext: Record<string, unknown>,
  ): unknown {
    if (typeof value === 'string') {
      const exactMatch = value.match(/^\{([^}]+)\}$/);

      if (exactMatch) {
        const token = String(exactMatch[1] ?? '').trim();
        return this.resolveContextValue(token, runtimeContext);
      }

      return value.replace(/\{([^}]+)\}/g, (_: string, token: string) => {
        const tokenValue = this.resolveContextValue(String(token ?? '').trim(), runtimeContext);
        return this.serializeForUrl(tokenValue);
      });
    }

    if (Array.isArray(value)) {
      return value.map((item) => this.replacePayloadPlaceholders(item, runtimeContext));
    }

    if (value && typeof value === 'object') {
      const source = value as Record<string, unknown>;
      const nextValue: Record<string, unknown> = {};

      Object.keys(source).forEach((key) => {
        nextValue[key] = this.replacePayloadPlaceholders(source[key], runtimeContext);
      });

      return nextValue;
    }

    return value;
  }

  private resolveContextValue(path: string, runtimeContext: Record<string, unknown>): unknown {
    const normalizedPath = String(path ?? '')
      .trim()
      .replace(/^\{/, '')
      .replace(/\}$/, '');

    if (!normalizedPath) {
      return undefined;
    }

    const runtimeValue = get(runtimeContext, normalizedPath);

    if (runtimeValue !== undefined) {
      return runtimeValue;
    }

    return this.dataService.getValue(normalizedPath);
  }

  private serializeForUrl(value: unknown): string {
    if (Array.isArray(value)) {
      return value.length > 0 ? String(value[0] ?? '') : '';
    }

    if (value === null || value === undefined) {
      return '';
    }

    return String(value);
  }

  private extractFirstRecord(value: unknown): Record<string, unknown> | null {
    const records = this.extractRecords(value);
    return records.length > 0 ? records[0] : null;
  }

  private extractRecords(value: unknown, depth = 0): Record<string, unknown>[] {
    if (depth > 4 || value === null || value === undefined) {
      return [];
    }

    if (Array.isArray(value)) {
      return value
        .filter((entry) => entry && typeof entry === 'object' && !Array.isArray(entry))
        .map((entry) => entry as Record<string, unknown>);
    }

    if (!value || typeof value !== 'object') {
      return [];
    }

    const record = value as Record<string, unknown>;
    const keys = Object.keys(record);
    const numericKeys = keys.filter((key) => /^\d+$/.test(key));

    if (numericKeys.length > 0) {
      return numericKeys
        .sort((a, b) => Number(a) - Number(b))
        .map((key) => record[key])
        .filter((entry) => entry && typeof entry === 'object' && !Array.isArray(entry))
        .map((entry) => entry as Record<string, unknown>);
    }

    for (const nestedKey of ['data', 'items', 'rows', 'result', 'value']) {
      if (record[nestedKey] === undefined) {
        continue;
      }

      const nested = this.extractRecords(record[nestedKey], depth + 1);
      if (nested.length > 0) {
        return nested;
      }
    }

    return [record];
  }

  private readRecordString(record: Record<string, unknown>, keys: string[]): string {
    for (const key of keys) {
      const normalizedKey = String(key ?? '').trim();
      if (!normalizedKey) {
        continue;
      }

      const raw = record[normalizedKey];
      if (raw === null || raw === undefined) {
        continue;
      }

      const text = String(raw).trim();
      if (text) {
        return text;
      }
    }

    return '';
  }

  private readRecordNumber(record: Record<string, unknown>, keys: string[]): number | null {
    for (const key of keys) {
      const normalizedKey = String(key ?? '').trim();
      if (!normalizedKey) {
        continue;
      }

      const raw = record[normalizedKey];
      if (raw === null || raw === undefined || raw === '') {
        continue;
      }

      const number = Number(raw);
      if (Number.isFinite(number)) {
        return number;
      }
    }

    return null;
  }

  private async resolveHttpDownloadResponse(
    response: HttpResponse<Blob>,
    fallbackName: string,
    fallbackType: string,
  ): Promise<IResolvedFileResource | null> {
    const body = response.body;

    if (!(body instanceof Blob)) {
      return null;
    }

    const headerContentType = response.headers.get('content-type');
    const disposition = response.headers.get('content-disposition');
    const contentType = String(
      headerContentType || body.type || fallbackType || 'application/octet-stream',
    );
    const fileName = this.parseContentDispositionFileName(disposition) || fallbackName || 'file';

    if (this.shouldUseBlobAsFile(contentType, disposition)) {
      return this.createResourceFromBlob(body, fileName, contentType);
    }

    const text = await body.text();
    const structuredPayload = this.parseStructuredDownloadPayload(text);
    const resolved = await this.resolveResourceFromUnknown(
      structuredPayload,
      fileName,
      contentType,
    );

    if (resolved) {
      return resolved;
    }

    return this.createResourceFromBlob(body, fileName, contentType);
  }

  private shouldUseBlobAsFile(contentType: string, disposition: string | null): boolean {
    const normalizedType = String(contentType ?? '')
      .trim()
      .toLowerCase();
    const normalizedDisposition = String(disposition ?? '')
      .trim()
      .toLowerCase();

    if (normalizedDisposition.includes('attachment')) {
      return true;
    }

    if (!normalizedType) {
      return true;
    }

    if (
      normalizedType.startsWith('image/') ||
      normalizedType.includes('pdf') ||
      normalizedType.includes('octet-stream') ||
      normalizedType.includes('zip') ||
      normalizedType.includes('excel') ||
      normalizedType.includes('spreadsheet') ||
      normalizedType.includes('msword') ||
      normalizedType.includes('officedocument')
    ) {
      return true;
    }

    return !(
      normalizedType.includes('json') ||
      normalizedType.startsWith('text/') ||
      normalizedType.includes('javascript') ||
      normalizedType.includes('xml')
    );
  }

  private parseStructuredDownloadPayload(value: string): unknown {
    const text = String(value ?? '').trim();

    if (!text) {
      return null;
    }

    if (
      (text.startsWith('{') && text.endsWith('}')) ||
      (text.startsWith('[') && text.endsWith(']'))
    ) {
      try {
        return JSON.parse(text);
      } catch {
        return text;
      }
    }

    return text;
  }

  private async resolveResourceFromUnknown(
    value: unknown,
    fallbackName: string,
    fallbackType: string,
  ): Promise<IResolvedFileResource | null> {
    if (value === null || value === undefined) {
      return null;
    }

    if (value instanceof Blob) {
      return this.createResourceFromBlob(value, fallbackName, value.type || fallbackType);
    }

    if (value instanceof ArrayBuffer) {
      return this.createResourceFromBlob(
        new Blob([value], { type: fallbackType }),
        fallbackName,
        fallbackType,
      );
    }

    if (value instanceof Uint8Array) {
      return this.createResourceFromBlob(
        new Blob([value.slice()], { type: fallbackType }),
        fallbackName,
        fallbackType,
      );
    }

    if (typeof value === 'string') {
      return await this.resolveResourceFromString(value, fallbackName, fallbackType);
    }

    if (typeof value === 'object') {
      const record = value as Record<string, unknown>;
      const resolvedName =
        this.readRecordString(record, ['fileName', 'name', this.model().fileNameField]) ||
        fallbackName;
      const resolvedType =
        this.readRecordString(record, ['contentType', 'type', this.model().fileTypeField]) ||
        fallbackType;

      const directUrl = this.markupSecurityService.sanitizeFileUrl(
        this.readRecordString(record, ['url', 'downloadUrl', 'href', 'src', 'previewUrl']) || '',
      );
      if (directUrl) {
        return {
          fileName: resolvedName || fallbackName || 'file',
          contentType: resolvedType || fallbackType || 'application/octet-stream',
          sourceUrl: directUrl,
          revokeOnDispose: false,
        };
      }

      const contentValue =
        record['content'] ??
        record['data'] ??
        record['base64'] ??
        record['blob'] ??
        record['file'] ??
        record['result'] ??
        null;

      if (contentValue !== null && contentValue !== undefined && contentValue !== value) {
        return this.resolveResourceFromUnknown(contentValue, resolvedName, resolvedType);
      }
    }

    return null;
  }

  private async resolveResourceFromString(
    value: string,
    fallbackName: string,
    fallbackType: string,
  ): Promise<IResolvedFileResource | null> {
    const text = String(value ?? '').trim();

    if (!text) {
      return null;
    }

    if (/^(https?:|blob:|data:)/i.test(text)) {
      const safeUrl = this.markupSecurityService.sanitizeFileUrl(text);
      if (!safeUrl) {
        return null;
      }
      return {
        fileName: fallbackName || 'file',
        contentType: fallbackType || this.resolveContentTypeFromUrl(safeUrl),
        sourceUrl: safeUrl,
        revokeOnDispose: false,
      };
    }

    const nestedPayload = this.parseStructuredDownloadPayload(text);
    if (nestedPayload !== text) {
      return this.resolveResourceFromUnknown(nestedPayload, fallbackName, fallbackType);
    }

    const base64Blob = this.createBlobFromBase64(text, fallbackType);
    if (base64Blob) {
      return this.createResourceFromBlob(base64Blob, fallbackName, fallbackType || base64Blob.type);
    }

    return this.createResourceFromBlob(
      new Blob([text], { type: fallbackType || 'text/plain;charset=utf-8' }),
      fallbackName,
      fallbackType || 'text/plain;charset=utf-8',
    );
  }

  /** Decodes base64 this element wrote itself, so no guessing whether it is base64 at all. */
  private decodeBase64(value: string, contentType: string): Blob | null {
    try {
      const text = String(value ?? '');
      const binary = atob(text.slice(text.indexOf(',') + 1).replace(/\s+/g, ''));
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) {
        bytes[index] = binary.charCodeAt(index);
      }
      return new Blob([bytes], { type: contentType || 'application/octet-stream' });
    } catch {
      return null;
    }
  }

  private createBlobFromBase64(value: string, contentType: string): Blob | null {
    const normalized = String(value ?? '').replace(/\s+/g, '');
    if (!this.isProbableBase64(normalized)) {
      return null;
    }

    try {
      const binary = atob(normalized);
      const bytes = new Uint8Array(binary.length);

      for (let index = 0; index < binary.length; index += 1) {
        bytes[index] = binary.charCodeAt(index);
      }

      return new Blob([bytes], {
        type: contentType || 'application/octet-stream',
      });
    } catch {
      return null;
    }
  }

  private isProbableBase64(value: string): boolean {
    if (!value || value.length < 16 || value.length % 4 !== 0) {
      return false;
    }

    return /^[A-Za-z0-9+/]+={0,2}$/.test(value);
  }

  private resolveContentTypeFromUrl(value: string): string {
    const text = String(value ?? '').trim();
    if (text.startsWith('data:')) {
      const match = text.match(/^data:([^;,]+)[;,]/i);
      if (match?.[1]) {
        return match[1];
      }
    }
    return 'application/octet-stream';
  }

  private createResourceFromBlob(
    blob: Blob,
    fileName: string,
    contentType: string,
  ): IResolvedFileResource {
    // A blob URL shares this page's origin. The type comes from the data, so one that a
    // frame would run (HTML, SVG, XML, script) is downgraded to plain bytes first: a
    // "report.pdf" that says it is text/html must not execute inside the preview.
    const declaredType = String(contentType || blob.type || '').trim();
    const safeType = /html|xml|svg|javascript|ecmascript/i.test(declaredType)
      ? 'application/octet-stream'
      : declaredType || 'application/octet-stream';
    const safeBlob = blob.type === safeType ? blob : new Blob([blob], { type: safeType });
    const url = URL.createObjectURL(safeBlob);
    return {
      fileName: fileName || 'file',
      contentType: safeType,
      sourceUrl: url,
      revokeOnDispose: true,
    };
  }

  private openPreview(kind: FilePreviewKind, resource: IResolvedFileResource): void {
    const safeUrl = this.markupSecurityService.sanitizeFileUrl(resource.sourceUrl);
    if (!safeUrl) {
      return;
    }
    resource = { ...resource, sourceUrl: safeUrl };
    this.closePreview();
    this.previewKind.set(kind);
    this.previewName.set(resource.fileName);
    this.previewUrl.set(resource.sourceUrl);
    this.previewFrameUrl.set(
      kind === 'pdf' ? this.sanitizer.bypassSecurityTrustResourceUrl(resource.sourceUrl) : null,
    );
    this.previewOpen.set(true);
    this.activePreviewResource = resource;

    if (resource.revokeOnDispose) {
      this.previewObjectUrl = resource.sourceUrl;
    }
  }

  downloadPreview(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (!this.activePreviewResource) {
      return;
    }
    this.downloadResource(this.activePreviewResource);
  }

  private downloadResource(resource: IResolvedFileResource): void {
    this.triggerLinkDownload(resource.sourceUrl, resource.fileName);

    if (resource.revokeOnDispose) {
      setTimeout(() => {
        URL.revokeObjectURL(resource.sourceUrl);
      }, 1000);
    }
  }

  private parseContentDispositionFileName(value: string | null): string {
    const text = String(value ?? '').trim();
    if (!text) {
      return '';
    }

    const utfMatch = text.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
    if (utfMatch?.[1]) {
      try {
        return decodeURIComponent(utfMatch[1].trim().replace(/^"|"$/g, ''));
      } catch {
        return utfMatch[1].trim().replace(/^"|"$/g, '');
      }
    }

    const basicMatch = text.match(/filename\s*=\s*("?)([^";]+)\1/i);
    return String(basicMatch?.[2] ?? '').trim();
  }

  private triggerLinkDownload(url: string, fileName: string): void {
    const safeUrl = this.markupSecurityService.sanitizeFileUrl(url);
    if (!safeUrl) {
      return;
    }
    const anchor = document.createElement('a');
    anchor.href = safeUrl;
    anchor.download = fileName || 'file';
    anchor.target = '_blank';
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  }

  private emitChangeActions(): void {
    const runtimeContext: Record<string, unknown> = {
      value: this.model().value,
      files: this.model().value,
      item: null,
      row: null,
    };

    const elementName = String(this.model().name ?? '').trim();
    if (elementName) {
      runtimeContext[elementName] = this.model().value;
    }

    void this.elementActionService.runActions(
      this.model(),
      this.model().events ?? [],
      'change',
      runtimeContext,
    );
  }

  private isInteractionLocked(): boolean {
    const model = this.model();

    if (!model) {
      return false;
    }

    if (this.requestInFlight()) {
      return true;
    }

    if (Boolean((model as Record<string, unknown>)['__pfInteractionLocked'])) {
      return true;
    }

    return Boolean(model.disabled) || Boolean(model.readOnly);
  }
}
