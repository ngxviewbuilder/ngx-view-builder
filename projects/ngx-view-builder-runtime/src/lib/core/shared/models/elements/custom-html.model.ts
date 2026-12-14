import { ElementBaseModel } from '../structure/element-base.model';

export class CustomHtmlModel extends ElementBaseModel {
  htmlTemplateName?: string;

  htmlTemplate = '<section><h4>{pageTitle}</h4><p>{pageDescription}</p></section>';

  constructor(data?: Partial<CustomHtmlModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    this.htmlTemplateName = this.normalizeOptionalText(this.htmlTemplateName);
    this.htmlTemplate = String(this.htmlTemplate ?? '');
  }

  private normalizeOptionalText(value: unknown): string | undefined {
    const normalized = String(value ?? '').trim();
    return normalized || undefined;
  }
}
