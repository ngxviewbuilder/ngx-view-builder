import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { ElementBaseModel, NgxViewBuilderApiService, TemplateEngineService } from '@ngxviewbuilder/runtime';

export class NoteElementModel extends ElementBaseModel {
  text = '';
  variant: 'neutral' | 'info' | 'success' | 'warn' = 'warn';
  constructor(data?: Partial<NoteElementModel>) {
    super();
    this.type = 'noteCard' as any;
    this.label = 'Note card';
    this.width = '100%';
    if (data) Object.assign(this, data);
  }
}

@Component({
  selector: 'app-note-element',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section class="note" data-test="note" [attr.data-variant]="model().variant"><div [innerHTML]="renderedText()"></div></section>`,
})
export class NoteElementComponent {
  model = input.required<NoteElementModel>();
  private templates = inject(TemplateEngineService);
  private api = inject(NgxViewBuilderApiService);
  private version = signal(0);
  readonly renderedText = computed(() => { this.version(); return this.templates.renderTemplate(this.model().text ?? '', { element: this.model() }); });
  private disposer?: () => void;
  ngOnInit() { this.disposer = this.api.onValueChanged.add(() => this.version.update(v => v + 1)); }
  ngOnDestroy() { this.disposer?.(); }
}
(window as any).__noteParts = { NoteElementComponent, NoteElementModel };
