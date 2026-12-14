import { ElementBaseModel } from '../structure/element-base.model';
import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { DataService } from '../../services/data.service';
import { ValueChangeTrigger } from '../../interfaces/event.interface';

export class RichTextModel extends ElementBaseModel {
  htmlSourcePath?: string;

  htmlContent = '';

  htmlCss = '';

  toolbarTools?: string[];

  showWordCount = false;

  @IgnoreInJson()
  dataService?: DataService;

  constructor(data?: Partial<RichTextModel>, dataService?: DataService) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    this.dataService = dataService;
    const initialHtml = String(this.value ?? this.htmlContent ?? '');
    this.htmlContent = initialHtml;
    this.htmlCss = String(this.htmlCss ?? '');
    this.htmlSourcePath = this.normalizeOptionalText(this.htmlSourcePath);
    this.value = initialHtml;
  }

  private normalizeOptionalText(value: unknown): string | undefined {
    const normalized = String(value ?? '').trim();
    return normalized || undefined;
  }

  @IgnoreInJson()
  setHtmlValue(
    html: string,
    trigger: ValueChangeTrigger = 'change',
    htmlCss?: string | null,
  ): void {
    if (
      this.disabled ||
      this.readOnly ||
      Boolean((this as Record<string, unknown>)['__pfInteractionLocked'])
    ) {
      return;
    }
    const normalizedHtml = String(html ?? '');
    const normalizedCss = String(htmlCss ?? '');
    const isEmptyContent = this.isHtmlEffectivelyEmpty(normalizedHtml);
    if (!this.dataService) {
      this.htmlContent = isEmptyContent ? '' : normalizedHtml;
      this.htmlCss = isEmptyContent ? '' : normalizedCss;
      this.value = isEmptyContent ? null : normalizedHtml;
      return;
    }
    if (isEmptyContent) {
      const oldValue = this.value;
      this.htmlContent = '';
      this.htmlCss = '';
      this.value = null;
      this.dataService.onClearValue.fire({
        dataPath: this.dataPath,
        sender: this,
        oldValue,
        trigger,
      });
      return;
    }
    this.dataService.onValueChanging.fire({
      dataPath: this.dataPath,
      newValue: normalizedHtml,
      oldValue: this.value,
      sender: this,
      trigger,
    });
    this.htmlContent = normalizedHtml;
    this.htmlCss = normalizedCss;
    this.value = normalizedHtml;
  }

  private isHtmlEffectivelyEmpty(html: string): boolean {
    const normalizedHtml = String(html ?? '')
      .replace(/<br\s*\/?>/gi, '')
      .replace(/&nbsp;/gi, ' ')
      .trim();
    if (!normalizedHtml) {
      return true;
    }
    if (/<\s*(img|iframe|video|hr|table)\b/i.test(normalizedHtml)) {
      return false;
    }
    const plainText = normalizedHtml.replace(/<[^>]*>/g, '').trim();
    return plainText.length === 0;
  }
}
