import { builderTestId } from '../../utils/builder-test-id';
import { Component, inject, input, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { RendererService } from '@ngxviewbuilder/runtime';
import { CreatorRendererService } from '../../services/creator-renderer.service';
import { CreatorStructureService } from '@ngxviewbuilder/runtime';
import {
  IStructure,
  NgxViewBuilderThemeMode,
} from '@ngxviewbuilder/runtime';
import { NativeCodeEditor } from '../native-code-editor/native-code-editor';
import { NvbJsonDiffDialog } from '../json-diff-dialog/json-diff-dialog';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'json-editor',
  imports: [NativeCodeEditor, NvbJsonDiffDialog, UiTranslatePipe],
  templateUrl: './json-editor.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './json-editor.scss',
})
export class JsonEditor implements OnInit {
  /** Test ids: `builder-json-editor-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('json-editor');

  private rendererService = inject(RendererService);

  private creatorRendererService = inject(CreatorRendererService);

  private creatorStructureService = inject(CreatorStructureService);

  theme = input<NgxViewBuilderThemeMode>('light');

  json = signal<string>('');

  parseError = signal<string | null>(null);

  diffOpen = signal<boolean>(false);

  ngOnInit(): void {
    this.loadJson();
  }

  onEditorValueChange(value: string): void {
    this.json.set(value ?? '');
  }

  applyJson(): void {
    const rawJson = this.json();
    try {
      const parsed = JSON.parse(rawJson) as IStructure;
      this.parseError.set(null);
      this.creatorRendererService.toModel(parsed);
      this.loadJson();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'json.invalid';
      this.parseError.set(message);
    }
  }

  formatJson(): void {
    try {
      const parsed = JSON.parse(this.json() || '{}');
      this.json.set(JSON.stringify(parsed, null, 2));
      this.parseError.set(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'json.invalid';
      this.parseError.set(message);
    }
  }

  private loadJson(): void {
    const structure = this.creatorStructureService.getStructure();
    if (!structure) {
      this.json.set('{\n  "settings": {\n    "width": "1182",\n    "language": "en"\n  }\n}');
      return;
    }
    this.json.set(this.rendererService.toJson(structure));
  }
}
