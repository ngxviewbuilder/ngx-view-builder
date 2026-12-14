import { builderTestId } from '../../../utils/builder-test-id';
import {
  Component,
  effect,
  inject,
  input,
  output,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { CreatorStructureService } from '@ngxviewbuilder/runtime';
import { NvbSelect } from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'source-name-attribute',
  imports: [NvbSelect, FormsModule, UiTranslatePipe],
  templateUrl: './source-name-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './source-name-attribute.scss',
})
export class SourceNameAttribute {
  /** Test ids: `builder-source-name-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('source-name');

  property = input.required<PropertyModel>();

  onValueChange = output<PropertyModel>();

  sourceNames = signal<string[]>([]);

  private structureService = inject(CreatorStructureService);

  constructor() {
    effect(() => {
      this.loadSources();
    });
  }

  setValue(value: string): void {
    const normalizedValue = String(value ?? '').trim();
    if (normalizedValue && !this.sourceNames().includes(normalizedValue)) {
      return;
    }
    this.property().value = normalizedValue;
    this.onValueChange.emit(this.property());
  }

  private loadSources(): void {
    const sourceList =
      this.structureService.getStructure()?.dataSources ??
      this.structureService.getPreviewStructure()?.dataSources ??
      [];
    const names = sourceList
      .map((source) => String(source?.name ?? '').trim())
      .filter((name) => name.length > 0);
    this.sourceNames.set(Array.from(new Set(names)).sort());
  }
}
