import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit } from '@angular/core';
import {
  NgxViewBuilderApiService,
  NvbIcon,
  NvbRichTextEditor,
} from '@ngxviewbuilder/designer';
import {
  elementNodeId,
  NVB_PLUGIN_ICONS,
  NvbTranslatePipe,
} from '@ngxviewbuilder/plugin-shared';
import { NGX_VIEW_BUILDER_DOCS_TAB_ID, NgxViewBuilderDocsService } from '../docs.service';
import { DOCS_EDITOR_TOOLS } from '../docs-editor-tools';
import { DocsSaveStatus } from '../docs-save-status/docs-save-status';

/**
 * The Documentation section of the Properties panel: what this element is for, written
 * next to its other properties but stored outside the view.
 */
@Component({
  selector: 'nvb-docs-panel',
  imports: [NvbRichTextEditor, NvbIcon, NvbTranslatePipe, DocsSaveStatus],
  templateUrl: './docs-panel.html',
  styleUrl: './docs-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocsPanel implements OnInit {
  readonly docs = inject(NgxViewBuilderDocsService);

  readonly icons = NVB_PLUGIN_ICONS;

  private readonly api = inject(NgxViewBuilderApiService);

  /** The selected element, passed in by the Properties panel. */
  element = input<unknown>(null);

  /** Its name, or its path inside a panel. */
  elementName = input<string>('');

  readonly tools = DOCS_EDITOR_TOOLS;

  readonly description = computed(() => this.docs.descriptionOf(this.elementName()));

  /** What the generated table will say about the element anyway, so nobody writes it twice. */
  readonly generated = computed(() =>
    this.docs
      .graph()
      .rules.filter((rule) => rule.owner === elementNodeId(this.elementName()))
      .map((rule) => rule.summary),
  );

  ngOnInit(): void {
    this.docs.ensureLoaded();
  }

  onChange(html: string): void {
    this.docs.setDescription(this.elementName(), html);
  }

  openDocumentation(): void {
    this.api.switchToTab(NGX_VIEW_BUILDER_DOCS_TAB_ID);
  }
}
