import { NgClass, NgStyle } from '@angular/common';
import {
  ChangeDetectorRef,
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  ViewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { NvbIcon } from '../../components/nvb-icon/nvb-icon';
import { ButtonModel } from '../../models/elements/button.model';
import { ElementActionService } from '../../services/element-action.service';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { DataService } from '../../services/data.service';
import { EventService } from '../../services/event.service';
import { DropdownCoordinatorService } from '../../services/dropdown-coordinator.service';
import { IElementActionConfig } from '../../interfaces/element/element-action.interface';

import { createElementTestId } from '../../utils/element-test-id';
import { buildElementRowRuntimeContext } from '../../utils/row-scope';
@Component({
  selector: 'button-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ElementWrapper, NgClass, NgStyle, DynamicTextPipe, NvbIcon],
  templateUrl: './button-element.html',
  styleUrl: './button-element.scss',
})
export class ButtonElement implements OnInit, OnDestroy {
  model = input.required<ButtonModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-button', 'button');

  @ViewChild('buttonTrigger')
  buttonTrigger?: ElementRef<HTMLButtonElement>;

  private elementActionService = inject(ElementActionService);

  private dataService = inject(DataService);

  private eventService = inject(EventService);

  private cdr = inject(ChangeDetectorRef);

  private elementRef = inject(ElementRef<HTMLElement>);

  private dropdownCoordinatorService = inject(DropdownCoordinatorService);

  private readonly dropdownId = `button-menu-${Math.random().toString(36).slice(2, 11)}`;

  private dropdownCoordinatorSubscription: Subscription | null = null;

  private readonly onPropertyChangedHandler = (event: any): void => {
    const dataPath = String(this.model()?.dataPath ?? '').trim();
    if (!dataPath) {
      return;
    }
    const changedPath = String(event?.payload?.elementNameOrPath ?? '').trim();
    if (changedPath !== dataPath) {
      return;
    }
    this.propertyVersion.update((version) => version + 1);
    this.cdr.markForCheck();
  };

  /**
   * The model is mutated in place when a property changes, so a computed that only read
   * model() would keep its old result. Reading it through this version keeps them fresh.
   */
  private readonly propertyVersion = signal(0);

  private readonly liveModel = computed(
    () => {
      this.propertyVersion();
      return this.model();
    },
    { equal: () => false },
  );

  menuOpen = signal(false);
  menuPosition = signal<'bottom' | 'top'>('bottom');
  menuStyle = signal<Record<string, string>>({});

  isMenuOpen = computed(() => this.menuOpen());

  menuActions = computed<IElementActionConfig[]>(() => {
    const configured = this.liveModel()?.menuActions;
    return Array.isArray(configured) ? configured.filter(Boolean) : [];
  });

  isMenuButton = computed(() => this.menuActions().length > 0);

  buttonText = computed(() => {
    if (this.isIconOnly()) {
      return '';
    }

    const configuredText = String(this.liveModel()?.text ?? '').trim();

    if (configuredText) {
      return configuredText;
    }

    const fallbackLabel = String(this.liveModel()?.label ?? '').trim();

    if (fallbackLabel) {
      return fallbackLabel;
    }

    return 'Button';
  });

  buttonIcon = computed(() => String(this.liveModel()?.icon ?? '').trim());

  badgeText = computed(() => String(this.liveModel()?.badge ?? '').trim());

  hasIcon = computed(() => this.buttonIcon().length > 0);

  hasBadge = computed(() => this.badgeText().length > 0);

  iconPosition = computed<'left' | 'right' | 'top' | 'bottom'>(() => {
    const position = String(this.liveModel()?.iconPosition ?? 'left')
      .trim()
      .toLowerCase();
    if (position === 'right') {
      return 'right';
    }
    if (position === 'top') {
      return 'top';
    }
    if (position === 'bottom') {
      return 'bottom';
    }
    return 'left';
  });

  buttonSize = computed<'small' | 'normal' | 'large'>(() => {
    const size = String(this.liveModel()?.size ?? 'normal')
      .trim()
      .toLowerCase();
    if (size === 'small') {
      return 'small';
    }
    if (size === 'large') {
      return 'large';
    }
    return 'normal';
  });

  isLoading = computed(() => Boolean(this.liveModel()?.loading));

  isIconOnly = computed(() => {
    if (this.hasBadge()) {
      return false;
    }
    if (Boolean(this.liveModel()?.iconOnly) && this.hasIcon()) {
      return true;
    }
    const configuredText = String(this.liveModel()?.text ?? '').trim();

    const configuredLabel = String(this.liveModel()?.label ?? '').trim();

    return this.hasIcon() && configuredText.length === 0 && configuredLabel.length === 0;
  });

  showText = computed(() => this.buttonText().length > 0);

  showVisual = computed(() => this.isLoading() || this.hasIcon());

  /**
   * What a screen reader says and the tooltip shows for a button drawn as an icon alone:
   * the caption it would have shown, never the technical name while a caption exists.
   */
  iconOnlyName = computed(() => {
    if (!this.isIconOnly()) {
      return null;
    }
    const text = String(this.liveModel()?.text ?? '').trim();
    const label = String(this.liveModel()?.label ?? '').trim();
    return text || label || String(this.liveModel()?.name ?? '').trim() || null;
  });

  shellClass = computed(() =>
    this.isIconOnly() ? 'nvb-button-shell nvb-button-shell--compact' : 'nvb-button-shell',
  );

  buttonClass = computed(() => {
    const variant = String(this.liveModel()?.variant ?? 'solid').trim();
    const tone = String(this.liveModel()?.tone ?? 'primary')
      .trim()
      .toLowerCase();
    const classNames = ['nvb-button'];
    if (variant === 'outline') {
      classNames.push('nvb-button--outline');
    } else if (variant === 'text') {
      classNames.push('nvb-button--text');
    } else {
      classNames.push('nvb-button--solid');
    }

    if (this.hasIcon()) {
      classNames.push('nvb-button--with-icon');
    }
    if (this.iconPosition() === 'right') {
      classNames.push('nvb-button--icon-right');
    } else if (this.iconPosition() === 'top') {
      classNames.push('nvb-button--icon-top');
    } else if (this.iconPosition() === 'bottom') {
      classNames.push('nvb-button--icon-bottom');
    } else {
      classNames.push('nvb-button--icon-left');
    }
    if (this.isIconOnly()) {
      classNames.push('nvb-button--icon-only');
    }
    if (this.isLoading()) {
      classNames.push('nvb-button--loading');
    }
    if (this.hasBadge()) {
      classNames.push('nvb-button--with-badge');
    }
    classNames.push(`nvb-button--tone-${tone || 'primary'}`);
    classNames.push(`nvb-button--size-${this.buttonSize()}`);
    return classNames.join(' ');
  });

  buttonStyle = computed(() => {
    const color = String(this.liveModel()?.color ?? '').trim();

    const textColor = String(this.liveModel()?.textColor ?? '').trim();

    const styleVars: Record<string, string> = {};

    if (color) {
      styleVars['--nvb-button-color'] = color;
    }

    if (textColor) {
      styleVars['--nvb-button-text-color'] = textColor;
      styleVars['--nvb-button-own-text-color'] = textColor;
    }

    const iconSize = Number(this.liveModel()?.iconSize);

    if (Number.isFinite(iconSize) && iconSize > 0) {
      styleVars['--nvb-button-icon-size'] = `${iconSize}px`;
    }

    const iconColor = String(this.liveModel()?.iconColor ?? '').trim();

    if (iconColor) {
      styleVars['--nvb-button-icon-color'] = iconColor;
    }

    return styleVars;
  });

  constructor() {
    this.dropdownCoordinatorSubscription =
      this.dropdownCoordinatorService.activeDropdownId$.subscribe((activeId) => {
        this.menuOpen.set(String(activeId ?? '').trim() === this.dropdownId);
      });
  }

  ngOnInit(): void {
    this.eventService.afterPropertyChanged.add(this.onPropertyChangedHandler);
  }

  ngOnDestroy(): void {
    this.dropdownCoordinatorSubscription?.unsubscribe();
    this.dropdownCoordinatorSubscription = null;
    this.eventService.afterPropertyChanged.remove(this.onPropertyChangedHandler);
    this.closeMenu();
  }

  onButtonClick(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();

    if (this.liveModel().disabled || this.liveModel().readOnly) {
      return;
    }

    if (this.isMenuButton()) {
      this.toggleMenu();
      return;
    }

    void this.runButtonActions();
  }

  async onMenuActionClick(action: IElementActionConfig, event: MouseEvent): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    if (this.liveModel().disabled || this.liveModel().readOnly) {
      return;
    }
    const runtimeContext = this.buildRuntimeContext();
    await this.elementActionService.runAction(this.model(), action, runtimeContext);
    this.closeMenu();
  }

  resolveMenuActionLabel(action: IElementActionConfig, index: number): string {
    const configured = String(action?.label ?? '').trim();
    if (configured) {
      return configured;
    }
    const type = String(action?.type ?? '')
      .trim()
      .toLowerCase();
    if (type === 'navigate') {
      return 'Navigate';
    }
    if (type === 'datasource') {
      return 'Run data source';
    }
    if (type === 'setvalue') {
      return 'Set value';
    }
    if (type === 'reloadelements') {
      return 'Reload elements';
    }
    if (type === 'dialog') {
      return 'Dialog';
    }
    if (type === 'toast') {
      return 'Show toast';
    }
    return `Action ${index + 1}`;
  }

  resolveMenuActionIcon(action: IElementActionConfig): string {
    const configured = String(action?.icon ?? '').trim();
    if (configured) {
      return configured;
    }
    const type = String(action?.type ?? '')
      .trim()
      .toLowerCase();
    if (type === 'navigate') {
      return 'open_in_new';
    }
    if (type === 'datasource') {
      return 'database';
    }
    if (type === 'setvalue') {
      return 'edit_note';
    }
    if (type === 'reloadelements') {
      return 'refresh';
    }
    if (type === 'dialog') {
      return 'web_asset';
    }
    if (type === 'toast') {
      return 'notifications';
    }
    return '';
  }

  @HostListener('document:pointerdown', ['$event'])
  onDocumentPointerDown(event: Event): void {
    if (!this.isMenuOpen()) {
      return;
    }
    const host = this.elementRef.nativeElement;
    const target = event.target as Node | null;
    if (host && target && !host.contains(target)) {
      this.closeMenu();
    }
  }

  @HostListener('document:keydown.escape')
  onDocumentEscape(): void {
    this.closeMenu();
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    if (!this.isMenuOpen()) {
      return;
    }
    this.calculateMenuPosition();
  }

  @HostListener('document:scroll')
  onDocumentScroll(): void {
    if (!this.isMenuOpen()) {
      return;
    }
    this.calculateMenuPosition();
  }

  private async runButtonActions(): Promise<void> {
    const runtimeContext = this.buildRuntimeContext();

    await this.elementActionService.runActions(
      this.model(),

      this.liveModel().events ?? [],

      'click',

      runtimeContext,
    );

    await this.elementActionService.runActions(
      this.model(),

      this.liveModel().events ?? [],

      'submit',

      runtimeContext,
    );
  }

  private buildRuntimeContext(): Record<string, unknown> {
    const selectedItems = this.ensureArray(this.dataService.getValue('__table.selectedItems'));
    const selectedRows = this.ensureArray(this.dataService.getValue('__table.selectedRows'));
    const selectedKeys = this.ensureArray(this.dataService.getValue('__table.selectedKeys'));
    const selectedCount = Number(
      this.dataService.getValue('__table.selectedCount') ?? selectedRows.length,
    );
    // A button inside a dynamicPanel or dynamicTable row acts on that row: `{row.id}`,
    // `{panel.id}`, `{index}` and the sibling field names resolve against it.
    const rowContext =
      buildElementRowRuntimeContext(this.model(), (dataPath) => this.dataService.getValue(dataPath)) ?? {};
    return {
      item: null,
      row: null,
      ...rowContext,
      selectedItems,
      selectedRows,
      selectedKeys,
      selectedCount: Number.isFinite(selectedCount) ? selectedCount : selectedRows.length,
      table: this.dataService.getValue('__table') ?? null,
    };
  }

  private ensureArray(value: unknown): unknown[] {
    return Array.isArray(value) ? value : [];
  }

  private toggleMenu(): void {
    if (this.isMenuOpen()) {
      this.closeMenu();
      return;
    }

    this.calculateMenuPosition();
    this.dropdownCoordinatorService.requestOpen(this.dropdownId);
  }

  private closeMenu(): void {
    this.dropdownCoordinatorService.requestClose(this.dropdownId);
  }

  private calculateMenuPosition(): void {
    const triggerElement = this.buttonTrigger?.nativeElement;

    if (
      typeof window === 'undefined' ||
      !triggerElement ||
      typeof triggerElement.getBoundingClientRect !== 'function'
    ) {
      this.menuPosition.set('bottom');
      this.menuStyle.set({
        minWidth: '180px',
      });
      return;
    }

    const triggerRect = triggerElement.getBoundingClientRect();
    const viewportPadding = 8;
    const verticalGap = 6;
    const viewportWidth = Math.max(window.innerWidth ?? 0, 0);
    const minWidth = Math.max(180, Math.round(triggerRect.width));
    const estimatedMenuHeight = Math.max(96, this.menuActions().length * 40 + 16);
    const spaceBelow = window.innerHeight - triggerRect.bottom - viewportPadding;
    const spaceAbove = triggerRect.top - viewportPadding;
    const shouldOpenUp = spaceBelow < Math.min(estimatedMenuHeight, 220) && spaceAbove > spaceBelow;
    const minLeft = viewportPadding;
    const maxLeft = Math.max(minLeft, viewportWidth - minWidth - viewportPadding);
    const left = Math.min(Math.max(Math.round(triggerRect.left), minLeft), maxLeft);

    this.menuPosition.set(shouldOpenUp ? 'top' : 'bottom');
    this.menuStyle.set({
      position: 'fixed',
      left: `${left}px`,
      top: `${Math.round(shouldOpenUp ? triggerRect.top - verticalGap : triggerRect.bottom + verticalGap)}px`,
      minWidth: `${minWidth}px`,
      zIndex: 'var(--nvb-floating-overlay-z-index, 1400)',
    });
  }
}
