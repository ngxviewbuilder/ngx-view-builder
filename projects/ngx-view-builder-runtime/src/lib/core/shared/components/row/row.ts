import { toTestIdToken } from '../../utils/element-test-id';
import { Component, inject, input, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { DropIndicatorService } from '../../services/drop-indicator.service';
import { EventService } from '../../services/event.service';
import { NgClass } from '@angular/common';
import { DragAndDropService } from '../../services/drag-and-drop.service';
import { RowModel } from '../../models/structure/row.model';
import { ElementBaseModel } from '../../models/structure/element-base.model';
import { DragAutoScrollService } from '../../services/drag-auto-scroll.service';
import {
  describeDragEvent,
  isDragDebugEnabled,
  logDragDebug,
  logDragDebugThrottled,
} from '../../utils/drag-debug';

@Component({
  selector: 'row',
  imports: [NgClass],
  templateUrl: './row.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './row.scss',
})
export class ElementContentRow implements OnInit, OnDestroy {
  readonly dragDebugEnabled = isDragDebugEnabled();
  private readonly onDragStartHandler = (): void => {
    this.dropOverlay = true;
  };
  private readonly onDragEndHandler = (): void => {
    this.dropOverlay = false;
  };
  private readonly onDropHandler = (): void => {
    this.dropOverlay = false;
  };
  private readonly onAfterPropertyChangedHandler = (): void => {
    this.updateGroupedLockState();
  };

  model = input<RowModel>(null);

  rows = input<RowModel[]>(null);

  index = input<number>(null);

  /**
   * The row's test id token: the name of its first element, which stays the same across
   * reloads (the row's uuid is drawn fresh every time a view is opened).
   */
  rowTestToken(): string {
    const first = this.model()?.columns?.find((column) => column?.elementRef)?.elementRef;
    return toTestIdToken(first) || String(this.index() ?? '');
  }

  isTemplateElement = input<boolean>(false);

  rowLength = input<number>(null);

  parentPath = input<string[]>([]);

  parentElement = input<ElementBaseModel>(null);

  dropOverlay: boolean = false;

  readonly dropIndicator = inject(DropIndicatorService);

  hoveredTopElementName: string = null;

  hoveredBottomElementName: string = null;

  groupedLocked = false;

  constructor(
    private eventService: EventService,
    private dragAndDropService: DragAndDropService,
    private dragAutoScrollService: DragAutoScrollService,
  ) {}

  get rowJustifyContent(): string | null {
    const normalized = String(this.parentElement()?.['contentJustify'] ?? '').trim();
    return normalized || null;
  }

  get rowAlignItems(): string | null {
    const normalized = String(this.parentElement()?.['contentAlign'] ?? '').trim();
    return normalized || null;
  }

  get rowGap(): string | null {
    const rawGap = String(this.parentElement()?.['contentGap'] ?? '').trim();
    if (!rawGap) {
      return null;
    }
    if (/^-?\d+(\.\d+)?$/.test(rawGap)) {
      return `${rawGap}px`;
    }
    return rawGap;
  }

  get rowDisplay(): 'flex' | 'grid' {
    const normalized = String(this.parentElement()?.['contentDisplay'] ?? '')
      .trim()
      .toLowerCase();
    return normalized === 'grid' ? 'grid' : 'flex';
  }

  get rowFlexDirection(): string | null {
    if (this.rowDisplay !== 'flex') {
      return null;
    }
    const normalized = String(this.parentElement()?.['flexDirection'] ?? '')
      .trim()
      .toLowerCase();
    return normalized === 'column' ? 'column' : 'row';
  }

  get rowFlexWrap(): string | null {
    return this.rowDisplay === 'flex' ? 'wrap' : null;
  }

  get rowGridTemplateColumns(): string | null {
    if (this.rowDisplay !== 'grid') {
      return null;
    }
    const raw = String(this.parentElement()?.['gridTemplateColumns'] ?? '').trim();
    return raw || null;
  }

  get rowGridAutoRows(): string | null {
    if (this.rowDisplay !== 'grid') {
      return null;
    }
    const raw = String(this.parentElement()?.['gridAutoRows'] ?? '').trim();
    return raw || null;
  }

  ngOnInit(): void {
    this.dropOverlay = this.dragAutoScrollService.isDragging();
    this.eventService.onDragStart.add(this.onDragStartHandler);
    this.eventService.onDragEnd.add(this.onDragEndHandler);
    this.eventService.onDrop.add(this.onDropHandler);
    this.eventService.afterPropertyChanged.add(this.onAfterPropertyChangedHandler);
    this.updateGroupedLockState();
  }
  ngOnDestroy(): void {
    this.eventService.onDragStart.remove(this.onDragStartHandler);
    this.eventService.onDragEnd.remove(this.onDragEndHandler);
    this.eventService.onDrop.remove(this.onDropHandler);
    this.eventService.afterPropertyChanged.remove(this.onAfterPropertyChangedHandler);
  }

  showTopDropGutter(): boolean {
    return Number(this.index()) === 0;
  }

  onDragOverTop(event: DragEvent): void {
    if (this.isGroupedLocked()) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    logDragDebugThrottled('row', 'dragover-top', {
      rowUuid: String(this.model()?.uuid ?? ''),
      ...describeDragEvent(event),
    });
    this.hoveredTopElementName = this.model().uuid;
    this.hoveredBottomElementName = null;
    this.dropIndicator.setTarget(this, this.parentElement());
  }

  onDragLeavTop(event: DragEvent): void {
    if (this.isGroupedLocked()) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.hoveredTopElementName = null;
    this.dropIndicator.clearTarget(this);
  }

  onDropTop(event: DragEvent): void {
    if (this.isGroupedLocked()) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    logDragDebug('row', 'drop-top', {
      rowUuid: String(this.model()?.uuid ?? ''),
      ...describeDragEvent(event),
    });
    this.dragAndDropService.onRowDrop(
      event,
      this.parentElement(),
      this.index(),
      this.rows(),
      'top',
    );
    this.hoveredTopElementName = null;
    this.hoveredBottomElementName = null;
  }

  onDragOverBottom(event: DragEvent): void {
    if (this.isGroupedLocked()) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    logDragDebugThrottled('row', 'dragover-bottom', {
      rowUuid: String(this.model()?.uuid ?? ''),
      ...describeDragEvent(event),
    });
    this.hoveredBottomElementName = this.model().uuid;
    this.hoveredTopElementName = null;
    this.dropIndicator.setTarget(this, this.parentElement());
  }

  onDragLeavBottom(event: DragEvent): void {
    if (this.isGroupedLocked()) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.hoveredBottomElementName = null;
    this.dropIndicator.clearTarget(this);
  }

  onDropBottom(event: DragEvent): void {
    if (this.isGroupedLocked()) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    logDragDebug('row', 'drop-bottom', {
      rowUuid: String(this.model()?.uuid ?? ''),
      ...describeDragEvent(event),
    });
    this.dragAndDropService.onRowDrop(
      event,
      this.parentElement(),
      this.index(),
      this.rows(),
      'bottom',
    );
    this.hoveredTopElementName = null;
    this.hoveredBottomElementName = null;
  }

  isTopDropActive(): boolean {
    return this.hoveredTopElementName === this.model()?.uuid;
  }

  isBottomDropActive(): boolean {
    return this.hoveredBottomElementName === this.model()?.uuid;
  }

  isGroupedLocked(): boolean {
    return false;
  }

  private updateGroupedLockState(): void {
    this.groupedLocked = false;
  }
}
