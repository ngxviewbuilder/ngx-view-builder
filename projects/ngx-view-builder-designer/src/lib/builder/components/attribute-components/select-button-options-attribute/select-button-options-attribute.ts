import { builderTestId } from '../../../utils/builder-test-id';
import { DragDropModule, CdkDragDrop, moveItemInArray } from '@angular/cdk/drag-drop';
import {
  Component,
  effect,
  inject,
  input,
  OnInit,
  output,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { IOption } from '@ngxviewbuilder/runtime';
import { NvbIcon } from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { NativeCodeEditor } from '../../native-code-editor/native-code-editor';
import { NvbExpressionBuilder } from '../../expression-builder/expression-builder';
import { parseExpression } from '../../expression-builder/expression-builder.model';
import { StructureService } from '@ngxviewbuilder/runtime';

import { FloatingDialogDirective } from '../../../directives/floating-dialog.directive';
type OptionConditionEditorMode = 'code' | 'builder';
@Component({
  selector: 'select-button-options-attribute',
  imports: [FloatingDialogDirective, 
    FormsModule,
    DragDropModule,
    NvbIcon,
    UiTranslatePipe,
    NativeCodeEditor,
    NvbExpressionBuilder,
  ],
  templateUrl: './select-button-options-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './select-button-options-attribute.scss',
})
export class SelectButtonOptionsAttribute implements OnInit {
  /** Test ids: `builder-select-button-options-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('select-button-options');

  options = signal<IOption[]>([]);
  property = input<PropertyModel>();
  onValueChange = output<PropertyModel>();
  editingConditionIndex = signal<number | null>(null);
  activeEditorMode = signal<OptionConditionEditorMode>('code');
  allElementPaths = signal<string[]>([]);

  private structureService = inject(StructureService);
  constructor() {
    effect(() => {
      this.loadOptions();
      this.loadAllElementPaths();
    });
  }

  ngOnInit(): void {
    this.loadOptions();
    this.loadAllElementPaths();
  }

  loadOptions(): void {
    const optionsArray = this.property().value as IOption[];
    this.options.set(optionsArray || []);
  }

  setValue(options: IOption[]): void {
    this.property().value = options;
    this.onValueChange.emit(this.property());
  }

  addOption(): void {
    const currentOptions = [...this.options()];
    currentOptions.push({ label: null, value: null, icon: '', badge: '', visibleIf: '' });
    this.options.set(currentOptions);
    this.setValue(currentOptions);
  }

  remove(index: number): void {
    const currentOptions = [...this.options()];
    currentOptions.splice(index, 1);
    this.options.set(currentOptions);
    this.setValue(currentOptions);
  }

  onDrop(event: CdkDragDrop<IOption[]>): void {
    const currentOptions = [...this.options()];
    moveItemInArray(currentOptions, event.previousIndex, event.currentIndex);
    this.options.set(currentOptions);
    this.setValue(currentOptions);
  }

  onOptionChange(): void {
    const currentOptions = this.options().map((option) => ({
      ...option,
      icon: String(option?.['icon'] ?? '').trim(),
      badge: String(option?.['badge'] ?? '').trim(),
      visibleIf: String(option?.visibleIf ?? '').trim(),
    }));
    this.options.set(currentOptions);
    this.setValue(currentOptions);
  }

  hasVisibleIf(index: number): boolean {
    return String(this.options()[index]?.visibleIf ?? '').trim().length > 0;
  }

  openVisibleIfEditor(index: number): void {
    if (!this.options()[index]) {
      return;
    }
    this.editingConditionIndex.set(index);
    // Start in the visual builder whenever it can show the condition.
    this.activeEditorMode.set(
      parseExpression(String(this.options()[index]?.visibleIf ?? ''), 'condition')
        ? 'builder'
        : 'code',
    );
  }

  closeVisibleIfEditor(): void {
    this.editingConditionIndex.set(null);
    this.activeEditorMode.set('code');
  }

  editingOption(): IOption | null {
    const index = this.editingConditionIndex();
    return index === null ? null : (this.options()[index] ?? null);
  }

  editingOptionTitle(): string {
    const index = this.editingConditionIndex();
    const option = this.editingOption();
    if (index === null || !option) {
      return '';
    }
    const optionLabel = String(option.label ?? '').trim() || `Option ${index + 1}`;
    const optionValue = String(option.value ?? '').trim();
    return optionValue ? `${optionLabel} (${optionValue})` : optionLabel;
  }

  editingConditionValue(): string {
    return String(this.editingOption()?.visibleIf ?? '');
  }

  setConditionEditorMode(mode: OptionConditionEditorMode): void {
    this.activeEditorMode.set(mode);
  }

  setEditingConditionValue(value: string): void {
    const index = this.editingConditionIndex();
    if (index === null) {
      return;
    }
    const currentOptions = [...this.options()];
    if (!currentOptions[index]) {
      return;
    }
    currentOptions[index] = {
      ...currentOptions[index],
      visibleIf: String(value ?? '').trim(),
    };
    this.options.set(currentOptions);
    this.setValue(currentOptions);
  }

  getVisibleIfCompletions(): string[] {
    return Array.from(
      new Set([
        '{el1} == 1',
        '{el1} != {el2}',
        '{el1} == "LT"',
        '{el1} && {el2}',
        '{value} == "1"',
        '{item.value} == "1"',
        '{item.label} != ""',
        '{item.value} == {el1}',
        ...this.allElementPaths().map((path) => `{${path}}`),
      ]),
    ).sort();
  }

  private loadAllElementPaths(): void {
    const structureElements = Object.keys(this.structureService.getStructure()?.elements ?? {});
    const previewElements = Object.keys(
      this.structureService.getPreviewStructure()?.elements ?? {},
    );
    const runtimePaths = ['value', 'item', 'item.label', 'item.value', 'row', 'row.id'];
    this.allElementPaths.set(
      Array.from(new Set([...structureElements, ...previewElements, ...runtimePaths])).sort(),
    );
  }
}
