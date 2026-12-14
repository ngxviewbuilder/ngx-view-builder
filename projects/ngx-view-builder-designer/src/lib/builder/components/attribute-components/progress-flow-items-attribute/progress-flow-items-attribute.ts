import { builderTestId } from '../../../utils/builder-test-id';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import {
  Component,
  effect,
  input,
  OnInit,
  output,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { IProgressFlowItem } from '@ngxviewbuilder/runtime';
import { NvbIcon } from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'progress-flow-items-attribute',
  imports: [FormsModule, DragDropModule, NvbIcon, UiTranslatePipe],
  templateUrl: './progress-flow-items-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './progress-flow-items-attribute.scss',
})
export class ProgressFlowItemsAttribute implements OnInit {
  /** Test ids: `builder-progress-flow-items-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('progress-flow-items');

  items = signal<IProgressFlowItem[]>([]);
  property = input.required<PropertyModel>();
  onValueChange = output<PropertyModel>();

  constructor() {
    effect(() => {
      this.loadItems();
    });
  }

  ngOnInit(): void {
    this.loadItems();
  }

  loadItems(): void {
    const currentItems = Array.isArray(this.property()?.value)
      ? (this.property().value as IProgressFlowItem[])
      : [];

    this.items.set(
      currentItems.map((item, index) => ({
        id: String(item?.id ?? '').trim() || `step${index + 1}`,
        label: String(item?.label ?? ''),
        value: String(item?.value ?? ''),
        visibleIf: String(item?.visibleIf ?? '').trim(),
        disabledIf: String(item?.disabledIf ?? '').trim(),
        activeIf: String(item?.activeIf ?? '').trim(),
        completedIf: String(item?.completedIf ?? '').trim(),
      })),
    );
  }

  setValue(items: IProgressFlowItem[]): void {
    this.property().value = items;
    this.onValueChange.emit(this.property());
  }

  addItem(): void {
    const nextIndex = this.items().length + 1;
    const currentItems = [
      ...this.items(),
      {
        id: `step${nextIndex}`,
        label: `Step ${nextIndex}`,
        value: '',
        visibleIf: '',
        disabledIf: '',
        activeIf: '',
        completedIf: '',
      },
    ];

    this.items.set(currentItems);
    this.setValue(currentItems);
  }

  remove(index: number): void {
    const currentItems = [...this.items()];
    currentItems.splice(index, 1);
    this.reindexItems(currentItems);
    this.items.set(currentItems);
    this.setValue(currentItems);
  }

  onDrop(event: CdkDragDrop<IProgressFlowItem[]>): void {
    const currentItems = [...this.items()];
    moveItemInArray(currentItems, event.previousIndex, event.currentIndex);
    this.reindexItems(currentItems);
    this.items.set(currentItems);
    this.setValue(currentItems);
  }

  onItemChange(): void {
    const currentItems = this.items().map((item, index) => ({
      id: String(item?.id ?? '').trim() || `step${index + 1}`,
      label: String(item?.label ?? ''),
      value: String(item?.value ?? ''),
      visibleIf: String(item?.visibleIf ?? '').trim(),
      disabledIf: String(item?.disabledIf ?? '').trim(),
      activeIf: String(item?.activeIf ?? '').trim(),
      completedIf: String(item?.completedIf ?? '').trim(),
    }));

    this.items.set(currentItems);
    this.setValue(currentItems);
  }

  private reindexItems(items: IProgressFlowItem[]): void {
    items.forEach((item, index) => {
      item.id = String(item?.id ?? '').trim() || `step${index + 1}`;
    });
  }
}
