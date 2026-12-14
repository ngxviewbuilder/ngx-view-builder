import { builderTestId } from '../../../utils/builder-test-id';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  INavMenuItem,
  NavMenuItemKind,
  normalizeNavMenuItems,
  NvbIcon,
  PropertyModel,
  UiTranslatePipe,
} from '@ngxviewbuilder/runtime';

/** Editor for a Navigation menu's items: links, headings and dividers, in drag order. */
@Component({
  selector: 'nav-menu-items-attribute',
  imports: [FormsModule, DragDropModule, NvbIcon, UiTranslatePipe],
  templateUrl: './nav-menu-items-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './nav-menu-items-attribute.scss',
})
export class NavMenuItemsAttribute {
  /** Test ids: `builder-nav-menu-items-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('nav-menu-items');

  readonly kinds: { value: NavMenuItemKind; label: string; key: string }[] = [
    { value: 'link', label: 'Link', key: 'navMenuItem.kindLink' },
    { value: 'heading', label: 'Heading', key: 'navMenuItem.kindHeading' },
    { value: 'divider', label: 'Divider', key: 'navMenuItem.kindDivider' },
  ];

  items = signal<INavMenuItem[]>([]);
  property = input.required<PropertyModel>();
  onValueChange = output<PropertyModel>();

  constructor() {
    effect(() => {
      this.items.set(normalizeNavMenuItems(this.property()?.value));
    });
  }

  addItem(): void {
    const id = this.nextId();
    this.commit([...this.items(), { id, kind: 'link', label: 'New page', icon: '', route: '/', badge: '' }]);
  }

  remove(index: number): void {
    const next = [...this.items()];
    next.splice(index, 1);
    this.commit(next);
  }

  setKind(index: number, kind: NavMenuItemKind): void {
    const next = [...this.items()];
    next[index] = { ...next[index], kind };
    this.commit(next);
  }

  addChild(index: number): void {
    const next = [...this.items()];
    const parent = next[index];
    const children = [...(parent.children ?? [])];
    children.push({ id: `${parent.id}-${children.length + 1}`, kind: 'link', label: 'Sub-page', route: '/', badge: '' });
    next[index] = { ...parent, children };
    this.commit(next);
  }

  removeChild(index: number, childIndex: number): void {
    const next = [...this.items()];
    const children = [...(next[index].children ?? [])];
    children.splice(childIndex, 1);
    next[index] = { ...next[index], children: children.length ? children : undefined };
    this.commit(next);
  }

  onDrop(event: CdkDragDrop<INavMenuItem[]>): void {
    const next = [...this.items()];
    moveItemInArray(next, event.previousIndex, event.currentIndex);
    this.commit(next);
  }

  onItemChange(): void {
    this.commit(this.items());
  }

  private commit(items: INavMenuItem[]): void {
    const normalized = normalizeNavMenuItems(items);
    this.items.set(normalized);
    this.property().value = normalized;
    this.onValueChange.emit(this.property());
  }

  private nextId(): string {
    const taken = new Set(this.items().map((item) => item.id));
    let index = this.items().length + 1;
    while (taken.has(`item${index}`)) {
      index += 1;
    }
    return `item${index}`;
  }
}
