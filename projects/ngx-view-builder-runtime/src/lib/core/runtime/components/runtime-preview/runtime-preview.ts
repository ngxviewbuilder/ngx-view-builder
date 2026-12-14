import { NgClass, NgStyle, NgTemplateOutlet } from '@angular/common';
import {
  AfterViewInit,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  viewChild,
  ViewChild,
  ChangeDetectionStrategy,
} from '@angular/core';

import { ElementTypesEnum } from '../../../shared/enums/element-types.enum';

import {
  IColumn,
  IPage,
  IRow,
  IStructure,
  NgxViewBuilderInteractionStatus,
} from '../../../shared/interfaces/structure.interface';

import { HeaderModel } from '../../../shared/models/structure/header.model';

import { SettingsModel } from '../../../shared/models/structure/settings.model';

import { DataService } from '../../../shared/services/data.service';

import {
  INgxViewBuilderValidationIssue,
  NgxViewBuilderApiService,
} from '../../../shared/services/ngx-view-builder-api.service';

import { PreviewRendererService } from '../../../shared/services/preview-renderer.service';

import { StructureService } from '../../../shared/services/structure.service';

import { UiTranslatePipe } from '../../../shared/pipes/ui-translate.pipe';
import { DynamicTextPipe } from '../../../shared/pipes/dynamic-text.pipe';
import { UiTranslationService } from '../../../shared/services/ui-translation.service';

import { ValidatorService } from '../../../shared/services/validator.service';

import { ElementBaseModel } from '../../../shared/models/structure/element-base.model';

import { IElementActionConfig } from '../../../shared/interfaces/element/element-action.interface';

import { IValueMutationEvent } from '../../../shared/interfaces/event.interface';

import { ElementActionService } from '../../../shared/services/element-action.service';
import { EventService } from '../../../shared/services/event.service';

import { NvbIcon } from '../../../shared/components/nvb-icon/nvb-icon';

import { NvbSelect } from '../../../shared/components/nvb-select/nvb-select';

import { RuntimeContainerOutlet } from '../runtime-container-outlet/runtime-container-outlet';

import { RuntimeContentHeader } from '../runtime-content-header/runtime-content-header';

import { RuntimeLazyElementOutlet } from '../runtime-lazy-element-outlet/runtime-lazy-element-outlet';

import {
  buildResponsiveColumnStyle,
  normalizeResponsiveCssSize,
} from '../../../shared/utils/responsive-width';
import { applyRuntimeNumberingContext } from '../../../shared/utils/runtime-numbering-context';
import { resolveCssSizeSetting } from '../../../shared/utils/structure-settings';
import { promoteToTopLayer } from '../../../shared/utils/top-layer';
import { DialogDragController } from '../../../shared/utils/dialog-drag';
import {
  isMobileViewport as isMobileViewportWidth,
  isTabletViewport as isTabletViewportWidth,
  setViewportContentWidth,
} from '../../../shared/utils/viewport-breakpoints';

type PreviewDeviceMode = 'desktop' | 'tablet' | 'mobile';

type PreviewControlPosition = 'top' | 'bottom' | 'both' | 'none';

interface IViewportSettings {
  mobile?: number;

  tablet?: number;

  desktop?: number;
}

interface IPreviewRuntimeSettings {
  mode?: 'default' | 'runtime';

  showToc?: boolean;

  navigationMode?: 'default' | 'stepper';

  allowStepWithoutValidation?: boolean;

  pageNavigationPosition?: PreviewControlPosition;

  stepperPosition?: PreviewControlPosition;

  actionButtonsPosition?: PreviewControlPosition;

  showValidateButton?: boolean;

  showSubmitButton?: boolean;

  showValidationIssuesModal?: boolean;

  renderAllPages?: boolean;

  headerActions?: IElementActionConfig[];

  footerActions?: IElementActionConfig[];
}

interface IVisiblePageEntry {
  page: IPage;

  sourceIndex: number;
}

interface IValidationIssueEntry extends INgxViewBuilderValidationIssue {
  elementLabel: string;

  pageName: string | null;

  pageSourceIndex: number;

  pageVisibleIndex: number;
}

interface IValidationIssuePageGroup {
  pageName: string;

  sourceIndex: number;

  visibleIndex: number;

  issues: IValidationIssueEntry[];

  totalErrors: number;
}

interface IPageLocation {
  pageName: string | null;

  pageSourceIndex: number;

  pageVisibleIndex: number;
}

const PREVIEW_DEVICE_ICONS = {
  desktop: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="12" rx="2"></rect><path d="M9 19.5h6"></path><path d="M12 16.5v3"></path></svg>`,

  tablet: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5"></rect><path d="M11 18.5h2"></path></svg>`,

  mobile: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2.5" width="10" height="19" rx="2.5"></rect><path d="M11 18.5h2"></path></svg>`,
} as const;

@Component({
  selector: 'runtime-preview',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [
    NvbSelect,

    NgTemplateOutlet,

    NgClass,

    NgStyle,

    NvbIcon,

    RuntimeContainerOutlet,

    RuntimeContentHeader,

    RuntimeLazyElementOutlet,

    UiTranslatePipe,

    DynamicTextPipe,
  ],

  templateUrl: './runtime-preview.html',

  styleUrl: '../../../shared/styles/preview.scss',
})
export class RuntimePreview implements OnInit, AfterViewInit, OnDestroy {
  viewportSettings = input<IViewportSettings | null>(null);

  runtimePreviewSettings = input<IPreviewRuntimeSettings | null>(null);

  pages = signal<IPage[]>([]);

  settings = signal<SettingsModel | null>(null);

  headerModel = signal<HeaderModel | null>(null);

  /** Resolves `{el1}`-style tokens in the dialog title and description, like page headers do. */
  private readonly dynamicTextPipe = new DynamicTextPipe();

  languages = signal<string[]>([]);

  selectedLanguage = signal<string>('en');

  currentPageIndex = signal<number>(0);

  deviceMode = signal<PreviewDeviceMode>('desktop');

  validationSummary = signal<string | null>(null);

  validationIssueCount = signal<number>(0);

  validationIssueEntries = signal<IValidationIssueEntry[]>([]);

  validationPanelOpen = signal<boolean>(false);

  submittedJson = signal<string | null>(null);

  pageVisibilityVersion = signal<number>(0);

  dialogOpen = signal<boolean>(true);

  dialogClosing = signal<boolean>(false);

  /** Bumped by the drag controller so the template re-reads the dialog transform. */
  dialogDragVersion = signal<number>(0);

  private readonly dialogDrag = new DialogDragController(() =>
    this.dialogDragVersion.update((value) => value + 1),
  );

  frameWidthOverridePx = signal<number | null>(null);

  isFrameResizing = signal<boolean>(false);

  measuredFrameWidthPx = signal<number | null>(null);

  readonly desktopDeviceIconSvg = PREVIEW_DEVICE_ICONS.desktop;

  readonly tabletDeviceIconSvg = PREVIEW_DEVICE_ICONS.tablet;

  readonly mobileDeviceIconSvg = PREVIEW_DEVICE_ICONS.mobile;

  private readonly dialogShellRef = viewChild<ElementRef<HTMLElement>>('previewDialogShell');

  /**
   * Host apps routinely wrap the runtime in a positioned, z-indexed layout element, and that
   * caps every z-index inside it: app chrome and sticky table headers would otherwise paint
   * over a dialog-mode page. The top layer sits above the whole document, so the dialog stays
   * on top no matter how the host stacks its own shell.
   */
  private readonly dialogTopLayerEffect = effect(() => {
    promoteToTopLayer(this.dialogShellRef()?.nativeElement);
  });

  @ViewChild('previewContentHost')
  previewContentHost?: ElementRef<HTMLElement>;

  @ViewChild('previewFrameShell')
  previewFrameShell?: ElementRef<HTMLElement>;

  private frameResizeMoveHandler: ((event: MouseEvent) => void) | null = null;

  private frameResizeUpHandler: ((event: MouseEvent) => void) | null = null;

  private frameResizeObserver: ResizeObserver | null = null;

  private readonly runtimeViewportResizeHandler = (): void => {
    this.syncRuntimeDeviceMode();
  };

  private validationSyncInProgress = false;

  private validationSyncQueued = false;

  visiblePageEntries = computed<IVisiblePageEntry[]>(() => {
    this.pageVisibilityVersion();

    return this.pages()

      .map((page, sourceIndex) => ({ page, sourceIndex }))

      .filter((entry) => this.isPageVisible(entry.page));
  });

  visiblePages = computed<IPage[]>(() => {
    const visiblePages = this.visiblePageEntries();

    if (!visiblePages.length) return [];

    // A canvas is one long page: every visible page is a part of it.
    if (this.renderAllVisiblePages() || this.isCanvasMode()) {
      return visiblePages.map((entry) => entry.page);
    }

    const currentIndex = Math.min(this.currentPageIndex(), visiblePages.length - 1);

    return [visiblePages[currentIndex].page];
  });

  renderAllVisiblePages = computed<boolean>(() => {
    if (!this.isRuntimeMode()) {
      return false;
    }

    return Boolean(this.runtimePreviewSettings()?.renderAllPages);
  });

  validationIssuePageGroups = computed<IValidationIssuePageGroup[]>(() => {
    const groups = new Map<string, IValidationIssuePageGroup>();

    this.validationIssueEntries().forEach((issue) => {
      const sourceIndex = issue.pageSourceIndex;

      const groupKey = `${sourceIndex}|${issue.pageName ?? '__none__'}`;

      const pageLabel =
        issue.pageName ||
        this.uiTranslationService.translate('preview.page.unknown', 'Unknown page');

      const existing = groups.get(groupKey);

      if (existing) {
        existing.issues.push(issue);

        existing.totalErrors += issue.errors.length;

        return;
      }

      groups.set(groupKey, {
        pageName: pageLabel,

        sourceIndex,

        visibleIndex: issue.pageVisibleIndex,

        issues: [issue],

        totalErrors: issue.errors.length,
      });
    });

    return Array.from(groups.values()).sort((a, b) => a.sourceIndex - b.sourceIndex);
  });

  showValidationIssuesModal = computed<boolean>(() => {
    const runtimeValue = this.runtimePreviewSettings()?.showValidationIssuesModal;

    const settingsValue = this.settings()?.['showValidationIssuesModal'];

    return this.resolveBooleanPreference(runtimeValue, settingsValue, false);
  });

  showValidationPanel = computed<boolean>(() => {
    return (
      this.showValidationIssuesModal() &&
      this.validationPanelOpen() &&
      this.validationIssueEntries().length > 0
    );
  });

  isRuntimeMode = computed<boolean>(() => {
    const mode = String(this.runtimePreviewSettings()?.mode ?? '')
      .trim()

      .toLowerCase();

    return mode === 'runtime';
  });

  showToc = computed<boolean>(() => {
    if (this.isCanvasMode()) {
      return false;
    }
    const runtimeSetting = this.runtimePreviewSettings();

    if (typeof runtimeSetting?.showToc === 'boolean') {
      return runtimeSetting.showToc;
    }

    return Boolean(this.settings()?.['showToc']);
  });

  useStepNavigation = computed<boolean>(() => {
    const runtimeSetting = this.runtimePreviewSettings();

    const runtimeMode = String(runtimeSetting?.navigationMode ?? '')
      .trim()

      .toLowerCase();

    if (runtimeMode === 'stepper') {
      return true;
    }

    const settingsMode = String(this.settings()?.['pageNavigationMode'] ?? '')
      .trim()

      .toLowerCase();

    return settingsMode === 'stepper';
  });

  allowStepWithoutValidation = computed<boolean>(() => {
    const runtimeSetting = this.runtimePreviewSettings();

    if (typeof runtimeSetting?.allowStepWithoutValidation === 'boolean') {
      return runtimeSetting.allowStepWithoutValidation;
    }

    return Boolean(this.settings()?.['allowStepWithoutValidation']);
  });

  pageNavigationPosition = computed<PreviewControlPosition>(() => {
    const runtimeValue = this.runtimePreviewSettings()?.pageNavigationPosition;

    const settingsValue = this.settings()?.['pageNavigationPosition'];

    return this.resolveControlPosition(runtimeValue, settingsValue, 'top');
  });

  stepperPosition = computed<PreviewControlPosition>(() => {
    const runtimeValue = this.runtimePreviewSettings()?.stepperPosition;

    const settingsValue = this.settings()?.['stepperPosition'];

    return this.resolveControlPosition(runtimeValue, settingsValue, 'top');
  });

  actionButtonsPosition = computed<PreviewControlPosition>(() => {
    const runtimeValue = this.runtimePreviewSettings()?.actionButtonsPosition;

    const settingsValue = this.settings()?.['actionButtonsPosition'];

    return this.resolveControlPosition(runtimeValue, settingsValue, 'top');
  });

  showValidateActionButton = computed<boolean>(() => {
    const runtimeValue = this.runtimePreviewSettings()?.showValidateButton;

    const settingsValue = this.settings()?.['showValidateButton'];

    return this.resolveBooleanPreference(runtimeValue, settingsValue, true);
  });

  showSubmitActionButton = computed<boolean>(() => {
    const runtimeValue = this.runtimePreviewSettings()?.showSubmitButton;

    const settingsValue = this.settings()?.['showSubmitButton'];

    return this.resolveBooleanPreference(runtimeValue, settingsValue, true);
  });

  headerActions = computed<IElementActionConfig[]>(() =>
    this.normalizeChromeActions(this.runtimePreviewSettings()?.headerActions),
  );

  footerActions = computed<IElementActionConfig[]>(() =>
    this.normalizeChromeActions(this.runtimePreviewSettings()?.footerActions),
  );

  hasActionButtons = computed<boolean>(() => {
    return this.showValidateActionButton() || this.showSubmitActionButton();
  });

  showTopActions = computed<boolean>(() => {
    return this.hasActionButtons() && this.hasPosition(this.actionButtonsPosition(), 'top');
  });

  showBottomActions = computed<boolean>(() => {
    return this.hasActionButtons() && this.hasPosition(this.actionButtonsPosition(), 'bottom');
  });

  showTopPagination = computed<boolean>(() => {
    return this.hasPosition(this.pageNavigationPosition(), 'top');
  });

  showBottomPagination = computed<boolean>(() => {
    return this.hasPosition(this.pageNavigationPosition(), 'bottom');
  });

  showTopStepper = computed<boolean>(() => {
    return this.useStepNavigation() && this.hasPosition(this.stepperPosition(), 'top');
  });

  showBottomStepper = computed<boolean>(() => {
    return this.useStepNavigation() && this.hasPosition(this.stepperPosition(), 'bottom');
  });

  isGlobalReadOnlyMode = computed<boolean>(() => {
    return this.normalizeInteractionStatus(this.settings()?.['status']) === 'readonly';
  });

  private structureService = inject(StructureService);

  private previewRendererService = inject(PreviewRendererService);

  private validatorService = inject(ValidatorService);

  private ngxViewBuilderApiService = inject(NgxViewBuilderApiService);

  private dataService = inject(DataService);

  private elementActionService = inject(ElementActionService);

  private eventService = inject(EventService);

  private uiTranslationService = inject(UiTranslationService);

  private dataRefreshScheduled = false;

  /**
   * An expression cascade writes hundreds of values in one go, and each write used to
   * walk the whole view for interaction state, numbering and validation. Like property
   * changes below, that now happens once, after the burst.
   */
  private readonly dataValueChangedHandler = (): void => {
    if (this.dataRefreshScheduled) {
      return;
    }
    this.dataRefreshScheduled = true;
    setTimeout((): void => {
      this.dataRefreshScheduled = false;

      this.pageVisibilityVersion.update((version) => version + 1);

      this.ensureCurrentPageIndexInRange();

      this.applyInteractionState();

      this.applyNumberingContext();

      if (this.validatorService.isValidationDisplayEnabled()) {
        void this.syncValidationAfterDataChange();
      }
    }, 0);
  };

  private readonly dataMutatedHandler = (event: IValueMutationEvent): void => {
    const normalizedTrigger = String(event?.trigger ?? '')
      .trim()

      .toLowerCase();

    if (normalizedTrigger !== 'programmatic' && normalizedTrigger !== 'load') {
      return;
    }

    this.dataValueChangedHandler();
  };

  private readonly languageChangedHandler = (): void => {
    this.rebuildPreview();

    this.refreshViewModel();
  };

  private readonly structureChangedHandler = (): void => {
    this.refreshViewModel();
  };

  private interactionRefreshScheduled = false;

  /**
   * Evaluating a large view changes hundreds of element properties in one go. The
   * interaction state and numbering walk the whole view, so they run once for the
   * burst instead of once per property change.
   */
  private readonly propertyChangedHandler = (event?: { payload?: unknown }): void => {
    this.resetInteractionStateCacheForPropertyChange(event?.payload);
    if (this.interactionRefreshScheduled) {
      return;
    }
    this.interactionRefreshScheduled = true;
    setTimeout((): void => {
      this.interactionRefreshScheduled = false;
      this.pageVisibilityVersion.update((version) => version + 1);
      this.applyInteractionState();
      this.applyNumberingContext();
    }, 0);
  };

  ngOnInit(): void {
    this.dataService.onValueChanged.add(this.dataValueChangedHandler);

    this.dataService.onDataMutated.add(this.dataMutatedHandler);

    this.ngxViewBuilderApiService.onLanguageChanged.add(this.languageChangedHandler);

    this.ngxViewBuilderApiService.onStructureChanged.add(this.structureChangedHandler);

    this.eventService.afterPropertyChanged.add(this.propertyChangedHandler);

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.runtimeViewportResizeHandler);
    }

    this.syncRuntimeDeviceMode();

    this.rebuildPreview();

    this.refreshViewModel();
  }

  ngAfterViewInit(): void {
    queueMicrotask(() => this.initializeFrameMeasurement());
  }

  ngOnDestroy(): void {
    setViewportContentWidth(null);

    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.runtimeViewportResizeHandler);
    }

    this.dataService.onValueChanged.remove(this.dataValueChangedHandler);

    this.dataService.onDataMutated.remove(this.dataMutatedHandler);

    this.ngxViewBuilderApiService.onLanguageChanged.remove(this.languageChangedHandler);

    this.ngxViewBuilderApiService.onStructureChanged.remove(this.structureChangedHandler);

    this.eventService.afterPropertyChanged.remove(this.propertyChangedHandler);

    this.removeFrameResizeListeners();

    this.frameResizeObserver?.disconnect();

    this.frameResizeObserver = null;

    if (this.dialogCloseTimeoutId !== null) {
      clearTimeout(this.dialogCloseTimeoutId);
      this.dialogCloseTimeoutId = null;
    }

    this.dialogDrag.stop();
  }

  private dialogCloseTimeoutId: ReturnType<typeof setTimeout> | null = null;

  private readonly dialogCloseAnimationDurationMs = 180;

  private beginDialogCloseAnimation(): void {
    if (this.dialogCloseTimeoutId !== null) {
      clearTimeout(this.dialogCloseTimeoutId);
    }
    this.dialogClosing.set(true);
    this.dialogCloseTimeoutId = setTimeout(() => {
      this.dialogClosing.set(false);
      this.dialogCloseTimeoutId = null;
    }, this.dialogCloseAnimationDurationMs);
  }

  private clearDialogCloseAnimation(): void {
    if (this.dialogCloseTimeoutId !== null) {
      clearTimeout(this.dialogCloseTimeoutId);
      this.dialogCloseTimeoutId = null;
    }
    this.dialogClosing.set(false);
  }

  setDeviceMode(mode: PreviewDeviceMode): void {
    this.deviceMode.set(mode);

    this.frameWidthOverridePx.set(null);
  }

  currentFrameWidthLabel(): string {
    const measuredWidth = this.measuredFrameWidthPx();

    if (typeof measuredWidth === 'number' && measuredWidth > 0) {
      return `${Math.round(measuredWidth)} px`;
    }

    const widthStyle = this.resolvedFrameWidthStyle();

    if (widthStyle.endsWith('px')) {
      const pxValue = parseFloat(widthStyle.slice(0, -2));

      if (!Number.isNaN(pxValue)) {
        return `${Math.round(pxValue)} px`;
      }
    }

    return widthStyle;
  }

  visiblePageLabel(entry: IVisiblePageEntry, index: number): string {
    const pageDefinition = this.getElement(String(entry?.page?.name ?? '').trim()) as
      | Record<string, unknown>
      | null
      | undefined;

    const title = String(pageDefinition?.['title'] ?? '').trim();

    if (title) {
      return title;
    }

    const label = String(pageDefinition?.['label'] ?? '').trim();

    if (label) {
      return label;
    }

    const pageName = String(entry?.page?.name ?? '').trim();

    if (pageName) {
      return pageName;
    }

    return `${this.uiTranslationService.translate('preview.page.fallback', 'Page')} ${index + 1}`;
  }

  visiblePageStepDescription(entry: IVisiblePageEntry, index: number): string | null {
    const pageDefinition = this.getElement(String(entry?.page?.name ?? '').trim()) as
      | Record<string, unknown>
      | null
      | undefined;

    const description = String(pageDefinition?.['description'] ?? '').trim();

    if (description) {
      return description;
    }

    return null;
  }

  showStepperAt(placement: 'top' | 'bottom'): boolean {
    return placement === 'top' ? this.showTopStepper() : this.showBottomStepper();
  }

  showPaginationAt(placement: 'top' | 'bottom'): boolean {
    return placement === 'top' ? this.showTopPagination() : this.showBottomPagination();
  }

  showActionsAt(placement: 'top' | 'bottom'): boolean {
    return (
      (placement === 'top' ? this.showTopActions() : this.showBottomActions()) ||
      this.customActionsAt(placement).length > 0
    );
  }

  customActionsAt(placement: 'top' | 'bottom'): IElementActionConfig[] {
    return placement === 'top' ? this.headerActions() : this.footerActions();
  }

  hasFormChromeAt(placement: 'top' | 'bottom'): boolean {
    // A canvas carries no form chrome: buttons and links are elements on the page.
    if (this.isCanvasMode()) {
      return false;
    }
    return (
      this.showStepperAt(placement) ||
      this.showPaginationAt(placement) ||
      this.showActionsAt(placement)
    );
  }

  async previousPage(): Promise<void> {
    const nextIndex = Math.max(this.currentPageIndex() - 1, 0);

    await this.goToPage(nextIndex);
  }

  async nextPage(): Promise<void> {
    const maxIndex = Math.max(this.visiblePageEntries().length - 1, 0);

    const nextIndex = Math.min(this.currentPageIndex() + 1, maxIndex);

    await this.goToPage(nextIndex);
  }

  async onCurrentPageSelectEvent(event: Event): Promise<void> {
    const target = event.target as HTMLSelectElement | null;

    const index = Number(target?.value);

    if (Number.isNaN(index)) return;

    await this.goToPage(index);
  }

  async onTocPageClick(index: number): Promise<void> {
    await this.goToPage(index);
  }

  /** "Step 2 of 5", above the current step's name when the labels do not fit. */
  stepCounter(): string {
    return this.uiTranslationService
      .translate('preview.steps.counter', 'Step {current} of {total}')
      .replace('{current}', String(this.currentPageIndex() + 1))
      .replace('{total}', String(this.visiblePageEntries().length));
  }

  isStepCurrent(index: number): boolean {
    return this.currentPageIndex() === index;
  }

  isStepCompleted(index: number): boolean {
    return index < this.currentPageIndex();
  }

  isStepLocked(index: number): boolean {
    if (!this.useStepNavigation()) {
      return false;
    }

    if (this.allowStepWithoutValidation() || this.isGlobalReadOnlyMode()) {
      return false;
    }

    return index > this.currentPageIndex() + 1;
  }

  async onStepClick(index: number): Promise<void> {
    await this.goToPage(index);
  }

  closeValidationPanel(): void {
    this.validationPanelOpen.set(false);
  }

  async onValidationIssueClick(issue: IValidationIssueEntry): Promise<void> {
    if (!issue) {
      return;
    }

    const targetIndexBySource =
      Number.isFinite(issue.pageSourceIndex) && issue.pageSourceIndex < Number.MAX_SAFE_INTEGER
        ? this.visiblePageEntries().findIndex(
            (entry) => entry.sourceIndex === issue.pageSourceIndex,
          )
        : -1;

    const targetIndex =
      issue.pageVisibleIndex >= 0
        ? issue.pageVisibleIndex
        : targetIndexBySource >= 0
          ? targetIndexBySource
          : this.findVisiblePageIndexByName(issue.pageName);

    if (targetIndex >= 0) {
      this.setCurrentPage(targetIndex);
    }

    await this.focusValidationIssue(issue);
  }

  async validate(): Promise<boolean> {
    this.validationScope = 'form';

    this.validationDisplayFromStep = false;

    this.validatorService.setValidationDisplayEnabled(true);

    await this.validatorService.evaluateAllValidators();

    const issueEntries = this.collectValidationIssueEntries();

    return this.applyValidationState(issueEntries, true);
  }

  async submit(): Promise<void> {
    const isValid = await this.validate();

    if (isValid) {
      await this.elementActionService.runFormSubmitTriggers();
    }

    const issues = this.collectValidationIssues();

    const payload = this.structureService.buildSubmitPayload();

    this.submittedJson.set(JSON.stringify(payload ?? {}, null, 2));

    this.ngxViewBuilderApiService.notifyComplete(isValid, payload, issues);

    if (isValid) {
      this.dataService.markPristine();
    }
  }

  onLanguageSelectEvent(event: Event): void {
    const target = event.target as HTMLSelectElement | null;

    const language = String(target?.value ?? '').trim();

    if (!language || language === this.selectedLanguage()) return;

    this.selectedLanguage.set(language);

    this.ngxViewBuilderApiService.setLanguage(language);

    this.rebuildPreview();

    this.refreshViewModel();
  }

  frameWidthStyle(): string {
    const settings = this.viewportSettings() ?? {};

    const mode = this.deviceMode();

    if (mode === 'mobile') {
      return `${settings.mobile ?? 390}px`;
    }

    if (mode === 'tablet') {
      return `${settings.tablet ?? 834}px`;
    }

    if (typeof settings.desktop === 'number') {
      return `${settings.desktop}px`;
    }

    return resolveCssSizeSetting(this.settings()?.width, this.settings()?.widthUnit, '1182px').css;
  }

  resolvedFrameWidthStyle(): string {
    if (this.isRuntimeMode()) {
      if (this.isDialogMode() || this.isCanvasMode()) {
        return '100%';
      }

      return this.runtimeFrameWidthStyle();
    }

    const overrideWidth = this.frameWidthOverridePx();

    if (typeof overrideWidth === 'number' && overrideWidth > 0) {
      return `${overrideWidth}px`;
    }

    return this.frameWidthStyle();
  }

  /**
   * A real runtime does not simulate a device frame: instead of the 390/834 px mockup
   * widths it keeps the configured view width, which `.preview-frame-shell { max-width:
   * 100% }` narrows to the space available on a small screen anyway.
   *
   * The width deliberately does not depend on `deviceMode()`. In runtime mode deviceMode
   * is computed from the MEASURED frame width (`syncRuntimeDeviceMode`), so routing the
   * width back through deviceMode closes a loop: a configured 900 px lands in the tablet
   * band (<= 1024), the frame becomes 100 % (1280 px), that reads as desktop again -> 900
   * px, and the view flickers between two widths forever. A width the host states through
   * viewportSettings is honoured as given.
   */
  private runtimeFrameWidthStyle(): string {
    const viewport = this.viewportSettings() ?? {};

    const mode = this.deviceMode();

    if (mode === 'mobile' && typeof viewport.mobile === 'number') {
      return `${viewport.mobile}px`;
    }

    if (mode === 'tablet' && typeof viewport.tablet === 'number') {
      return `${viewport.tablet}px`;
    }

    if (typeof viewport.desktop === 'number') {
      return `${viewport.desktop}px`;
    }

    return resolveCssSizeSetting(this.settings()?.width, this.settings()?.widthUnit, '1182px').css;
  }

  onFrameResizeMouseDown(event: MouseEvent): void {
    const contentHost = this.previewContentHost?.nativeElement;

    const frameShell = this.previewFrameShell?.nativeElement;

    if (!contentHost || !frameShell) {
      return;
    }

    event.preventDefault();

    event.stopPropagation();

    const startX = event.clientX;

    const contentRect = contentHost.getBoundingClientRect();

    const shellRect = frameShell.getBoundingClientRect();

    const startWidth =
      shellRect.width > 0
        ? shellRect.width
        : this.resolveCssWidthInPixels(this.resolvedFrameWidthStyle(), contentRect.width);

    this.removeFrameResizeListeners();

    this.isFrameResizing.set(true);

    this.frameResizeMoveHandler = (moveEvent: MouseEvent) => {
      const currentContentWidth = contentHost.getBoundingClientRect().width;

      const delta = moveEvent.clientX - startX;

      const nextWidth = this.clampFrameWidth(startWidth + delta, currentContentWidth);

      this.frameWidthOverridePx.set(nextWidth);
    };

    this.frameResizeUpHandler = () => {
      this.isFrameResizing.set(false);

      this.removeFrameResizeListeners();
    };

    document.addEventListener('mousemove', this.frameResizeMoveHandler);

    document.addEventListener('mouseup', this.frameResizeUpHandler);
  }

  resetFrameWidth(): void {
    this.frameWidthOverridePx.set(null);
  }

  /** Canvas: full width, no page chrome or outer spacing, for web pages of any kind. */
  isCanvasMode(): boolean {
    return (
      String(this.settings()?.['renderMode'] ?? 'page')
        .trim()
        .toLowerCase() === 'canvas'
    );
  }

  isDialogMode(): boolean {
    return (
      String(this.settings()?.['renderMode'] ?? 'page')
        .trim()

        .toLowerCase() === 'dialog'
    );
  }

  dialogWidthStyle(): string {
    return resolveCssSizeSetting(
      this.settings()?.['dialogWidth'],
      this.settings()?.['dialogWidthUnit'],
      '720px',
    ).css;
  }

  dialogMaxWidthStyle(): string {
    return this.normalizeCssSize(this.settings()?.['dialogMaxWidth'], '96%') ?? '96%';
  }

  dialogMaxHeightStyle(): string {
    return this.normalizeCssSize(this.settings()?.['dialogMaxHeight'], '90vh') ?? '90vh';
  }

  dialogPaddingStyle(): string {
    return this.normalizeCssSize(this.settings()?.['dialogPadding'], '16px') ?? '16px';
  }

  dialogFontSizeStyle(): string {
    return this.normalizeCssSize(this.settings()?.['dialogFontSize'], '14px') ?? '14px';
  }

  resolveElementSpacing(): string {
    return this.normalizeCssSize(this.settings()?.['elementSpacing'], '10px') ?? '10px';
  }

  /**
   * An empty value keeps the --nvb-preview-shell-inset the class defines, while an entered size, 0 included, overrides it.
   */
  resolveContentPadding(): string | null {
    if (this.removeContentPadding() || this.isCanvasMode()) {
      return '0px';
    }

    return this.normalizeCssSize(this.settings()?.['contentPadding']);
  }

  removeContentPadding(): boolean {
    return Boolean(this.settings()?.['removeContentPadding']);
  }

  hasVisibleHeader(): boolean {
    const model = this.headerModel();
    if (!model) {
      return false;
    }
    return (
      this.resolveHeaderVisibility(model.showLogo, model.logo) ||
      this.resolveHeaderVisibility(model.showTitle, model.label) ||
      this.resolveHeaderVisibility(model.showDescription, model.description)
    );
  }

  showDialogCloseButton(): boolean {
    return Boolean(this.settings()?.['dialogShowCloseButton']);
  }

  /** A draggable dialog floats over the page: no dimmed backdrop, and the page stays usable. */
  isDialogDraggable(): boolean {
    return Boolean(this.settings()?.['dialogDraggable']);
  }

  dialogDragTransform(): string | null {
    this.dialogDragVersion();
    return this.isDialogDraggable() ? this.dialogDrag.transform() : null;
  }

  isDialogDragging(): boolean {
    this.dialogDragVersion();
    return this.dialogDrag.isDragging();
  }

  onDialogDragStart(event: PointerEvent): void {
    if (!this.isDialogDraggable()) {
      return;
    }
    this.dialogDrag.start(event);
  }

  dialogTitle(): string {
    const configuredTitle = this.resolveConfiguredSettingText('dialogTitle');

    if (configuredTitle !== null) {
      return this.resolveDialogText(configuredTitle) || 'Forma';
    }

    const title = String(this.headerModel()?.label ?? '').trim();

    return this.resolveDialogText(title) || 'Forma';
  }

  dialogDescription(): string {
    const configuredDescription = this.resolveConfiguredSettingText('dialogDescription');

    if (configuredDescription !== null) {
      return this.resolveDialogText(configuredDescription);
    }

    return this.resolveDialogText(String(this.headerModel()?.description ?? '').trim());
  }

  /**
   * `{el1}` in a dialog title or description shows that field's current value. Reading the
   * visibility version ties the text to data changes, which already re-render this view.
   */
  private resolveDialogText(text: string): string {
    this.pageVisibilityVersion();
    if (!text.includes('{')) {
      return text;
    }
    return this.dynamicTextPipe
      .transform(text, this.headerModel() as unknown as Record<string, unknown> | null)
      .trim();
  }

  dialogFooterActions(): IElementActionConfig[] {
    const raw = this.settings()?.['dialogFooterActions'];

    if (!Array.isArray(raw)) {
      return [];
    }

    return raw as IElementActionConfig[];
  }

  hasDialogFooterActions(): boolean {
    return this.dialogFooterActions().length > 0;
  }

  dialogFooterActionsAlign(): 'left' | 'center' | 'right' {
    return this.normalizeDialogFooterActionsAlign(this.settings()?.['dialogFooterActionsAlign']);
  }

  dialogFooterActionLabel(action: IElementActionConfig, index: number): string {
    const label = String(action?.label ?? '').trim();

    if (label) {
      return label;
    }

    return `Action ${index + 1}`;
  }

  dialogFooterActionIcon(action: IElementActionConfig): string {
    return String(action?.icon ?? '').trim();
  }

  dialogFooterActionClasses(action: IElementActionConfig): Record<string, boolean> {
    const useCustomButtonStyle = this.shouldUseCustomActionButtonStyle(action);
    const variant = useCustomButtonStyle
      ? this.normalizeActionButtonVariant(action?.buttonVariant)
      : 'outlined';
    const tone = useCustomButtonStyle
      ? this.normalizeActionButtonTone(action?.buttonTone)
      : 'neutral';

    return {
      'nvb-preview-dialog-action--filled': variant === 'filled',

      'nvb-preview-dialog-action--outlined': variant === 'outlined',

      'nvb-preview-dialog-action--text': variant === 'text',

      'nvb-preview-dialog-action--primary': tone === 'primary',

      'nvb-preview-dialog-action--risk': tone === 'risk',

      'nvb-preview-dialog-action--neutral': tone === 'neutral',

      'nvb-preview-dialog-action--icon-only':
        !String(action?.label ?? '').trim() && Boolean(String(action?.icon ?? '').trim()),
    };
  }

  chromeActionClasses(action: IElementActionConfig): Record<string, boolean> {
    const variant = this.shouldUseCustomActionButtonStyle(action)
      ? this.normalizeActionButtonVariant(action?.buttonVariant)
      : 'outlined';
    const tone = this.shouldUseCustomActionButtonStyle(action)
      ? this.normalizeActionButtonTone(action?.buttonTone)
      : 'neutral';

    return {
      'nvb-preview-toolbar__button--primary': variant === 'filled' || tone === 'primary',
    };
  }

  async onChromeActionClick(action: IElementActionConfig): Promise<void> {
    const contextElement = this.resolveDialogActionElement();

    if (!contextElement) {
      return;
    }

    await this.elementActionService.runAction(contextElement, action, {
      value: null,
      item: null,
      row: null,
      pageIndex: this.currentPageIndex(),
      pageNumber: this.currentPageNumber(),
    });
  }

  async onDialogFooterActionClick(action: IElementActionConfig): Promise<void> {
    const contextElement = this.resolveDialogActionElement();

    if (!contextElement) {
      return;
    }

    await this.elementActionService.runAction(contextElement, action, {
      value: null,

      item: null,

      row: null,

      dialogTitle: this.dialogTitle(),

      dialogDescription: this.dialogDescription(),
    });
  }

  private shouldUseCustomActionButtonStyle(
    action: IElementActionConfig | null | undefined,
  ): boolean {
    if (typeof action?.useCustomButtonStyle === 'boolean') {
      return action.useCustomButtonStyle;
    }
    const variant = String(action?.buttonVariant ?? '')
      .trim()
      .toLowerCase();
    const tone = String(action?.buttonTone ?? '')
      .trim()
      .toLowerCase();
    return (
      (variant.length > 0 && variant !== 'outlined') ||
      (tone.length > 0 && tone !== 'neutral' && tone !== 'default')
    );
  }

  reopenDialog(): void {
    this.clearDialogCloseAnimation();
    this.dialogDrag.reset();
    this.dialogOpen.set(true);
  }

  async onDialogCloseClick(): Promise<void> {
    const actions = Array.isArray(this.settings()?.['dialogCloseEvents'])
      ? ([...(this.settings()?.['dialogCloseEvents'] as unknown[])] as IElementActionConfig[])
      : [];

    const contextElement = this.resolveDialogActionElement();

    const visibleEntries = this.visiblePageEntries();

    const currentEntry = visibleEntries[this.currentPageIndex()] ?? visibleEntries[0] ?? null;

    if (contextElement && actions.length > 0) {
      await this.elementActionService.runActions(contextElement, actions, 'click', {
        value: null,

        item: null,

        row: null,
      });
    }

    this.dialogOpen.set(false);
    this.beginDialogCloseAnimation();

    this.ngxViewBuilderApiService.notifyDialogClosed(
      currentEntry?.sourceIndex ?? -1,

      currentEntry?.page?.name ?? null,

      this.dialogTitle(),

      'close-button',
    );
  }

  currentPageNumber(): number {
    if (this.pagesCount() === 0) return 0;

    return this.currentPageIndex() + 1;
  }

  pagesCount(): number {
    return this.visiblePageEntries().length;
  }

  getElement(name: string): any {
    return this.structureService.getPreviewElement(name);
  }

  private normalizeChromeActions(
    actions: IElementActionConfig[] | null | undefined,
  ): IElementActionConfig[] {
    if (!Array.isArray(actions)) {
      return [];
    }
    return actions.filter((action) => action && typeof action === 'object');
  }

  private applyNumberingContext(): void {
    applyRuntimeNumberingContext({
      visiblePageEntries: this.visiblePageEntries(),
      getElement: (name) =>
        (this.structureService.flatModelMap[name] as ElementBaseModel | undefined) ??
        (this.getElement(name) as ElementBaseModel | null),
    });
  }

  resolveRowJustify(parentElement: ElementBaseModel | null): string | null {
    const normalized = String(parentElement?.['contentJustify'] ?? '').trim();

    return normalized || null;
  }

  resolveRowAlign(parentElement: ElementBaseModel | null): string | null {
    const normalized = String(parentElement?.['contentAlign'] ?? '').trim();

    return normalized || null;
  }

  resolveRowGap(parentElement: ElementBaseModel | null): string | null {
    return this.normalizeCssSize(parentElement?.['contentGap']);
  }

  resolveRowStyle(parentElement: ElementBaseModel | null): Record<string, string | null> {
    const display = this.normalizeContentDisplay(parentElement?.['contentDisplay']);

    const useGrid = display === 'grid';

    return {
      display,

      'flex-direction': useGrid
        ? null
        : this.normalizeFlexDirection(parentElement?.['flexDirection']),

      'flex-wrap': useGrid ? null : 'wrap',

      'justify-content': this.resolveRowJustify(parentElement),

      'align-items': this.resolveRowAlign(parentElement),

      gap: this.resolveRowGap(parentElement),

      // When the container carries its own contentGap it owns the spacing between rows, so the default gap is not needed.
      'margin-top': this.resolveRowGap(parentElement) ? '0px' : null,

      'grid-template-columns': useGrid
        ? this.normalizeCssTemplate(parentElement?.['gridTemplateColumns'])
        : null,

      'grid-auto-rows': useGrid ? this.normalizeCssTemplate(parentElement?.['gridAutoRows']) : null,
    };
  }

  resolveColumnStyle(
    parentElement: ElementBaseModel | null,

    element: ElementBaseModel | null,
  ): Record<string, string | null> {
    const isVerticalFlexLayout =
      this.normalizeContentDisplay(parentElement?.['contentDisplay']) === 'flex' &&
      this.normalizeFlexDirection(parentElement?.['flexDirection']) === 'column';

    return buildResponsiveColumnStyle({
      width: element?.width,

      tabletWidth: element?.['tabletWidth'],

      // On a canvas, columns without a phone width stack on phones, as web pages do;
      // squeezing three cards into one 375px row is never what a page wants.
      mobileWidth:
        element?.['mobileWidth'] || (this.isCanvasMode() && !element?.fitContent ? '100%' : ''),

      fitContent: Boolean(element?.fitContent),

      isTablet: this.deviceMode() === 'tablet',

      isMobile: this.deviceMode() === 'mobile',

      isVerticalFlexLayout,
    });
  }

  private setCurrentPage(index: number): void {
    const visibleEntries = this.visiblePageEntries();

    const maxIndex = Math.max(visibleEntries.length - 1, 0);

    const safeIndex = Math.max(0, Math.min(index, maxIndex));

    if (safeIndex === this.currentPageIndex()) return;

    this.currentPageIndex.set(safeIndex);

    const entry = visibleEntries[safeIndex];

    this.ngxViewBuilderApiService.notifyCurrentPageChanged(
      entry?.sourceIndex ?? -1,

      entry?.page?.name ?? null,
    );
  }

  private async goToPage(index: number): Promise<void> {
    const visibleEntries = this.visiblePageEntries();

    const maxIndex = Math.max(visibleEntries.length - 1, 0);

    const safeIndex = Math.max(0, Math.min(index, maxIndex));

    if (safeIndex === this.currentPageIndex()) {
      return;
    }

    const canNavigate = await this.canNavigateToPage(safeIndex);

    if (!canNavigate) {
      return;
    }

    this.setCurrentPage(safeIndex);
  }

  private async canNavigateToPage(targetIndex: number): Promise<boolean> {
    const currentIndex = this.currentPageIndex();

    if (targetIndex <= currentIndex) {
      return true;
    }

    if (!this.useStepNavigation()) {
      return true;
    }

    if (this.isStepLocked(targetIndex)) {
      this.validationSummary.set('preview.step.blocked');

      return false;
    }

    if (this.allowStepWithoutValidation() || this.isGlobalReadOnlyMode()) {
      return true;
    }

    return this.validateCurrentPage();
  }

  /**
   * A step is left once its own fields pass: a required field or a rule two steps on must
   * not hold the person on the first one. Errors further on show up when they get there,
   * and Submit still checks the whole form.
   */
  private async validateCurrentPage(): Promise<boolean> {
    if (!this.validatorService.isValidationDisplayEnabled()) {
      this.validationDisplayFromStep = true;
    }

    this.validationScope = 'page';

    this.validatorService.setValidationDisplayEnabled(true);

    await this.validatorService.evaluateAllValidators();

    const isValid = this.applyValidationState(this.scopedIssueEntries(), true);

    // Errors a step check turned on end with that step: the next one starts clean, as if
    // nothing had been checked yet. Validate and Submit keep theirs on.
    if (isValid && this.validationDisplayFromStep) {
      this.validationDisplayFromStep = false;

      this.validatorService.setValidationDisplayEnabled(false);
    }

    return isValid;
  }

  /** What the issue list covers: the whole form (Validate, Submit) or the step being left. */
  private validationScope: 'form' | 'page' = 'form';

  /** Error display was turned on by a step check rather than by Validate or Submit. */
  private validationDisplayFromStep = false;

  /** The issues within the current scope; elements outside any page count on every step. */
  private scopedIssueEntries(): IValidationIssueEntry[] {
    const entries = this.collectValidationIssueEntries();

    if (this.validationScope !== 'page') {
      return entries;
    }

    const currentIndex = this.currentPageIndex();

    return entries.filter(
      (entry) => entry.pageVisibleIndex === currentIndex || entry.pageName === null,
    );
  }

  private lastRefreshedStructure: unknown = null;

  private refreshViewModel(): void {
    const structure = this.structureService.getPreviewStructure();

    if (!structure) return;

    const pages = Array.isArray(structure.pages) ? structure.pages : [];

    this.pages.set([...pages]);

    this.settings.set(structure.settings ?? null);

    this.headerModel.set(structure.header ?? null);

    const languagesFromLocalization = structure.localization?.languages ?? [];

    const fallbackLanguage = String(structure.settings?.language ?? 'en').trim() || 'en';

    const languages = Array.from(new Set([fallbackLanguage, ...languagesFromLocalization]));

    this.languages.set(languages);

    // A change to the structure on screen (a host property write, a setting) refreshes
    // the view; only a structure that was rendered anew starts the session state over,
    // so messages already shown, an open dialog and the chosen language survive it.
    if (structure !== this.lastRefreshedStructure) {
      this.lastRefreshedStructure = structure;

      this.selectedLanguage.set(fallbackLanguage);

      this.dialogOpen.set(true);

      this.validatorService.setValidationDisplayEnabled(false);

      this.validationDisplayFromStep = false;

      this.validationScope = 'form';

      this.validationIssueEntries.set([]);

      this.validationPanelOpen.set(false);

      this.validationIssueCount.set(0);

      this.validationSummary.set(null);
    }

    this.applyInteractionState();

    this.ensureCurrentPageIndexInRange();

    this.applyNumberingContext();
  }

  private rebuildPreview(): void {
    const structureJson = this.ngxViewBuilderApiService.getStructure() as IStructure | null;

    if (!structureJson) return;

    this.previewRendererService.toModel(structureJson);
  }

  private collectValidationIssues(): INgxViewBuilderValidationIssue[] {
    return this.toPublicValidationIssues(this.collectValidationIssueEntries());
  }

  private applyValidationState(
    issueEntries: IValidationIssueEntry[],

    openPanelWhenInvalid: boolean,
  ): boolean {
    const issues = this.toPublicValidationIssues(issueEntries);

    const isValid = issues.length === 0;

    // A field that came back into view empty keeps its error to itself until it is touched
    // or the form is checked again, so the list and the count leave it out too. The host
    // still hears about every issue.
    const shownEntries = issueEntries.filter(
      (entry) => !this.validatorService.isValidationQuiet(entry.dataPath || entry.elementName),
    );

    const shownValid = shownEntries.length === 0;

    const issueCount = shownEntries.reduce((sum, entry) => sum + entry.errors.length, 0);

    this.validationIssueEntries.set(shownEntries);

    this.validationIssueCount.set(issueCount);

    this.validationSummary.set(
      shownValid ? 'preview.validation.valid' : 'preview.validation.invalid',
    );

    if (shownValid || !this.showValidationIssuesModal()) {
      this.validationPanelOpen.set(false);
    } else if (openPanelWhenInvalid) {
      this.validationPanelOpen.set(true);
    }

    this.ngxViewBuilderApiService.notifyValidationResult(isValid, issues);

    return isValid;
  }

  private toPublicValidationIssues(
    issueEntries: IValidationIssueEntry[],
  ): INgxViewBuilderValidationIssue[] {
    return issueEntries.map((entry) => ({
      elementName: entry.elementName,

      dataPath: entry.dataPath,

      errors: [...entry.errors],
    }));
  }

  private async syncValidationAfterDataChange(): Promise<void> {
    if (this.validationSyncInProgress) {
      this.validationSyncQueued = true;

      return;
    }

    this.validationSyncInProgress = true;

    try {
      await this.validatorService.evaluateAllValidators();

      this.applyValidationState(this.scopedIssueEntries(), false);
    } finally {
      this.validationSyncInProgress = false;

      if (this.validationSyncQueued) {
        this.validationSyncQueued = false;

        void this.syncValidationAfterDataChange();
      }
    }
  }

  private collectValidationIssueEntries(): IValidationIssueEntry[] {
    const pageLookup = this.buildTopLevelElementPageLookup();

    const entries = Object.values(this.structureService.flatModelMap ?? {})

      .filter((element): element is ElementBaseModel => {
        const model = element as ElementBaseModel;

        if (!model) return false;

        if (Boolean((model as unknown as Record<string, unknown>)['__pfInteractionLocked'])) {
          return false;
        }

        if (model.hidden || model.disabled) return false;

        return Array.isArray(model.errors) && model.errors.length > 0;
      })

      .map((element) => {
        const pageLocation = this.resolveElementPageLocation(element, pageLookup);

        return {
          elementName: String(element.name ?? '').trim(),

          elementLabel: String(element.label ?? element.name ?? '').trim(),

          dataPath: String(element.dataPath ?? '').trim(),

          errors: [...(element.errors ?? [])],

          pageName: pageLocation.pageName,

          pageSourceIndex: pageLocation.pageSourceIndex,

          pageVisibleIndex: pageLocation.pageVisibleIndex,
        };
      });

    return entries.sort((left, right) => {
      if (left.pageSourceIndex !== right.pageSourceIndex) {
        return left.pageSourceIndex - right.pageSourceIndex;
      }

      if (left.pageVisibleIndex !== right.pageVisibleIndex) {
        return left.pageVisibleIndex - right.pageVisibleIndex;
      }

      return String(left.elementLabel ?? left.elementName).localeCompare(
        String(right.elementLabel ?? right.elementName),
      );
    });
  }

  private buildTopLevelElementPageLookup(): Map<string, IPageLocation> {
    const lookup = new Map<string, IPageLocation>();

    const visibleIndexByPageName = new Map<string, number>();

    this.visiblePageEntries().forEach((entry, visibleIndex) => {
      const pageName = String(entry.page?.name ?? '').trim();

      if (!pageName) {
        return;
      }

      visibleIndexByPageName.set(pageName, visibleIndex);
    });

    this.pages().forEach((page, sourceIndex) => {
      const pageName = String(page?.name ?? '').trim();

      if (!pageName) {
        return;
      }

      const refs = new Set<string>();

      this.collectRowElementRefs(page.rows, refs);

      const pageVisibleIndex = visibleIndexByPageName.get(pageName) ?? -1;

      refs.forEach((ref) => {
        if (lookup.has(ref)) {
          return;
        }

        lookup.set(ref, {
          pageName,

          pageSourceIndex: sourceIndex,

          pageVisibleIndex,
        });
      });
    });

    return lookup;
  }

  private collectRowElementRefs(rows: IRow[] | undefined, refs: Set<string>): void {
    if (!Array.isArray(rows)) {
      return;
    }

    rows.forEach((row) => {
      row?.columns?.forEach((column: IColumn) => {
        const elementRef = String(column?.elementRef ?? '').trim();

        if (elementRef) {
          refs.add(elementRef);
        }

        this.collectRowElementRefs(column?.rows, refs);

        const tabRows = column?.tabRows ?? {};

        Object.keys(tabRows).forEach((tabKey) => {
          this.collectRowElementRefs(tabRows[tabKey], refs);
        });
      });
    });
  }

  private resolveElementPageLocation(
    element: ElementBaseModel,

    pageLookup: Map<string, IPageLocation>,
  ): IPageLocation {
    const pageNameFromHierarchy = this.resolveElementPageName(element);

    if (pageNameFromHierarchy) {
      return {
        pageName: pageNameFromHierarchy,

        pageSourceIndex: this.findPageSourceIndexByName(pageNameFromHierarchy),

        pageVisibleIndex: this.findVisiblePageIndexByName(pageNameFromHierarchy),
      };
    }

    const ownerName = this.resolveTopLevelOwnerName(element);

    if (ownerName && pageLookup.has(ownerName)) {
      return pageLookup.get(ownerName) as IPageLocation;
    }

    const dataPathRoot = this.resolveRootToken(element?.dataPath);

    if (dataPathRoot && pageLookup.has(dataPathRoot)) {
      return pageLookup.get(dataPathRoot) as IPageLocation;
    }

    const schemaPathRoot = this.resolveRootToken(element?.schemaPath);

    if (schemaPathRoot && pageLookup.has(schemaPathRoot)) {
      return pageLookup.get(schemaPathRoot) as IPageLocation;
    }

    return {
      pageName: null,

      pageSourceIndex: Number.MAX_SAFE_INTEGER,

      pageVisibleIndex: -1,
    };
  }

  private resolveTopLevelOwnerName(element: ElementBaseModel): string | null {
    const visited = new Set<ElementBaseModel>();

    let current: ElementBaseModel | null = element;

    let ownerName = String(element?.name ?? '').trim();

    while (current && !visited.has(current)) {
      visited.add(current);

      const currentName = String(current.name ?? '').trim();

      if (currentName) {
        ownerName = currentName;
      }

      current = (current.parentElement as ElementBaseModel | null) ?? null;
    }

    return ownerName || null;
  }

  private resolveRootToken(path: string | undefined): string {
    const normalizedPath = String(path ?? '').trim();

    if (!normalizedPath) {
      return '';
    }

    const match = normalizedPath.match(/^[^.\[]+/);

    return String(match?.[0] ?? '').trim();
  }

  private resolveElementPageName(element: ElementBaseModel): string | null {
    const visited = new Set<ElementBaseModel>();

    let current: ElementBaseModel | null = element;

    while (current && !visited.has(current)) {
      visited.add(current);

      const type = String(current.type ?? '')
        .trim()

        .toLowerCase();

      if (type === 'page') {
        const pageName = String(current.name ?? '').trim();

        return pageName || null;
      }

      current = (current.parentElement as ElementBaseModel | null) ?? null;
    }

    return null;
  }

  private findVisiblePageIndexByName(pageName: string | null): number {
    const normalizedName = String(pageName ?? '').trim();

    if (!normalizedName) {
      return -1;
    }

    return this.visiblePageEntries().findIndex(
      (entry) => String(entry.page?.name ?? '').trim() === normalizedName,
    );
  }

  private findPageSourceIndexByName(pageName: string | null): number {
    const normalizedName = String(pageName ?? '').trim();

    if (!normalizedName) {
      return Number.MAX_SAFE_INTEGER;
    }

    const index = this.pages().findIndex(
      (page) => String(page?.name ?? '').trim() === normalizedName,
    );

    return index >= 0 ? index : Number.MAX_SAFE_INTEGER;
  }

  private async focusValidationIssue(issue: IValidationIssueEntry): Promise<void> {
    const container = await this.waitForIssueContainer(issue);

    if (!container) {
      return;
    }

    container.scrollIntoView({
      behavior: 'smooth',

      block: 'center',

      inline: 'nearest',
    });

    const target =
      container.querySelector<HTMLElement>(
        'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ) ?? container;

    target.focus({ preventScroll: true });
  }

  private async waitForIssueContainer(
    issue: IValidationIssueEntry,

    maxAttempts = 20,
  ): Promise<HTMLElement | null> {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

      const root =
        this.previewFrameShell?.nativeElement ?? this.previewContentHost?.nativeElement ?? null;

      if (!root) {
        return null;
      }

      const container = this.findIssueContainer(root, issue);

      if (container) {
        return container;
      }

      await new Promise<void>((resolve) => setTimeout(resolve, 25));
    }

    return null;
  }

  private findIssueContainer(root: HTMLElement, issue: IValidationIssueEntry): HTMLElement | null {
    const byPath = String(issue.dataPath ?? '').trim()
      ? (root.querySelector(
          `[data-nvb-data-path="${this.escapeSelector(String(issue.dataPath ?? '').trim())}"]`,
        ) as HTMLElement | null)
      : null;

    const byName = String(issue.elementName ?? '').trim()
      ? (root.querySelector(
          `[data-nvb-element-name="${this.escapeSelector(String(issue.elementName ?? '').trim())}"]`,
        ) as HTMLElement | null)
      : null;

    return byPath ?? byName;
  }

  private escapeSelector(value: string): string {
    return String(value ?? '').replace(/["\\]/g, '\\$&');
  }

  private isPageVisible(page: IPage): boolean {
    const pageModel = this.getElement(page?.name);

    if (!pageModel) {
      return true;
    }

    return !pageModel.hidden;
  }

  private ensureCurrentPageIndexInRange(): void {
    const visibleCount = this.visiblePageEntries().length;

    if (visibleCount <= 0) {
      this.currentPageIndex.set(0);

      return;
    }

    if (this.currentPageIndex() >= visibleCount) {
      this.currentPageIndex.set(visibleCount - 1);
    }
  }

  private resolveDialogActionElement(): ElementBaseModel | null {
    const visibleEntries = this.visiblePageEntries();

    const currentEntry = visibleEntries[this.currentPageIndex()] ?? visibleEntries[0] ?? null;

    const pageName = String(currentEntry?.page?.name ?? '').trim();

    if (!pageName) {
      return null;
    }

    return (this.getElement(pageName) as ElementBaseModel) ?? null;
  }

  private applyInteractionState(): void {
    const structure = this.structureService.getPreviewStructure();

    if (!structure) {
      return;
    }

    const visitedElements = new Set<ElementBaseModel>();

    const globalReadonly =
      this.normalizeInteractionStatus(structure.settings?.['status']) === 'readonly';

    this.pages().forEach((page) => {
      const pageElement = this.getElement(page?.name) as ElementBaseModel | null;

      const pageStatusReadonly =
        this.normalizeInteractionStatus(pageElement?.['status'] ?? page?.status) === 'readonly';

      const pageVisit = this.applyElementInteractionState(
        pageElement,

        { readOnly: globalReadonly, disabled: false },

        {
          readOnly: pageStatusReadonly || Boolean(page?.['readOnly']),
          disabled: Boolean(page?.['disabled']),
        },
      );

      if (pageElement) {
        visitedElements.add(pageElement);
      }

      this.applyRowsInteractionState(page.rows, pageVisit.propagate, visitedElements);
    });

    Object.values(this.structureService.flatModelMap ?? {}).forEach((element) => {
      const model = element as ElementBaseModel;

      if (visitedElements.has(model)) {
        return;
      }

      if (this.isManagedByDynamicPanel(model)) {
        return;
      }

      this.restoreElementInteractionState(model);
    });
  }

  private isManagedByDynamicPanel(element: ElementBaseModel): boolean {
    // DynamicTable row/column models only inherit `isTemplateElement` from their
    // own table (false when the table isn't itself nested in another template),
    // so gate on the generating container's type alone rather than requiring
    // `isTemplateElement` too - static containers never set `parentElement`.
    const parentType = element?.parentElement?.type;
    return (
      parentType === ElementTypesEnum.DYNAMIC_PANEL || parentType === ElementTypesEnum.DYNAMIC_TABLE
    );
  }

  private resetInteractionStateCacheForPropertyChange(payload: unknown): void {
    const change = (payload ?? {}) as Record<string, unknown>;
    // The API announces { elementNameOrPath, propertyKey }, the builder { elementName, key }.
    const key = String(change['key'] ?? change['propertyKey'] ?? '').trim();
    if (
      key !== 'readOnly' &&
      key !== 'disabled' &&
      key !== 'inheritParentState' &&
      key !== 'ignoreParentState' &&
      key !== 'status'
    ) {
      return;
    }

    const elementName = String(change['elementName'] ?? change['elementNameOrPath'] ?? '').trim();
    if (!elementName) {
      return;
    }

    const element = this.getElement(elementName) as ElementBaseModel | null;
    if (!element) {
      return;
    }

    if (key === 'readOnly') {
      element.readOnly = Boolean(change['value']);
      delete element['status'];
    }
    if (key === 'disabled') {
      element.disabled = Boolean(change['value']);
    }
    if (key === 'inheritParentState') {
      element['inheritParentState'] = Boolean(change['value']);
      delete element['ignoreParentState'];
    }
    if (key === 'ignoreParentState') {
      element['ignoreParentState'] = Boolean(change['value']);
      delete element['inheritParentState'];
    }

    delete element['__pfBaseReadOnly'];
    delete element['__pfBaseDisabled'];
  }

  private applyRowsInteractionState(
    rows: IRow[] | undefined,

    parentState: {
      readOnly: boolean;
      disabled: boolean;
      hidden?: boolean;
    },

    visitedElements: Set<ElementBaseModel>,
  ): void {
    if (!Array.isArray(rows)) {
      return;
    }

    rows.forEach((row) => {
      row?.columns?.forEach((column) => {
        const elementRef = String(column?.elementRef ?? '').trim();

        if (!elementRef) {
          return;
        }

        const element = this.getElement(elementRef) as ElementBaseModel | null;

        const elementVisit = this.applyElementInteractionState(element, parentState);

        if (element) {
          visitedElements.add(element);
        }

        this.applyRowsInteractionState(
          column?.rows,

          elementVisit.propagate,

          visitedElements,
        );

        const tabRows = column?.tabRows ?? {};

        Object.keys(tabRows).forEach((tabKey) => {
          this.applyRowsInteractionState(
            tabRows[tabKey],

            elementVisit.propagate,

            visitedElements,
          );
        });
      });
    });
  }

  private applyElementInteractionState(
    element: ElementBaseModel | null,

    parentState: {
      readOnly: boolean;
      disabled: boolean;
      hidden?: boolean;
    },

    forceLocalState: {
      readOnly?: boolean;
      disabled?: boolean;
    } = {},
  ): {
    propagate: {
      readOnly: boolean;
      disabled: boolean;
      hidden?: boolean;
    };
  } {
    if (!element) {
      return { propagate: parentState };
    }

    if (typeof element['__pfBaseReadOnly'] !== 'boolean') {
      element['__pfBaseReadOnly'] = Boolean(element.readOnly) && !element['__pfLogicReadOnly'];
    }

    if (typeof element['__pfBaseDisabled'] !== 'boolean') {
      // A `disableIf` result is not the element's own state.
      element['__pfBaseDisabled'] = Boolean(element.disabled) && !element['__pfLogicDisabled'];
    }

    const baseReadOnly = Boolean(element['__pfBaseReadOnly']);

    const baseDisabled = Boolean(element['__pfBaseDisabled']);

    const logicReadonly = Boolean(element['__pfLogicReadOnly']);

    const logicDisabled = Boolean(element['__pfLogicDisabled']);

    const inheritParentState = this.resolveInheritParentState(element);

    const inheritedReadonly = Boolean(parentState.readOnly) && inheritParentState;

    const inheritedDisabled = Boolean(parentState.disabled) && inheritParentState;

    const localReadonly =
      Boolean(forceLocalState.readOnly) ||
      this.normalizeInteractionStatus(element?.['status']) === 'readonly' ||
      baseReadOnly ||
      logicReadonly;

    const localDisabled = Boolean(forceLocalState.disabled) || baseDisabled || logicDisabled;

    const propagate = {
      readOnly: inheritedReadonly || localReadonly,
      disabled: inheritedDisabled || localDisabled,
      // Whatever sits in a hidden panel or page is off screen too, whatever the element
      // says about inheriting its parent's state.
      hidden: Boolean(parentState.hidden) || Boolean(element.hidden),
    };

    const interactionLocked = propagate.readOnly || propagate.disabled;

    element.readOnly = propagate.readOnly;

    element.disabled = propagate.disabled;

    element['__pfInteractionLocked'] = interactionLocked;

    element['__pfInteractionReadonly'] = propagate.readOnly;

    element['__pfInteractionDisabled'] = propagate.disabled;

    // Ancestor-only flags (excludes this element's own base/logic state), so
    // ExpressionService can tell "disabled because a parent locked me" apart
    // from "disabled because my own disableIf said so" without folding its
    // own previous logic result back into itself as false "inheritance".
    element['__pfAncestorReadonly'] = inheritedReadonly;

    element['__pfAncestorDisabled'] = inheritedDisabled;

    // Containers do not copy `hidden` to their children; validation reads this flag so a
    // required field in a hidden panel neither blocks the form nor waits there in red.
    element['__pfAncestorHidden'] = Boolean(parentState.hidden);

    return {
      propagate,
    };
  }

  private restoreElementInteractionState(element: ElementBaseModel): void {
    if (!element) {
      return;
    }

    if (typeof element['__pfBaseReadOnly'] === 'boolean') {
      element.readOnly =
        Boolean(element['__pfBaseReadOnly']) || Boolean(element['__pfLogicReadOnly']);
    }

    if (typeof element['__pfBaseDisabled'] === 'boolean') {
      element.disabled = Boolean(element['__pfBaseDisabled']);
    }

    element['__pfInteractionLocked'] =
      Boolean(element.readOnly) ||
      Boolean(element.disabled) ||
      Boolean(element['__pfLogicReadOnly']) ||
      Boolean(element['__pfLogicDisabled']);

    element['__pfInteractionReadonly'] = false;
    element['__pfInteractionDisabled'] = false;
    element['__pfAncestorHidden'] = false;
  }

  private resolveInheritParentState(element: ElementBaseModel): boolean {
    const explicitInherit = element?.['inheritParentState'];
    if (explicitInherit !== undefined && explicitInherit !== null) {
      return Boolean(explicitInherit);
    }
    return !Boolean(element?.['ignoreParentState']);
  }

  private initializeFrameMeasurement(): void {
    const frameShell = this.previewFrameShell?.nativeElement;

    if (!frameShell || typeof ResizeObserver === 'undefined') {
      this.updateMeasuredFrameWidth();

      return;
    }

    this.frameResizeObserver?.disconnect();

    this.frameResizeObserver = new ResizeObserver(() => {
      this.updateMeasuredFrameWidth();
    });

    this.frameResizeObserver.observe(frameShell);

    this.updateMeasuredFrameWidth();
  }

  private updateMeasuredFrameWidth(): void {
    const width = this.previewFrameShell?.nativeElement?.getBoundingClientRect().width ?? 0;

    this.measuredFrameWidthPx.set(width > 0 ? width : null);

    // Element wrapping follows the content container width, not the window width.
    setViewportContentWidth(width > 0 ? width : null);

    this.syncRuntimeDeviceMode();
  }

  private syncRuntimeDeviceMode(): void {
    if (!this.isRuntimeMode()) {
      return;
    }

    const nextMode = this.resolveRuntimeDeviceMode();
    if (this.deviceMode() !== nextMode) {
      this.deviceMode.set(nextMode);
    }
  }

  private resolveRuntimeDeviceMode(): PreviewDeviceMode {
    if (isMobileViewportWidth()) {
      return 'mobile';
    }

    if (isTabletViewportWidth()) {
      return 'tablet';
    }

    return 'desktop';
  }

  private removeFrameResizeListeners(): void {
    if (this.frameResizeMoveHandler) {
      document.removeEventListener('mousemove', this.frameResizeMoveHandler);

      this.frameResizeMoveHandler = null;
    }

    if (this.frameResizeUpHandler) {
      document.removeEventListener('mouseup', this.frameResizeUpHandler);

      this.frameResizeUpHandler = null;
    }
  }

  private clampFrameWidth(value: number, hostWidth: number): number {
    const minWidth = this.resolveMinFrameWidth();

    const maxWidth = Math.max(minWidth, Math.floor(hostWidth - 12));

    return Math.round(Math.min(Math.max(value, minWidth), maxWidth));
  }

  private resolveMinFrameWidth(): number {
    if (this.deviceMode() === 'mobile') {
      return 280;
    }

    if (this.deviceMode() === 'tablet') {
      return 420;
    }

    return 520;
  }

  private resolveCssWidthInPixels(cssWidth: string, hostWidth: number): number {
    const normalizedWidth = String(cssWidth ?? '')
      .trim()

      .toLowerCase();

    if (!normalizedWidth) {
      return this.resolveMinFrameWidth();
    }

    if (normalizedWidth.endsWith('%')) {
      const percentValue = parseFloat(normalizedWidth.slice(0, -1));

      if (!Number.isNaN(percentValue)) {
        return (hostWidth * percentValue) / 100;
      }
    }

    if (normalizedWidth.endsWith('px')) {
      const pxValue = parseFloat(normalizedWidth.slice(0, -2));

      if (!Number.isNaN(pxValue)) {
        return pxValue;
      }
    }

    const numericValue = parseFloat(normalizedWidth);

    if (!Number.isNaN(numericValue)) {
      return numericValue;
    }

    return this.resolveMinFrameWidth();
  }

  private resolveControlPosition(
    runtimeValue: unknown,

    settingsValue: unknown,

    fallback: PreviewControlPosition,
  ): PreviewControlPosition {
    const runtimePosition = this.normalizeControlPosition(runtimeValue);

    if (runtimePosition) {
      return runtimePosition;
    }

    const settingsPosition = this.normalizeControlPosition(settingsValue);

    if (settingsPosition) {
      return settingsPosition;
    }

    return fallback;
  }

  private resolveBooleanPreference(
    runtimeValue: unknown,

    settingsValue: unknown,

    fallback: boolean,
  ): boolean {
    if (typeof runtimeValue === 'boolean') {
      return runtimeValue;
    }

    if (typeof settingsValue === 'boolean') {
      return settingsValue;
    }

    return fallback;
  }

  private hasPosition(position: PreviewControlPosition, placement: 'top' | 'bottom'): boolean {
    if (position === 'both') {
      return true;
    }

    return position === placement;
  }

  private normalizeControlPosition(value: unknown): PreviewControlPosition | null {
    const normalized = String(value ?? '')
      .trim()

      .toLowerCase();

    if (
      normalized === 'top' ||
      normalized === 'bottom' ||
      normalized === 'both' ||
      normalized === 'none'
    ) {
      return normalized;
    }

    return null;
  }

  private normalizeInteractionStatus(value: unknown): NgxViewBuilderInteractionStatus {
    const normalized = String(value ?? '')
      .trim()

      .toLowerCase();

    return normalized === 'readonly' ? 'readonly' : 'default';
  }

  private normalizeCssSize(value: unknown, fallback: string | null = null): string | null {
    return normalizeResponsiveCssSize(value) ?? fallback;
  }

  private normalizeContentDisplay(value: unknown): 'flex' | 'grid' {
    return String(value ?? '')
      .trim()
      .toLowerCase() === 'grid'
      ? 'grid'
      : 'flex';
  }

  private normalizeFlexDirection(value: unknown): 'row' | 'column' {
    return String(value ?? '')
      .trim()
      .toLowerCase() === 'column'
      ? 'column'
      : 'row';
  }

  private normalizeCssTemplate(value: unknown): string | null {
    const normalized = String(value ?? '').trim();

    return normalized || null;
  }

  private normalizeActionButtonVariant(value: unknown): 'filled' | 'outlined' | 'text' {
    const normalized = String(value ?? '')
      .trim()

      .toLowerCase();

    if (normalized === 'filled' || normalized === 'solid') {
      return 'filled';
    }

    if (normalized === 'text') {
      return 'text';
    }

    return 'outlined';
  }

  private normalizeActionButtonTone(value: unknown): 'primary' | 'risk' | 'neutral' {
    const normalized = String(value ?? '')
      .trim()

      .toLowerCase();

    if (normalized === 'primary') {
      return 'primary';
    }

    if (normalized === 'risk' || normalized === 'danger' || normalized === 'error') {
      return 'risk';
    }

    return 'neutral';
  }

  private resolveHeaderVisibility(flag: unknown, value: unknown): boolean {
    if (typeof flag === 'boolean') {
      return flag;
    }
    return String(value ?? '').trim().length > 0;
  }

  private normalizeDialogFooterActionsAlign(value: unknown): 'left' | 'center' | 'right' {
    const normalized = String(value ?? '')
      .trim()

      .toLowerCase();

    if (normalized === 'left') {
      return 'left';
    }

    if (normalized === 'center' || normalized === 'centre') {
      return 'center';
    }

    return 'right';
  }

  protected isContainerElement(type: string | null | undefined): boolean {
    switch (String(type ?? '').trim()) {
      case ElementTypesEnum.PAGE:

      case ElementTypesEnum.PANEL:

      case ElementTypesEnum.OBJECT_PANEL:

      case ElementTypesEnum.DYNAMIC_PANEL:

      case ElementTypesEnum.TABS:

      case ElementTypesEnum.TABS_PRO:

      case ElementTypesEnum.ACCORDION:

      case ElementTypesEnum.PROGRESS_FLOW:

      case ElementTypesEnum.SPLITTER:

      case ElementTypesEnum.DIALOG:

      case ElementTypesEnum.EMPTY_BLOCK:
        return true;

      default:
        return false;
    }
  }

  private resolveConfiguredSettingText(key: string): string | null {
    const settings = this.settings() as Record<string, unknown> | null;

    if (!settings || !Object.prototype.hasOwnProperty.call(settings, key)) {
      return null;
    }

    return String(settings[key] ?? '').trim();
  }
}
