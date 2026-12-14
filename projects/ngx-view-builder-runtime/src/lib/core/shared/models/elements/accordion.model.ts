import { ElementBaseModel } from '../structure/element-base.model';
import { IAccordionItem } from './accordion.types';

export type { IAccordionItem } from './accordion.types';

export class AccordionModel extends ElementBaseModel {
  items: IAccordionItem[] = [
    {
      label: 'Section 1',
      value: 'Section 1 content',
    },
    {
      label: 'Section 2',
      value: 'Section 2 content',
    },
  ];

  allowMultiple = false;

  openFirst = true;

  itemTemplateName?: string;

  itemTemplate?: string;

  constructor(data?: Partial<AccordionModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    if (!Array.isArray(this.items)) {
      this.items = [];
    }
    this.itemTemplateName = this.normalizeOptionalText(this.itemTemplateName);
    this.itemTemplate = this.normalizeOptionalText(this.itemTemplate);
  }

  private normalizeOptionalText(value: unknown): string | undefined {
    const normalized = String(value ?? '').trim();
    return normalized || undefined;
  }
}
