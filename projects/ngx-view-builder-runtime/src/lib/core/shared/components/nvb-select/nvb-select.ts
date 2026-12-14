import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  inject,
  OnDestroy,
  Output,
  QueryList,
  signal,
  ViewChild,
  ViewChildren,
  forwardRef,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Subscription } from 'rxjs';
import { resolveFixedViewport } from '../../utils/fixed-viewport';
import { DropdownCoordinatorService } from '../../services/dropdown-coordinator.service';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';
import { INvbSelectOption } from './nvb-select.types';
import { toTestIdToken } from '../../utils/element-test-id';

@Component({
  selector: 'nvb-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiTranslatePipe],
  templateUrl: './nvb-select.html',
  styleUrl: './nvb-select.scss',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => NvbSelect),
      multi: true,
    },
  ],
})
export class NvbSelect implements ControlValueAccessor, AfterViewInit, OnDestroy {
  @ViewChild('nativeSelect', { static: true }) nativeSelectRef!: ElementRef<HTMLSelectElement>;
  @ViewChild('triggerButton', { static: true }) triggerButtonRef!: ElementRef<HTMLButtonElement>;
  @ViewChild('menuRef') menuRef?: ElementRef<HTMLDivElement>;
  @ViewChild('filterInput') filterInputRef?: ElementRef<HTMLInputElement>;
  @ViewChildren('optionButton') optionButtonRefs?: QueryList<ElementRef<HTMLButtonElement>>;

  @Input()
  set value(value: unknown) {
    this.internalValue = this.normalizeValue(value);
    this.syncNativeValue();
    this.syncFromNativeOptions();
    queueMicrotask(() => this.syncFromNativeOptions());
  }
  get value(): string {
    return this.internalValue;
  }

  @Input()
  set disabled(value: boolean | string | null | undefined) {
    this.inputDisabled = this.coerceBoolean(value);
    this.syncDisabledState();
  }

  @Input()
  set required(value: boolean | string | null | undefined) {
    this.inputRequired = this.coerceBoolean(value);
    this.syncRequiredState();
  }

  /**
   * Whether the menu carries a filter box. `'auto'` shows one once the list is long
   * enough to be worth searching, which is the point of it - a three-option menu reads
   * faster than a search field does.
   */
  @Input()
  set filterable(value: boolean | string | null | undefined) {
    const normalized = String(value ?? '').trim().toLowerCase();
    this.filterMode = normalized === 'auto' ? 'auto' : this.coerceBoolean(value);
  }

  @Input()
  set filterThreshold(value: number | string | null | undefined) {
    const parsed = Number(value);
    this.filterThresholdValue = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 11;
  }

  /**
   * Turns the control into a combo box: the options are suggestions rather than the only
   * answers, and whatever is typed into the filter box can be committed as the value.
   * This is what replaces the native `<datalist>` inputs.
   */
  @Input()
  set allowCustomValue(value: boolean | string | null | undefined) {
    this.customValueAllowed = this.coerceBoolean(value);
  }
  get allowCustomValue(): boolean {
    return this.customValueAllowed;
  }

  @Input() placeholder = '';

  /**
   * Base for this picker's test ids: the trigger gets `-trigger`, the filter box
   * `-search` and each option `-option-<value>`, so a test can open the menu and pick by
   * value. The host's own data-testid stays whatever the parent template sets.
   */
  @Input() testId = '';

  optionTestId(option: INvbSelectOption): string | null {
    return this.testId ? `${this.testId}-option-${toTestIdToken(option?.value) || 'empty'}` : null;
  }

  @Output() valueChange = new EventEmitter<string>();
  @Output() change = new EventEmitter<Event>();
  @Output() focus = new EventEmitter<FocusEvent>();
  @Output() blur = new EventEmitter<FocusEvent>();

  options = signal<INvbSelectOption[]>([]);
  filterQuery = signal<string>('');
  /** A combo box opens with its own value in the box; that text must not filter yet. */
  filterTouched = signal<boolean>(false);
  selectedLabel = signal<string>('');

  /**
   * The host's aria-label, read out inside the trigger before the value instead of replacing
   * it, so the button's name ("Rows per page 8") contains the text it shows.
   */
  readonly hostAriaLabel = signal<string>('');
  isPlaceholder = signal<boolean>(true);
  isOpen = signal<boolean>(false);
  activeIndex = signal<number>(-1);
  menuLeft = signal<number>(0);
  menuTop = signal<number>(0);
  menuWidth = signal<number | null>(null);
  menuMaxHeight = signal<number>(280);
  menuPlacement = signal<'top' | 'bottom'>('bottom');
  readonly menuId = `nvb-select-menu-${Math.random().toString(36).slice(2, 9)}`;
  readonly optionIdPrefix = `nvb-select-option-${Math.random().toString(36).slice(2, 9)}-`;

  private hostObserver: MutationObserver | null = null;
  private optionsObserver: MutationObserver | null = null;
  private removeGlobalListeners: (() => void) | null = null;
  private forwardedHostClasses = new Set<string>();

  /** Host attributes mirrored onto each inner element, so only those are ever taken back. */
  private readonly forwardedHostAttributes = new WeakMap<HTMLElement, Set<string>>();
  private internalValue = '';
  private filterMode: boolean | 'auto' = 'auto';
  // A filter box from the eleventh option on: ten or fewer read faster without one.
  private filterThresholdValue = 11;
  private customValueAllowed = false;
  /** Enter takes the highlighted option only once the arrows have been used. */
  private hasNavigatedMenu = false;
  private inputDisabled = false;
  private controlDisabled = false;
  private inputRequired = false;
  private syncInProgress = false;
  private readonly menuViewportPadding = 8;
  private readonly menuVerticalGap = 6;
  private readonly menuDefaultMaxHeight = 280;
  private readonly menuMinHeight = 96;
  private onChangeCallback: (value: string) => void = () => {};
  private onTouchedCallback: () => void = () => {};
  private cdr = inject(ChangeDetectorRef);
  private dropdownCoordinatorService = inject(DropdownCoordinatorService);
  private dropdownCoordinatorSubscription: Subscription | null = null;
  private dropdownId = `nvb-select-${Math.random().toString(36).slice(2, 11)}`;

  constructor(private hostRef: ElementRef<HTMLElement>) {}

  ngAfterViewInit(): void {
    this.dropdownCoordinatorSubscription =
      this.dropdownCoordinatorService.activeDropdownId$.subscribe((activeId) => {
        if (!this.isOpen()) {
          return;
        }
        if (activeId === this.dropdownId) {
          return;
        }
        this.closeMenu();
      });
    this.setupObservers();
    this.setupGlobalListeners();
    queueMicrotask(() => {
      this.syncProjectedState();
      this.syncFromNativeOptions();
    });
  }

  ngOnDestroy(): void {
    this.hostObserver?.disconnect();
    this.optionsObserver?.disconnect();
    this.removeGlobalListeners?.();
    this.dropdownCoordinatorSubscription?.unsubscribe();
    this.dropdownCoordinatorSubscription = null;
    this.dropdownCoordinatorService.requestClose(this.dropdownId);
  }

  writeValue(value: unknown): void {
    this.internalValue = this.normalizeValue(value);
    this.syncNativeValue();
    this.syncFromNativeOptions();
    queueMicrotask(() => this.syncFromNativeOptions());
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChangeCallback = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouchedCallback = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.controlDisabled = Boolean(isDisabled);
    this.syncDisabledState();
  }

  onNativeChange(event: Event): void {
    const nextValue = this.normalizeValue((event.target as HTMLSelectElement | null)?.value);
    this.internalValue = nextValue;
    this.syncFromNativeOptions();
    this.onChangeCallback(nextValue);
    this.valueChange.emit(nextValue);
    this.change.emit(event);
  }

  onTriggerFocus(event: FocusEvent): void {
    this.focus.emit(event);
  }

  onTriggerBlur(event: FocusEvent): void {
    this.onTouchedCallback();
    this.blur.emit(event);
    queueMicrotask(() => {
      if (!this.containsNode(this.resolveActiveNode())) {
        this.closeMenu();
      }
    });
  }

  onTriggerClick(event: MouseEvent): void {
    event.preventDefault();
    if (this.isDisabled()) {
      return;
    }
    this.isOpen() ? this.closeMenu() : this.openMenu();
  }

  onTriggerKeydown(event: KeyboardEvent): void {
    if (this.isDisabled()) {
      return;
    }
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (!this.isOpen()) {
          this.openMenu();
          return;
        }
        this.moveActive(1);
        return;
      case 'ArrowUp':
        event.preventDefault();
        if (!this.isOpen()) {
          this.openMenu();
          return;
        }
        this.moveActive(-1);
        return;
      case 'Home':
        if (!this.isOpen()) {
          return;
        }
        event.preventDefault();
        this.moveToEdge(1);
        return;
      case 'End':
        if (!this.isOpen()) {
          return;
        }
        event.preventDefault();
        this.moveToEdge(-1);
        return;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (!this.isOpen()) {
          this.openMenu();
          return;
        }
        this.selectActiveOption();
        return;
      case 'Tab':
        this.closeMenu();
        return;
      case 'Escape':
        if (!this.isOpen()) {
          return;
        }
        event.preventDefault();
        this.closeMenu();
        return;
      default:
        return;
    }
  }

  onOptionMouseDown(index: number, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.isDisabled()) {
      return;
    }
    this.commitOptionSelection(index);
  }

  onOptionClick(index: number, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.isDisabled() || !this.isOpen()) {
      return;
    }
    this.commitOptionSelection(index);
  }

  /** The options the menu is currently showing, after the filter box has had its say. */
  visibleOptions(): INvbSelectOption[] {
    const query = this.filterQuery().trim().toLowerCase();
    if (!query || !this.filterTouched() || !this.isFilterVisible()) {
      return this.options();
    }
    return this.options().filter(
      (option) =>
        option.label.toLowerCase().includes(query) || option.value.toLowerCase().includes(query),
    );
  }

  isFilterVisible(): boolean {
    if (this.customValueAllowed) {
      return true;
    }
    if (this.filterMode === true) {
      return true;
    }
    if (this.filterMode === false) {
      return false;
    }
    return this.options().length >= this.filterThresholdValue;
  }

  onFilterInput(event: Event): void {
    const raw = String((event.target as HTMLInputElement | null)?.value ?? '');
    this.filterQuery.set(raw);
    this.filterTouched.set(true);
    this.hasNavigatedMenu = false;
    const visible = this.visibleOptions();
    this.activeIndex.set(visible.length > 0 ? this.findNearestEnabledIndex(0, 1) : -1);
    this.updateMenuPosition();
  }

  onFilterKeydown(event: KeyboardEvent): void {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.moveActive(1);
        return;
      case 'ArrowUp':
        event.preventDefault();
        this.moveActive(-1);
        return;
      case 'Enter':
        event.preventDefault();
        // A highlighted option wins only if the arrows put it there; otherwise the
        // typed text is what the person meant, which is the whole point of free entry.
        if (this.hasNavigatedMenu && this.activeIndex() >= 0) {
          this.commitOptionSelection(this.activeIndex());
          return;
        }
        if (this.customValueAllowed) {
          this.commitCustomValue(this.filterQuery());
          this.closeMenu();
          this.triggerButtonRef.nativeElement.focus();
          return;
        }
        if (this.activeIndex() >= 0) {
          this.commitOptionSelection(this.activeIndex());
        }
        return;
      case 'Escape':
        event.preventDefault();
        this.closeMenu();
        this.triggerButtonRef.nativeElement.focus();
        return;
      case 'Tab':
        if (this.customValueAllowed) {
          this.commitCustomValue(this.filterQuery());
        }
        this.closeMenu();
        return;
      default:
        return;
    }
  }

  onFilterBlur(): void {
    queueMicrotask(() => {
      if (this.containsNode(this.resolveActiveNode())) {
        return;
      }
      if (this.customValueAllowed) {
        this.commitCustomValue(this.filterQuery());
      }
      this.closeMenu();
    });
  }

  optionId(index: number): string {
    return `${this.optionIdPrefix}${index}`;
  }

  activeDescendantId(): string | null {
    if (!this.isOpen() || this.activeIndex() < 0) {
      return null;
    }
    return this.optionId(this.activeIndex());
  }

  @HostListener('document:mousedown', ['$event'])
  onDocumentMouseDown(event: MouseEvent): void {
    if (!this.isOpen()) {
      return;
    }
    const target = event.target as Node | null;
    if (this.containsNode(target)) {
      return;
    }
    this.closeMenu();
  }

  @HostListener('document:keydown.escape', ['$event'])
  onDocumentEscape(event: Event): void {
    if (!this.isOpen()) {
      return;
    }
    event.preventDefault();
    this.closeMenu();
    this.triggerButtonRef.nativeElement.focus();
  }

  private syncProjectedState(): void {
    if (this.syncInProgress) {
      return;
    }
    this.syncInProgress = true;
    try {
      this.forwardHostClasses();
      this.hostAriaLabel.set(this.hostRef.nativeElement.getAttribute('aria-label') ?? '');
      this.forwardHostAttributesTo(
        this.triggerButtonRef.nativeElement,
        (name) => name === 'aria-label',
      );
      // The native select is hidden from assistive tech and the tab order; a host aria-* or
      // tabindex belongs on the trigger only.
      this.forwardHostAttributesTo(
        this.nativeSelectRef.nativeElement,
        (name) => name.startsWith('aria-') || name === 'tabindex' || name === 'role',
      );
      this.syncDisabledState();
      this.syncRequiredState();
      this.syncNativeValue();
    } finally {
      this.syncInProgress = false;
    }
  }

  private forwardHostClasses(): void {
    const triggerElement = this.triggerButtonRef?.nativeElement;
    const nativeSelectElement = this.nativeSelectRef?.nativeElement;
    if (!triggerElement || !nativeSelectElement) {
      return;
    }
    const hostClasses = Array.from(this.hostRef.nativeElement.classList).filter((token) =>
      this.shouldForwardHostClass(token),
    );
    const nextForwardedClasses = new Set(hostClasses);

    this.forwardedHostClasses.forEach((className) => {
      if (nextForwardedClasses.has(className)) {
        return;
      }
      triggerElement.classList.remove(className);
      nativeSelectElement.classList.remove(className);
    });

    nextForwardedClasses.forEach((className) => {
      triggerElement.classList.add(className);
      nativeSelectElement.classList.add(className);
    });

    this.forwardedHostClasses = nextForwardedClasses;
  }

  private shouldForwardHostClass(token: string): boolean {
    const normalized = String(token ?? '').trim();
    if (!normalized) {
      return false;
    }
    if (normalized.startsWith('ng-') || normalized.startsWith('input-ng-')) {
      return false;
    }
    return true;
  }

  /**
   * Mirrors the host's attributes (spellcheck, aria-label, the parent's `_ngcontent` scope
   * so its styles reach the trigger, ...) onto an inner element. Only what was forwarded
   * before is ever removed: the element's own attributes (`data-testid`, `aria-haspopup`,
   * `aria-expanded`, `tabindex`, `aria-hidden`) stay, which a test or a screen reader needs.
   */
  private forwardHostAttributesTo(target: HTMLElement, skip: (name: string) => boolean): void {
    const previous = this.forwardedHostAttributes.get(target) ?? new Set<string>();
    const next = new Set<string>();

    Array.from(this.hostRef.nativeElement.attributes).forEach((attribute) => {
      const name = attribute.name;
      if (
        name === 'class' ||
        name === 'style' ||
        name === 'value' ||
        name === 'id' ||
        name === 'data-testid' ||
        name.startsWith('_nghost-') ||
        skip(name)
      ) {
        return;
      }
      next.add(name);
      if (target.getAttribute(name) !== attribute.value) {
        target.setAttribute(name, attribute.value);
      }
    });

    previous.forEach((name) => {
      if (!next.has(name)) {
        target.removeAttribute(name);
      }
    });

    this.forwardedHostAttributes.set(target, next);
  }

  private syncNativeValue(): void {
    const selectElement = this.nativeSelectRef?.nativeElement;
    if (!selectElement) {
      return;
    }
    if (selectElement.value !== this.internalValue) {
      selectElement.value = this.internalValue;
    }
  }

  private syncDisabledState(): void {
    const selectElement = this.nativeSelectRef?.nativeElement;
    const triggerElement = this.triggerButtonRef?.nativeElement;
    if (!selectElement || !triggerElement) {
      return;
    }
    const disabled = this.isDisabled();
    selectElement.disabled = disabled;
    triggerElement.disabled = disabled;
  }

  private syncRequiredState(): void {
    const selectElement = this.nativeSelectRef?.nativeElement;
    if (!selectElement) {
      return;
    }
    selectElement.required = Boolean(this.inputRequired);
  }

  private isDisabled(): boolean {
    return this.inputDisabled || this.controlDisabled;
  }

  private setupObservers(): void {
    this.hostObserver?.disconnect();
    this.optionsObserver?.disconnect();

    this.hostObserver = new MutationObserver(() => {
      this.runInZone(() => {
        this.syncProjectedState();
      });
    });
    this.hostObserver.observe(this.hostRef.nativeElement, {
      attributes: true,
    });

    const selectElement = this.nativeSelectRef.nativeElement;
    this.optionsObserver = new MutationObserver(() => {
      this.runInZone(() => {
        this.syncFromNativeOptions();
      });
    });
    this.optionsObserver.observe(selectElement, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
    });
  }

  private syncFromNativeOptions(): void {
    const selectElement = this.nativeSelectRef?.nativeElement;
    if (!selectElement) {
      return;
    }
    const nextOptions: INvbSelectOption[] = Array.from(selectElement.options).map((option) => ({
      value: String(option.value ?? ''),
      label: String(option.label ?? option.textContent ?? ''),
      disabled: Boolean(option.disabled),
    }));
    this.options.set(nextOptions);

    if (nextOptions.length === 0) {
      this.selectedLabel.set(this.customValueAllowed ? this.internalValue || this.placeholder : '');
      this.isPlaceholder.set(this.internalValue === '');
      this.activeIndex.set(-1);
      return;
    }

    const nativeValue = this.normalizeValue(selectElement.value);
    const hasCurrent = nextOptions.some((option) => option.value === this.internalValue);
    if (this.customValueAllowed && !hasCurrent) {
      this.selectedLabel.set(this.internalValue || this.placeholder);
      this.isPlaceholder.set(this.internalValue === '');
      this.activeIndex.set(-1);
      return;
    }
    if (!hasCurrent && !this.internalValue && nativeValue) {
      this.internalValue = nativeValue;
    }

    const selectedIndex = nextOptions.findIndex((option) => option.value === this.internalValue);
    const nativeSelectedIndex = nextOptions.findIndex((option) => option.value === nativeValue);
    const resolvedSelectedIndex = selectedIndex >= 0 ? selectedIndex : nativeSelectedIndex;
    const selectedOption =
      resolvedSelectedIndex >= 0 ? nextOptions[resolvedSelectedIndex] : nextOptions[0];
    this.selectedLabel.set(String(selectedOption?.label ?? ''));
    this.isPlaceholder.set(
      resolvedSelectedIndex >= 0
        ? nextOptions[resolvedSelectedIndex]?.value === ''
        : nativeValue === '',
    );

    if (
      this.activeIndex() < 0 ||
      this.activeIndex() >= nextOptions.length ||
      nextOptions[this.activeIndex()]?.disabled
    ) {
      this.activeIndex.set(
        this.findNearestEnabledIndex(resolvedSelectedIndex >= 0 ? resolvedSelectedIndex : 0, 1),
      );
    }
  }

  private openMenu(): void {
    if (this.isDisabled()) {
      return;
    }

    this.updateMenuPosition();

    this.dropdownCoordinatorService.requestClose();
    this.dropdownCoordinatorService.requestOpen(this.dropdownId);
    this.isOpen.set(true);
    // A combo box opens on the value it already holds, ready to be typed over.
    this.filterQuery.set(this.customValueAllowed ? this.internalValue : '');
    this.filterTouched.set(false);
    this.hasNavigatedMenu = false;
    const visible = this.visibleOptions();
    const selectedIndex = visible.findIndex((option) => option.value === this.internalValue);
    this.activeIndex.set(this.findNearestEnabledIndex(selectedIndex >= 0 ? selectedIndex : 0, 1));
    this.cdr.detectChanges();
    this.updateMenuPosition();
    queueMicrotask(() => {
      this.updateMenuPosition();
      this.ensureActiveOptionVisible();
      const filterElement = this.filterInputRef?.nativeElement;
      filterElement?.focus();
      filterElement?.select();
    });
  }

  private closeMenu(): void {
    this.isOpen.set(false);
    this.filterQuery.set('');
    this.filterTouched.set(false);
    this.hasNavigatedMenu = false;
    this.dropdownCoordinatorService.requestClose(this.dropdownId);
  }

  /** Stores text that matches no option, which only a combo box is allowed to do. */
  private commitCustomValue(rawValue: string): void {
    const nextValue = this.normalizeValue(rawValue);
    if (nextValue === this.internalValue) {
      return;
    }
    this.internalValue = nextValue;
    this.syncNativeValue();
    this.syncFromNativeOptions();
    this.onChangeCallback(nextValue);
    this.valueChange.emit(nextValue);
    this.change.emit(new Event('change'));
    this.cdr.markForCheck();
  }

  private setupGlobalListeners(): void {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      return;
    }
    const onScroll = (): void => {
      if (!this.isOpen()) {
        return;
      }
      this.runInZone(() => {
        this.updateMenuPosition();
      });
    };
    const onResize = (): void => {
      if (!this.isOpen()) {
        return;
      }
      this.runInZone(() => {
        this.updateMenuPosition();
      });
    };
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    this.removeGlobalListeners = (): void => {
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }

  private updateMenuPosition(): void {
    if (typeof window === 'undefined' || !this.triggerButtonRef?.nativeElement) {
      return;
    }
    const triggerRect = this.triggerButtonRef.nativeElement.getBoundingClientRect();
    const measuredMenuHeight = this.menuRef?.nativeElement?.offsetHeight ?? 0;
    const estimatedMenuHeight = Math.max(
      measuredMenuHeight,
      Math.min(
        Math.max(this.visibleOptions().length * 36 + 12 + (this.isFilterVisible() ? 44 : 0), 80),
        this.menuDefaultMaxHeight,
      ),
    );
    const viewportWidth = Math.max(window.innerWidth ?? 0, 0);
    const viewportHeight = Math.max(window.innerHeight ?? 0, 0);
    const spaceBelow = Math.max(
      0,
      viewportHeight - triggerRect.bottom - this.menuViewportPadding - this.menuVerticalGap,
    );
    const spaceAbove = Math.max(
      0,
      triggerRect.top - this.menuViewportPadding - this.menuVerticalGap,
    );
    const triggerWidth = Math.max(Math.round(triggerRect.width), 84);
    const isFitContent = this.hostRef.nativeElement.classList.contains('nvb-select--fit-content');
    const measuredMenuWidth = isFitContent ? this.measureFitContentMenuWidth() : 0;
    const menuWidth = isFitContent
      ? Math.max(triggerWidth, Math.min(measuredMenuWidth || triggerWidth, 320))
      : triggerWidth;
    const minLeft = this.menuViewportPadding;
    const maxLeft = Math.max(minLeft, viewportWidth - menuWidth - this.menuViewportPadding);
    const left = Math.min(Math.max(triggerRect.left, minLeft), maxLeft);
    const shouldOpenUp = spaceBelow < Math.min(estimatedMenuHeight, 220) && spaceAbove > spaceBelow;
    const availableHeight = shouldOpenUp ? spaceAbove : spaceBelow;
    const resolvedMaxHeight = Math.min(
      this.menuDefaultMaxHeight,
      Math.max(this.menuMinHeight, availableHeight),
    );
    // Everything above is viewport arithmetic, which is what decides whether the menu
    // fits. Only the two numbers handed to the fixed element are rebased, so a host
    // application that puts a transform anywhere above us does not push the menu away.
    const fixedViewport = resolveFixedViewport(this.hostRef.nativeElement);
    this.menuPlacement.set(shouldOpenUp ? 'top' : 'bottom');
    this.menuLeft.set(left - fixedViewport.left);
    this.menuTop.set(
      (shouldOpenUp ? triggerRect.top : triggerRect.bottom + this.menuVerticalGap) -
        fixedViewport.top,
    );
    this.menuWidth.set(menuWidth);
    this.menuMaxHeight.set(resolvedMaxHeight);
  }

  private measureFitContentMenuWidth(): number {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      return 0;
    }

    const triggerElement = this.triggerButtonRef?.nativeElement;
    if (!triggerElement) {
      return 0;
    }

    const probe = document.createElement('span');
    const probeStyle = probe.style;
    const triggerStyles = getComputedStyle(triggerElement);
    const optionStyles = this.optionButtonRefs?.first
      ? getComputedStyle(this.optionButtonRefs.first.nativeElement)
      : null;
    const menuStyles = this.menuRef?.nativeElement
      ? getComputedStyle(this.menuRef.nativeElement)
      : null;

    probeStyle.position = 'fixed';
    probeStyle.visibility = 'hidden';
    probeStyle.pointerEvents = 'none';
    probeStyle.whiteSpace = 'nowrap';
    probeStyle.inset = '-9999px auto auto -9999px';
    probeStyle.font = optionStyles?.font || triggerStyles.font;
    probeStyle.fontSize = optionStyles?.fontSize || triggerStyles.fontSize;
    probeStyle.fontFamily = optionStyles?.fontFamily || triggerStyles.fontFamily;
    probeStyle.fontWeight = optionStyles?.fontWeight || triggerStyles.fontWeight;
    probeStyle.letterSpacing = optionStyles?.letterSpacing || triggerStyles.letterSpacing;

    document.body.appendChild(probe);

    let widestLabelWidth = 0;
    this.options().forEach((option) => {
      probe.textContent = option.label || '';
      widestLabelWidth = Math.max(widestLabelWidth, Math.ceil(probe.getBoundingClientRect().width));
    });

    probe.remove();

    const optionPaddingInline =
      this.readPixelValue(optionStyles?.paddingLeft) +
      this.readPixelValue(optionStyles?.paddingRight);
    const menuPaddingInline =
      this.readPixelValue(menuStyles?.paddingLeft) + this.readPixelValue(menuStyles?.paddingRight);
    const menuBorderInline =
      this.readPixelValue(menuStyles?.borderLeftWidth) +
      this.readPixelValue(menuStyles?.borderRightWidth);
    const scrollbarAllowance = 8;

    return Math.ceil(
      widestLabelWidth +
        optionPaddingInline +
        menuPaddingInline +
        menuBorderInline +
        scrollbarAllowance,
    );
  }

  private readPixelValue(value: string | null | undefined): number {
    const parsed = Number.parseFloat(String(value ?? '0'));
    return Number.isFinite(parsed) ? parsed : 0;
  }
  private moveActive(step: 1 | -1): void {
    const options = this.visibleOptions();
    if (options.length === 0) {
      this.activeIndex.set(-1);
      return;
    }
    this.hasNavigatedMenu = true;
    const start =
      this.activeIndex() >= 0 ? this.activeIndex() + step : step > 0 ? 0 : options.length - 1;
    this.activeIndex.set(this.findNearestEnabledIndex(start, step));
    this.ensureActiveOptionVisible();
  }

  private moveToEdge(step: 1 | -1): void {
    const visible = this.visibleOptions();
    if (visible.length === 0) {
      this.activeIndex.set(-1);
      return;
    }
    this.hasNavigatedMenu = true;
    const start = step > 0 ? 0 : visible.length - 1;
    this.activeIndex.set(this.findNearestEnabledIndex(start, step));
    this.ensureActiveOptionVisible();
  }

  private selectActiveOption(): void {
    if (this.activeIndex() < 0) {
      return;
    }
    this.commitOptionSelection(this.activeIndex());
  }

  private commitOptionSelection(index: number): void {
    this.selectOptionByIndex(index, true);
    this.closeMenu();
    this.triggerButtonRef.nativeElement.focus();
  }

  private selectOptionByIndex(index: number, emitChange: boolean): void {
    const option = this.visibleOptions()[index];
    if (!option || option.disabled) {
      return;
    }
    const nextValue = option.value;
    const previousValue = this.internalValue;
    this.internalValue = nextValue;
    this.syncNativeValue();
    this.syncFromNativeOptions();

    if (emitChange && previousValue !== nextValue) {
      const selectElement = this.nativeSelectRef.nativeElement;
      selectElement.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  private findNearestEnabledIndex(start: number, step: 1 | -1): number {
    const options = this.visibleOptions();
    if (options.length === 0) {
      return -1;
    }
    let index = Math.max(0, Math.min(options.length - 1, start));
    for (let offset = 0; offset < options.length; offset++) {
      const candidate = (index + offset * step + options.length) % options.length;
      if (!options[candidate]?.disabled) {
        return candidate;
      }
    }
    return -1;
  }

  private ensureActiveOptionVisible(): void {
    queueMicrotask(() => {
      const nodes = this.optionButtonRefs?.toArray() ?? [];
      const activeIndex = this.activeIndex();
      const activeNode = activeIndex >= 0 ? nodes[activeIndex]?.nativeElement : null;
      activeNode?.scrollIntoView({
        block: 'nearest',
      });
    });
  }

  private containsNode(node: Node | null | undefined): boolean {
    return Boolean(node && this.hostRef.nativeElement.contains(node));
  }

  private resolveActiveNode(): Node | null {
    const rootNode = this.hostRef.nativeElement.getRootNode();
    if (typeof ShadowRoot !== 'undefined' && rootNode instanceof ShadowRoot) {
      return rootNode.activeElement;
    }
    if (rootNode instanceof Document) {
      return rootNode.activeElement;
    }
    if (typeof document !== 'undefined') {
      return document.activeElement;
    }
    return null;
  }

  private normalizeValue(value: unknown): string {
    return String(value ?? '');
  }

  private coerceBoolean(value: boolean | string | null | undefined): boolean {
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (!normalized) {
        return false;
      }
      return normalized !== 'false' && normalized !== '0' && normalized !== 'off';
    }
    return Boolean(value);
  }

  private runInZone(action: () => void): void {
    action();
    this.cdr.markForCheck();
  }
}
