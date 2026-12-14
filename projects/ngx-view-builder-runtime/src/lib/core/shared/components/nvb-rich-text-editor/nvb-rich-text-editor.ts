import {
  Component,
  EventEmitter,
  Output,
  computed,
  inject,
  input,
  ChangeDetectionStrategy,
} from '@angular/core';
import { MarkupSecurityService } from '../../services/markup-security.service';
import { CssScopeService } from '../../services/css-scope.service';
import { NvbStyleOutlet } from '../nvb-style-outlet/nvb-style-outlet';
import { NvbRichTextEditorCore } from '../nvb-rich-text-editor-core/nvb-rich-text-editor-core';

@Component({
  selector: 'nvb-rich-text-editor',
  imports: [NvbRichTextEditorCore, NvbStyleOutlet],
  templateUrl: './nvb-rich-text-editor.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './nvb-rich-text-editor.scss',
})
export class NvbRichTextEditor {
  html = input<string>('');
  viewerHtml = input<string | null>(null);
  htmlCss = input<string>('');
  readOnly = input<boolean>(false);
  showToolbar = input<boolean>(true);
  emitOnInput = input<boolean>(true);
  placeholder = input<string>('Write content...');
  minimalViewer = input<boolean>(false);
  showWordCount = input<boolean>(false);
  enabledTools = input<string[] | null>(null);
  testId = input<string>('');

  @Output() htmlChange = new EventEmitter<string>();
  @Output() htmlCssChange = new EventEmitter<string>();
  @Output() editorFocus = new EventEmitter<void>();
  @Output() editorBlur = new EventEmitter<string>();

  readonly richTextScopeId = `nvb-rich-text-scope-${Math.random().toString(36).slice(2, 11)}`;
  readonly richTextScopeSelector = `[data-nvb-rich-text-scope="${this.richTextScopeId}"]`;

  private markupSecurityService = inject(MarkupSecurityService);

  private cssScopeService = inject(CssScopeService);

  /**
   * customHtml keeps its markup and its `<style>` block in one string, while this
   * editor keeps them apart. Splitting the incoming markup the same way lets both
   * elements show the very same content: without it the sanitizer drops the style
   * block and every class-driven rule (text colours, fonts, sizes) goes with it.
   */
  private editorSource = computed(() => this.splitStyleBlocks(String(this.html() ?? '')));

  private viewerSource = computed(() =>
    this.splitStyleBlocks(String(this.viewerHtml() ?? this.html() ?? '')),
  );

  private activeSource = computed(() => (this.readOnly() ? this.viewerSource() : this.editorSource()));

  sanitizedEditorHtml = computed(() =>
    this.markupSecurityService.sanitizeRichTextHtml(this.editorSource().html),
  );

  sanitizedViewerHtml = computed(() =>
    this.markupSecurityService.sanitizeRichTextHtml(this.viewerSource().html),
  );

  displayHtml = computed(() =>
    this.readOnly() ? this.sanitizedViewerHtml() : this.sanitizedEditorHtml(),
  );

  /** The separately stored CSS plus whatever came inline with the markup. */
  effectiveCss = computed(() =>
    [String(this.htmlCss() ?? '').trim(), this.activeSource().css]
      .filter((cssText, index, all) => cssText.length > 0 && all.indexOf(cssText) === index)
      .join('\n\n'),
  );

  /**
   * Scoped through the same service the customHtml element uses, so a `<style>`
   * block written there keeps working here: nested rules get flattened, `@media`
   * blocks keep their inner rules and `:root`/`html`/`body` land on this host
   * instead of turning into a selector that matches nothing.
   */
  renderedCss = computed(() =>
    this.cssScopeService.scopeCssText(this.effectiveCss(), this.richTextScopeSelector),
  );

  styleOutletKey = computed(() => `rich-text:${this.richTextScopeId}:css`);

  onCoreHtmlChange(html: string): void {
    this.htmlChange.emit(this.markupSecurityService.sanitizeRichTextHtml(String(html ?? '')));
  }

  onCoreHtmlCssChange(cssText: string): void {
    this.htmlCssChange.emit(String(cssText ?? ''));
  }

  onCoreBlur(html: string): void {
    this.editorBlur.emit(this.markupSecurityService.sanitizeRichTextHtml(String(html ?? '')));
  }

  private splitStyleBlocks(markup: string): { html: string; css: string } {
    const normalizedMarkup = String(markup ?? '');
    if (!normalizedMarkup.trim() || !/<style\b/i.test(normalizedMarkup)) {
      return { html: normalizedMarkup, css: '' };
    }
    const styles: string[] = [];
    const html = normalizedMarkup.replace(
      /<style\b[^>]*>([\s\S]*?)<\/style>/gi,
      (_match, cssBlock: string) => {
        const normalizedCssBlock = String(cssBlock ?? '').trim();
        if (normalizedCssBlock) {
          styles.push(normalizedCssBlock);
        }
        return '';
      },
    );
    return {
      html: html.trim(),
      css: this.markupSecurityService.sanitizeCssText(styles.join('\n\n')),
    };
  }
}
