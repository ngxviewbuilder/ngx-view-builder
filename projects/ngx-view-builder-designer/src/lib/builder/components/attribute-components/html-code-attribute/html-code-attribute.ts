import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  OnInit,
  output,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { NativeCodeEditor } from '../../native-code-editor/native-code-editor';
import { NvbRichTextEditor } from '@ngxviewbuilder/runtime';
import { NvbIcon } from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { FloatingDialogDirective } from '../../../directives/floating-dialog.directive';

const CUSTOM_HTML_RICH_TEXT_BASE_CSS = `
.nvb-rt-font-system { font-family: "Segoe UI", Tahoma, Geneva, Verdana, sans-serif; }
.nvb-rt-font-ibm-plex-sans { font-family: "IBM Plex Sans", "Segoe UI", sans-serif; }
.nvb-rt-font-georgia { font-family: Georgia, "Times New Roman", serif; }
.nvb-rt-font-courier { font-family: "Courier New", Courier, monospace; }
.nvb-rt-size-8 { font-size: 8px; }
.nvb-rt-size-9 { font-size: 9px; }
.nvb-rt-size-10 { font-size: 10px; }
.nvb-rt-size-11 { font-size: 11px; }
.nvb-rt-size-12 { font-size: 12px; }
.nvb-rt-size-14 { font-size: 14px; }
.nvb-rt-size-16 { font-size: 16px; }
.nvb-rt-size-18 { font-size: 18px; }
.nvb-rt-size-20 { font-size: 20px; }
.nvb-rt-size-24 { font-size: 24px; }
.nvb-rt-size-28 { font-size: 28px; }
.nvb-rt-size-32 { font-size: 32px; }
.nvb-rt-size-36 { font-size: 36px; }
.nvb-rt-size-48 { font-size: 48px; }
.nvb-rt-size-72 { font-size: 72px; }
.nvb-rt-size-small { font-size: 12px; }
.nvb-rt-size-normal { font-size: 14px; }
.nvb-rt-size-large { font-size: 20px; }
.nvb-rt-size-xlarge { font-size: 28px; }
.nvb-rt-align-left { text-align: left; }
.nvb-rt-align-center { text-align: center; }
.nvb-rt-align-right { text-align: right; }
.nvb-rt-align-justify { text-align: justify; }
.nvb-rt-leading-1 { line-height: 1; }
.nvb-rt-leading-1-15 { line-height: 1.15; }
.nvb-rt-leading-1-25 { line-height: 1.25; }
.nvb-rt-leading-1-5 { line-height: 1.5; }
.nvb-rt-leading-1-6 { line-height: 1.6; }
.nvb-rt-leading-1-75 { line-height: 1.75; }
.nvb-rt-leading-2 { line-height: 2; }
.nvb-rt-leading-2-5 { line-height: 2.5; }
.nvb-rt-leading-3 { line-height: 3; }
.nvb-rt-leading-tight { line-height: 1.25; }
.nvb-rt-leading-normal { line-height: 1.6; }
.nvb-rt-leading-relaxed { line-height: 2; }
div, p, h1, h2, h3, h4, h5, h6, ul, ol, blockquote, li, pre { margin: 0; padding: 0; }
ul, ol { padding-inline-start: 22px; }
ul { list-style: disc outside; }
ol { list-style: decimal outside; }
li { display: list-item; }
a,
a.nvb-rt-link { color: #0000ee; text-decoration: underline; cursor: pointer; }
.nvb-rt-media-node { display: inline-block; max-width: 100%; margin: 6px 0; clear: both; line-height: 0; }
.nvb-rt-media-node img { display: block; max-width: min(240px, 100%); height: auto; border-radius: 8px; }
.nvb-rt-media-node.nvb-rt-media-left { float: left; margin: 6px 14px 0 0; }
.nvb-rt-media-node.nvb-rt-media-right { float: right; margin: 6px 0 0 14px; }
.nvb-rt-media-node.nvb-rt-media-center { display: block; width: fit-content; max-width: 100%; margin: 10px auto; float: none; }
.nvb-rt-media-node.nvb-rt-media-justify { display: block; width: 100%; margin: 10px 0; float: none; }
.nvb-rt-media-node.nvb-rt-media-justify > img { width: 100%; max-width: 100%; }
table.nvb-rt-table { border-collapse: collapse; width: 100%; margin: 12px 0; table-layout: fixed; }
table.nvb-rt-table td, table.nvb-rt-table th { padding: 6px 8px; vertical-align: top; word-break: break-word; }
table.nvb-rt-table th { background: #f1f5f9; font-weight: 600; text-align: left; }
table.nvb-rt-table-border-all td, table.nvb-rt-table-border-all th { border: 1px solid #cbd5e1; }
table.nvb-rt-table-border-outer { border: 1px solid #cbd5e1; }
table.nvb-rt-table-border-none td, table.nvb-rt-table-border-none th { border: 0; }
table.nvb-rt-table .nvb-rt-valign-middle { vertical-align: middle; }
table.nvb-rt-table .nvb-rt-valign-bottom { vertical-align: bottom; }
ul.nvb-rt-task-list { list-style: none; padding-inline-start: 4px; }
li.nvb-rt-task-item { list-style: none; position: relative; padding-inline-start: 26px; display: block; }
li.nvb-rt-task-item::before { content: ''; position: absolute; inset-inline-start: 0; top: 0.22em; width: 15px; height: 15px; border: 1.5px solid #94a3b8; border-radius: 3px; background: #fff; box-sizing: border-box; }
li.nvb-rt-task-item.nvb-rt-task-checked::before { background: #3b82f6; border-color: #3b82f6; }
li.nvb-rt-task-item.nvb-rt-task-checked::after { content: ''; position: absolute; inset-inline-start: 5px; top: 0.4em; width: 4px; height: 8px; border: solid #fff; border-width: 0 2px 2px 0; transform: rotate(45deg); }
li.nvb-rt-task-item.nvb-rt-task-checked { color: #64748b; text-decoration: line-through; }
.nvb-rt-indent-1 { margin-inline-start: 32px; }
.nvb-rt-indent-2 { margin-inline-start: 64px; }
.nvb-rt-indent-3 { margin-inline-start: 96px; }
.nvb-rt-indent-4 { margin-inline-start: 128px; }
.nvb-rt-indent-5 { margin-inline-start: 160px; }
.nvb-rt-indent-6 { margin-inline-start: 192px; }
.nvb-rt-indent-7 { margin-inline-start: 224px; }
.nvb-rt-indent-8 { margin-inline-start: 256px; }
.nvb-rt-embed { display: block; width: 100%; aspect-ratio: 16 / 9; border: 0; border-radius: 8px; }
.nvb-rt-media-node video, .nvb-rt-media-node iframe { display: block; max-width: 100%; border-radius: 8px; }
`.trim();

@Component({
  selector: 'html-code-attribute',
  imports: [
    NativeCodeEditor,
    NvbRichTextEditor,
    NvbIcon,
    UiTranslatePipe,
    FloatingDialogDirective,
  ],
  templateUrl: './html-code-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './html-code-attribute.scss',
})
export class HtmlCodeAttribute implements OnInit, OnDestroy {
  private readonly richTextSupportedPropertyKeys = new Set(['htmlTemplate', 'htmlContent']);
  readonly editorModeGroupName = `html-code-editor-mode-${Math.random().toString(36).slice(2, 11)}`;

  private hostElement = inject(ElementRef<HTMLElement>);

  private themeObserver: MutationObserver | null = null;

  property = input<PropertyModel>();
  propertyKey = input<string>('');

  onValueChange = output<PropertyModel>();

  editorValue = signal<string>('');
  editorMode = signal<'html' | 'richText'>('html');
  richTextHtml = signal<string>('');
  richTextCss = signal<string>('');

  theme = signal<'light' | 'dark'>('light');

  formatError = signal<string>('');
  dialogOpen = signal<boolean>(false);
  /** Value as it was when the dialog opened, so Cancel can put it back. */
  private valueBeforeDialog = '';
  private initializedMode = false;
  // Non-signal draft: updated on every user keystroke without triggering [html] binding feedback
  private draftRichTextHtml = '';

  constructor() {
    effect(() => {
      const propertyValue = String(this.property()?.value ?? '');

      if (this.editorValue() === propertyValue) {
        if (!this.initializedMode) {
          this.editorMode.set(this.resolveInitialEditorMode(propertyValue));
          this.initializedMode = true;
        }
        return;
      }

      // External change: property was updated from outside (undo, preset, etc.)
      this.editorValue.set(propertyValue);
      const parsedValue = this.parseRichTextTemplate(propertyValue);
      this.richTextHtml.set(parsedValue.html);
      this.richTextCss.set(parsedValue.css);
      this.draftRichTextHtml = parsedValue.html;
      if (!this.initializedMode) {
        this.editorMode.set(this.resolveInitialEditorMode(propertyValue));
        this.initializedMode = true;
      }
    });
  }

  ngOnInit(): void {
    this.bindTheme();
  }

  ngOnDestroy(): void {
    this.themeObserver?.disconnect();
    this.themeObserver = null;
  }

  /**
   * One line of the stored markup with the tags and the style block taken out,
   * so the closed property shows what is inside without rendering it.
   */
  contentPreview = computed<string>(() => {
    const rawValue = String(this.property()?.value ?? '');
    if (!rawValue.trim()) {
      return '';
    }
    const plainText = rawValue
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return plainText.length > 90 ? `${plainText.slice(0, 90)}...` : plainText;
  });

  dialogSubtitle = computed<string>(() => String(this.property()?.label ?? ''));

  openEditorDialog(): void {
    this.valueBeforeDialog = String(this.property()?.value ?? '');
    this.formatError.set('');
    this.dialogOpen.set(true);
  }

  saveEditorDialog(): void {
    // Typing already commits, so saving only has to stop Cancel from undoing it.
    if (this.editorMode() === 'richText') {
      this.commitRichTextValue();
    } else {
      this.commitValue(this.editorValue());
    }
    this.dialogOpen.set(false);
  }

  cancelEditorDialog(): void {
    this.commitValue(this.valueBeforeDialog);
    const restored = this.parseRichTextTemplate(this.valueBeforeDialog);
    this.richTextHtml.set(restored.html);
    this.richTextCss.set(restored.css);
    this.draftRichTextHtml = restored.html;
    this.formatError.set('');
    this.dialogOpen.set(false);
  }

  onEditorValueChange(value: string): void {
    this.editorValue.set(String(value ?? ''));
    this.formatError.set('');
  }

  onEditorBlur(value: string): void {
    this.commitValue(value);
  }

  isRichTextModeAvailable(): boolean {
    return this.richTextSupportedPropertyKeys.has(String(this.propertyKey() ?? '').trim());
  }

  setEditorMode(mode: 'html' | 'richText'): void {
    if (mode === this.editorMode()) {
      return;
    }
    if (mode === 'richText') {
      const parsed = this.parseRichTextTemplate(this.editorValue());
      this.richTextHtml.set(parsed.html);
      this.richTextCss.set(parsed.css);
      this.draftRichTextHtml = parsed.html;
    } else {
      // Use draftRichTextHtml (latest user-typed html) not the stale richTextHtml signal
      this.editorValue.set(
        this.composeRichTextTemplate(this.draftRichTextHtml, this.richTextCss()),
      );
    }
    this.editorMode.set(mode);
  }

  onRichTextHtmlChange(html: string): void {
    // Don't set richTextHtml signal  that would update [html] binding and reset cursor
    this.draftRichTextHtml = String(html ?? '');
    this.commitRichTextValue();
  }

  onRichTextHtmlCssChange(cssText: string): void {
    this.richTextCss.set(String(cssText ?? ''));
    this.commitRichTextValue();
  }

  onRichTextBlur(): void {
    this.commitRichTextValue();
  }

  async formatHtml(): Promise<void> {
    const currentValue = String(this.editorValue() ?? '');
    if (!currentValue.trim()) {
      this.commitValue('');
      return;
    }
    try {
      const [{ format }, htmlPlugin] = await Promise.all([
        import('prettier/standalone'),
        import('prettier/plugins/html'),
      ]);
      const formatted = await format(currentValue, {
        parser: 'angular',
        plugins: [htmlPlugin],
        printWidth: 100,
        tabWidth: 2,
      });
      this.editorValue.set(formatted);
      this.commitValue(formatted);
      this.formatError.set('');
    } catch (error) {
      const message =
        error instanceof Error && error.message ? error.message : 'templates.error.formatFailed';
      this.formatError.set(message);
    }
  }

  private commitValue(value: string): void {
    const normalizedValue = String(value ?? '');
    this.editorValue.set(normalizedValue);
    if (String(this.property()?.value ?? '') === normalizedValue) {
      return;
    }
    this.property().value = normalizedValue;
    this.onValueChange.emit(this.property());
  }

  private commitRichTextValue(): void {
    const combinedValue = this.composeRichTextTemplate(this.draftRichTextHtml, this.richTextCss());
    this.commitValue(combinedValue);
  }

  private resolveInitialEditorMode(value: string): 'html' | 'richText' {
    if (!this.isRichTextModeAvailable()) {
      return 'html';
    }
    const normalized = String(value ?? '').trim();
    if (!normalized) {
      return 'richText';
    }
    if (/<style\b/i.test(normalized)) {
      return 'richText';
    }
    if (/{{|@if\s*\(|@for\s*\(|@switch\s*\(|\[\w+[\].-]*\]|\(\w+[\].-]*\)=/i.test(normalized)) {
      return 'html';
    }
    return 'richText';
  }

  private parseRichTextTemplate(template: string): { html: string; css: string } {
    const normalizedTemplate = String(template ?? '');
    if (!normalizedTemplate.trim()) {
      return {
        html: '',
        css: '',
      };
    }
    const styles: string[] = [];
    const html = normalizedTemplate
      .replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (_match, cssBlock: string) => {
        const normalizedCssBlock = String(cssBlock ?? '').trim();
        if (normalizedCssBlock) {
          styles.push(normalizedCssBlock);
        }
        return '';
      })
      .trim();
    const extractedCss = styles.join('\n\n').trim();
    return {
      html,
      css: this.stripBaseRichTextCss(extractedCss),
    };
  }

  private composeRichTextTemplate(html: string, cssText: string): string {
    const normalizedHtml = String(html ?? '').trim();
    const normalizedCss = this.composeRichTextCss(cssText);
    if (!normalizedCss) {
      return normalizedHtml;
    }
    if (!normalizedHtml) {
      return `<style>\n${normalizedCss}\n</style>`;
    }
    return `<style>\n${normalizedCss}\n</style>\n${normalizedHtml}`;
  }

  private composeRichTextCss(cssText: string): string {
    const dynamicCss = this.stripBaseRichTextCss(String(cssText ?? ''));
    return [CUSTOM_HTML_RICH_TEXT_BASE_CSS, dynamicCss]
      .map((part) => String(part ?? '').trim())
      .filter((part, index, all) => part.length > 0 && all.indexOf(part) === index)
      .join('\n\n');
  }

  private stripBaseRichTextCss(cssText: string): string {
    const normalized = String(cssText ?? '').trim();
    if (!normalized) {
      return '';
    }
    return normalized.replace(CUSTOM_HTML_RICH_TEXT_BASE_CSS, '').trim();
  }

  private bindTheme(): void {
    const root = this.resolveThemeHost();
    if (!root) {
      this.theme.set('light');
      return;
    }
    const applyTheme = () => {
      const rawTheme = String(root.getAttribute('data-theme') ?? '')
        .trim()
        .toLowerCase();
      this.theme.set(rawTheme === 'dark' ? 'dark' : 'light');
    };
    applyTheme();
    this.themeObserver = new MutationObserver(() => {
      applyTheme();
    });
    this.themeObserver.observe(root, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
  }

  private resolveThemeHost(): HTMLElement | null {
    const nativeHost = this.hostElement.nativeElement;
    if (!nativeHost) {
      return null;
    }
    const closestThemeHost = nativeHost.closest('[data-theme]');
    if (closestThemeHost instanceof HTMLElement) {
      return closestThemeHost;
    }
    const rootNode = nativeHost.getRootNode();
    if (typeof ShadowRoot !== 'undefined' && rootNode instanceof ShadowRoot) {
      const shadowHost = rootNode.host;
      if (shadowHost instanceof HTMLElement && shadowHost.hasAttribute('data-theme')) {
        return shadowHost;
      }
    }
    return null;
  }
}
