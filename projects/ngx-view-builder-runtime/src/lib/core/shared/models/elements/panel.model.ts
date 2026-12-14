import { ElementBaseModel } from '../structure/element-base.model';

export class PanelModel extends ElementBaseModel {
  showBorder = true;

  titleUnderline = false;

  titleUnderlineColor = '';

  titleUnderlineWidth: 1 | 2 | 3 = 1;

  headerTemplateName = '';

  headerTemplate = '';

  /** Full width band with its own background and centred content, for web pages. */
  sectionMode = false;

  sectionTheme: 'light' | 'dark' = 'light';

  /** Same names as on emptyBlock, so a background reads the same everywhere. */
  backgroundImage = '';

  /** Colour laid over the background image, e.g. `rgba(0, 0, 0, 0.45)`. */
  backgroundOverlayColor = '';

  sectionContentWidth = '';

  sectionPaddingY = '';

  sectionMinHeight = '';

  sectionVerticalAlign: 'start' | 'center' | 'end' = 'center';

  constructor(data: Partial<PanelModel>) {
    super();
    if (data) Object.assign(this, data);
    this.showBorder = this.showBorder !== false;
    this.titleUnderline = Boolean(this.titleUnderline);
    this.titleUnderlineColor = String(this.titleUnderlineColor ?? '').trim();
    const underlineWidth = Number(this.titleUnderlineWidth ?? 1);
    this.titleUnderlineWidth =
      underlineWidth === 2 || underlineWidth === 3 ? (underlineWidth as 2 | 3) : 1;
    this.headerTemplateName = this.normalizeOptionalText(this.headerTemplateName);
    this.headerTemplate = String(this.headerTemplate ?? '');
    this.sectionMode = Boolean(this.sectionMode);
    this.sectionTheme = this.sectionTheme === 'dark' ? 'dark' : 'light';
    this.sectionVerticalAlign =
      this.sectionVerticalAlign === 'start' || this.sectionVerticalAlign === 'end'
        ? this.sectionVerticalAlign
        : 'center';
  }

  private normalizeOptionalText(value: unknown): string {
    return String(value ?? '').trim();
  }
}
