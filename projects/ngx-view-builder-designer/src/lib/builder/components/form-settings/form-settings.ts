import { builderTestId } from '../../utils/builder-test-id';
import {
  Component,
  computed,
  ElementRef,
  inject,
  OnInit,
  signal,
  ChangeDetectionStrategy,
  WritableSignal,
  ViewChild,
} from '@angular/core';
import {
  applyViewportBreakpoints,
  DEFAULT_MOBILE_BREAKPOINT,
  DEFAULT_TABLET_BREAKPOINT,
} from '@ngxviewbuilder/runtime';
import { FormsModule } from '@angular/forms';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { EventActionsAttribute } from '../attribute-components/event-actions-attribute/event-actions-attribute';
import { CreatorStructureService } from '@ngxviewbuilder/runtime';
import { ILocalization } from '@ngxviewbuilder/runtime';
import { EventService } from '@ngxviewbuilder/runtime';
import { LocalizationService } from '@ngxviewbuilder/runtime';
import { NgxViewBuilderApiService } from '@ngxviewbuilder/runtime';
import { NgxViewBuilderMcpBridgeService } from '../../services/ngx-view-builder-mcp-bridge.service';
import { StructureService } from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { NvbSelect } from '@ngxviewbuilder/runtime';
import { UiTranslationService } from '@ngxviewbuilder/runtime';
import {
  COMMON_LANGUAGE_CODES,
  languageName,
  resolveLanguageCode,
} from '../../utils/language-names';
import { HeaderModel } from '@ngxviewbuilder/runtime';
import { LOCALE_CHOICES } from '@ngxviewbuilder/runtime';
import {
  normalizeCssSizeUnit,
  NgxViewBuilderSizeUnit,
  resolveCssSizeSetting,
  resolveStructureSettings,
  pruneStructureSettings,
} from '@ngxviewbuilder/runtime';

@Component({
  selector: 'form-settings',
  imports: [NvbSelect, FormsModule, UiTranslatePipe, EventActionsAttribute],
  providers: [{ provide: StructureService, useExisting: CreatorStructureService }],
  templateUrl: './form-settings.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './form-settings.scss',
})
export class FormSettings implements OnInit {
  /** Test ids: `builder-form-settings-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('form-settings');

  private structureService = inject(CreatorStructureService);

  private localizationService = inject(LocalizationService);

  private ngxViewBuilderApiService = inject(NgxViewBuilderApiService);

  private eventService = inject(EventService);

  private mcpBridge = inject(NgxViewBuilderMcpBridgeService);


  private uiTranslationService = inject(UiTranslationService);

  private hostRef = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Left-hand index of the sections; the page is long enough to need one. */
  readonly sectionLinks = [
    { id: 'nvb-settings-layout', key: 'settings.layout', label: 'Layout' },
    { id: 'nvb-settings-language', key: 'settings.languageAndFormats', label: 'Language and formats' },
    { id: 'nvb-settings-behaviour', key: 'settings.behaviour', label: 'Behaviour' },
    { id: 'nvb-settings-header', key: 'settings.header', label: 'Form header' },
    { id: 'nvb-settings-navigation', key: 'settings.navigation', label: 'Navigation and actions' },
    { id: 'nvb-settings-rendering', key: 'settings.dialog', label: 'Rendering and dialog' },
    { id: 'nvb-settings-ai', key: 'settings.mcp', label: 'AI access (MCP)' },
  ];

  scrollToSection(id: string): void {
    this.hostRef.nativeElement
      .querySelector(`#${id}`)
      ?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  newLanguage = '';

  /** The add-language picker; cleared by hand because its bound value never changes. */
  @ViewChild('addLanguageSelect') private addLanguageSelect?: NvbSelect;

  private resetAddLanguageSelect(): void {
    queueMicrotask(() => this.addLanguageSelect?.writeValue(''));
  }

  languageSuggestions = computed<{ code: string; name: string }[]>(() => {
    const existing = new Set(this.languageChoices());
    return COMMON_LANGUAGE_CODES.filter((code) => !existing.has(code)).map((code) => ({
      code,
      name: this.languageName(code),
    }));
  });

  languageName(code: string): string {
    return languageName(code, this.uiTranslationService.getLanguage());
  }

  addSupportedLanguage(): void {
    this.resetAddLanguageSelect();
    const code = resolveLanguageCode(this.newLanguage, this.uiTranslationService.getLanguage());
    this.newLanguage = '';
    if (!code || this.languageChoices().includes(code)) {
      return;
    }
    this.setSupportedLanguages([...this.languageChoices(), code].join(','));
  }

  removeSupportedLanguage(code: string): void {
    if (code === this.defaultLanguage()) {
      return;
    }
    this.setSupportedLanguages(this.languageChoices().filter((entry) => entry !== code).join(','));
  }

  /**
   * While no bridge runs, the section offers to connect to the hosted MCP server: nothing
   * dials out until the person asks.
   */
  readonly mcpStatus = this.mcpBridge.status;

  /** The host switched AI access off (`mcp: false`), so the section is not shown at all. */
  readonly mcpDisabled = this.mcpBridge.disabledByHost;

  /** Why the server has no room for this tab right now, or null. */
  readonly mcpAccessProblem = this.mcpBridge.accessProblem;

  readonly mcpStartedFromSettings = this.mcpBridge.startedFromSettings;

  /** The pairing key shows once the server has accepted this tab. */
  readonly showMcpKey = computed(() => this.mcpStatus() === 'connected' && !this.mcpAccessProblem());

  readonly mcpSessionKey = this.mcpBridge.sessionKey;

  readonly mcpClientUrl = this.mcpBridge.clientUrl;

  readonly mcpPairedClients = this.mcpBridge.pairedClients;

  /** One AI app can hold several sessions (a reconnect, a second chat): name it once. */
  readonly mcpPairedClientNames = computed(() =>
    [...new Set(this.mcpPairedClients().map((client) => client.name))].join(', '),
  );

  readonly mcpError = this.mcpBridge.lastError;

  readonly mcpKeyIssuedByHost = this.mcpBridge.keyIssuedByHost;

  /** Which value was just copied, for a moment of "Copied" on its button. */
  readonly mcpCopied = signal<'url' | 'key' | null>(null);

  private mcpCopiedTimer: ReturnType<typeof setTimeout> | null = null;

  width = signal<string>('1182');

  widthUnit = signal<NgxViewBuilderSizeUnit>('px');

  language = signal<string>('en');

  languageChoices = signal<string[]>(['en']);

  locale = signal<string>('');

  localeChoices = LOCALE_CHOICES;

  elementSpacing = signal<string>('');

  contentPadding = signal<string>('');

  removeContentPadding = signal<boolean>(false);

  tabletBreakpoint = signal<string>('');

  mobileBreakpoint = signal<string>('');

  readonly defaultTabletBreakpoint = DEFAULT_TABLET_BREAKPOINT;

  readonly defaultMobileBreakpoint = DEFAULT_MOBILE_BREAKPOINT;

  defaultLanguage = signal<string>('en');

  supportedLanguages = signal<string>('en');

  headerShowTitle = signal<boolean>(false);

  headerTitle = signal<string>('');

  headerShowDescription = signal<boolean>(false);

  headerDescription = signal<string>('');

  headerShowLogo = signal<boolean>(false);

  headerLogo = signal<string>('');

  headerLogoAlign = signal<'left' | 'right'>('left');

  renderMode = signal<'page' | 'dialog' | 'canvas'>('page');

  status = signal<'default' | 'readonly'>('default');

  showToc = signal<boolean>(false);

  pageNavigationMode = signal<'default' | 'stepper'>('default');

  allowStepWithoutValidation = signal<boolean>(false);

  pageNavigationPosition = signal<'top' | 'bottom' | 'both' | 'none'>('top');

  stepperPosition = signal<'top' | 'bottom' | 'both' | 'none'>('top');

  actionButtonsPosition = signal<'top' | 'bottom' | 'both' | 'none'>('top');

  showValidateButton = signal<boolean>(true);

  showSubmitButton = signal<boolean>(true);

  showValidationIssuesModal = signal<boolean>(false);

  dialogWidth = signal<string>('720px');

  dialogWidthUnit = signal<NgxViewBuilderSizeUnit>('px');

  dialogTitle = signal<string>('');

  dialogDescription = signal<string>('');

  dialogFontSize = signal<string>('14px');

  dialogFooterActionsAlign = signal<'left' | 'center' | 'right'>('right');

  dialogMaxWidth = signal<string>('96%');

  dialogMaxHeight = signal<string>('90vh');

  dialogPadding = signal<string>('16px');

  dialogShowCloseButton = signal<boolean>(true);

  dialogDraggable = signal<boolean>(false);

  dialogCloseEventsProperty = signal<PropertyModel>(
    new PropertyModel({
      label: 'Dialog close events',
      type: 'eventActions',
      category: 'general',
      value: [],
    }),
  );

  dialogFooterActionsProperty = signal<PropertyModel>(
    new PropertyModel({
      label: 'Dialog footer actions',
      type: 'eventActions',
      category: 'general',
      value: [],
    }),
  );

  async copyMcpValue(kind: 'url' | 'key'): Promise<void> {
    const value = kind === 'url' ? this.mcpClientUrl() : this.mcpSessionKey();

    if (!value) {
      return;
    }

    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Clipboard access can be refused (an iframe without the permission). The value is
      // still selectable in its field, so there is nothing to recover.
      return;
    }

    this.mcpCopied.set(kind);

    if (this.mcpCopiedTimer) {
      clearTimeout(this.mcpCopiedTimer);
    }

    this.mcpCopiedTimer = setTimeout(() => this.mcpCopied.set(null), 1500);
  }

  /** Revokes every paired AI client and shows a fresh key. */
  connectMcp(): void {
    this.mcpBridge.connectFromSettings();
  }

  /** The person means it: the AI clients lose access, not only this tab's socket. */
  disconnectMcp(): void {
    this.mcpBridge.disconnect({ revoke: true });
  }

  regenerateMcpKey(): void {
    this.mcpBridge.regenerateKey();
  }

  ngOnInit(): void {
    this.reload();
  }

  setWidth(value: string): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    const resolved = resolveCssSizeSetting(value, this.widthUnit(), '1182px');
    structure.settings.width = resolved.css;
    structure.settings.widthUnit = resolved.unit;
    this.width.set(resolved.value);
    this.widthUnit.set(resolved.unit);
    this.notifyChange();
  }

  setWidthUnit(value: string): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    const nextUnit = normalizeCssSizeUnit(value, this.widthUnit());
    const resolved = resolveCssSizeSetting(this.width(), nextUnit, '1182px');
    structure.settings.width = resolved.css;
    structure.settings.widthUnit = resolved.unit;
    this.width.set(resolved.value);
    this.widthUnit.set(resolved.unit);
    this.notifyChange();
  }

  setLanguage(value: string): void {
    const nextLanguage = String(value ?? '').trim();
    if (!nextLanguage) {
      return;
    }
    this.ngxViewBuilderApiService.setLanguage(nextLanguage);
    this.language.set(nextLanguage);
    const structure = this.structureService.getStructure();
    const localization = this.localizationService.ensureLocalization(structure);
    if (!localization.languages.includes(nextLanguage)) {
      localization.languages.push(nextLanguage);
    }
    this.syncLanguages(localization);
    this.notifyChange();
  }

  setLocale(value: string): void {
    const nextLocale = String(value ?? '').trim();
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    if (nextLocale) {
      structure.settings.locale = nextLocale;
    } else {
      delete structure.settings.locale;
    }
    this.locale.set(nextLocale);
    this.notifyChange();
  }

  setElementSpacing(value: string): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    structure.settings.elementSpacing = String(value ?? '').trim();
    this.elementSpacing.set(String(structure.settings.elementSpacing ?? ''));
    this.notifyChange();
  }

  setContentPadding(value: string): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    const normalized = String(value ?? '').trim();
    if (normalized) {
      structure.settings.contentPadding = normalized;
    } else {
      delete structure.settings.contentPadding;
    }
    this.contentPadding.set(normalized);
    this.notifyChange();
  }

  setTabletBreakpoint(value: string): void {
    this.setBreakpointSetting('tabletBreakpoint', value, this.tabletBreakpoint);
  }

  setMobileBreakpoint(value: string): void {
    this.setBreakpointSetting('mobileBreakpoint', value, this.mobileBreakpoint);
  }

  private setBreakpointSetting(
    key: 'tabletBreakpoint' | 'mobileBreakpoint',
    value: string,
    target: WritableSignal<string>,
  ): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    const normalized = String(value ?? '').trim();
    if (normalized) {
      structure.settings[key] = normalized;
    } else {
      delete structure.settings[key];
    }
    target.set(normalized);
    applyViewportBreakpoints(structure.settings as Record<string, unknown>);
    this.notifyChange();
  }

  setRemoveContentPadding(value: boolean): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    const normalized = Boolean(value);
    if (normalized) {
      structure.settings.removeContentPadding = true;
    } else {
      delete structure.settings.removeContentPadding;
    }
    this.removeContentPadding.set(normalized);
    this.notifyChange();
  }

  setDefaultLanguage(value: string): void {
    const nextLanguage = String(value ?? '').trim();
    if (!nextLanguage) {
      return;
    }
    const structure = this.structureService.getStructure();
    const localization = this.localizationService.ensureLocalization(structure);
    localization.defaultLanguage = nextLanguage;
    if (!localization.languages.includes(nextLanguage)) {
      localization.languages.unshift(nextLanguage);
    }
    this.defaultLanguage.set(nextLanguage);
    if (structure?.settings) {
      structure.settings.language = nextLanguage;
      this.language.set(nextLanguage);
      this.ngxViewBuilderApiService.setLanguage(nextLanguage);
    }
    this.syncLanguages(localization);
    this.notifyChange();
  }

  setSupportedLanguages(value: string): void {
    const structure = this.structureService.getStructure();
    const localization = this.localizationService.ensureLocalization(structure);
    const parsed = String(value ?? '')
      .split(',')
      .map((language) => language.trim())
      .filter((language) => language.length > 0);
    const unique = Array.from(new Set(parsed));
    if (unique.length === 0) {
      unique.push(localization.defaultLanguage || this.language() || 'en');
    }
    if (!unique.includes(localization.defaultLanguage)) {
      unique.unshift(localization.defaultLanguage);
    }
    localization.languages = unique;
    this.supportedLanguages.set(unique.join(', '));
    this.languageChoices.set([...unique]);
    if (!unique.includes(this.language())) {
      const nextLanguage = localization.defaultLanguage || unique[0] || 'en';
      const structureSettings = structure?.settings;
      if (structureSettings) {
        structureSettings.language = nextLanguage;
      }
      this.language.set(nextLanguage);
      this.ngxViewBuilderApiService.setLanguage(nextLanguage);
    }
    this.notifyChange();
  }

  setHeaderShowTitle(value: boolean): void {
    this.headerShowTitle.set(Boolean(value));
    this.syncHeaderToStructure();
    this.notifyChange();
  }

  setHeaderTitle(value: string): void {
    const nextValue = String(value ?? '');
    this.headerTitle.set(nextValue);
    if (nextValue.trim().length > 0) {
      this.headerShowTitle.set(true);
    }
    this.syncHeaderToStructure();
    this.notifyChange();
  }

  setHeaderShowDescription(value: boolean): void {
    this.headerShowDescription.set(Boolean(value));
    this.syncHeaderToStructure();
    this.notifyChange();
  }

  setHeaderDescription(value: string): void {
    const nextValue = String(value ?? '');
    this.headerDescription.set(nextValue);
    if (nextValue.trim().length > 0) {
      this.headerShowDescription.set(true);
    }
    this.syncHeaderToStructure();
    this.notifyChange();
  }

  setHeaderShowLogo(value: boolean): void {
    this.headerShowLogo.set(Boolean(value));
    this.syncHeaderToStructure();
    this.notifyChange();
  }

  setHeaderLogo(value: string): void {
    const nextValue = String(value ?? '').trim();
    this.headerLogo.set(nextValue);
    if (nextValue.length > 0) {
      this.headerShowLogo.set(true);
    }
    this.syncHeaderToStructure();
    this.notifyChange();
  }

  onHeaderLogoFileChange(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    const file = target?.files?.item(0);
    if (!file) {
      if (target) {
        target.value = '';
      }
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      this.setHeaderLogo(result);
    };
    reader.readAsDataURL(file);
    if (target) {
      target.value = '';
    }
  }

  clearHeaderLogo(): void {
    this.setHeaderLogo('');
  }

  setHeaderLogoAlign(value: string): void {
    const normalized = this.normalizeHeaderLogoAlign(value);
    this.headerLogoAlign.set(normalized);
    this.syncHeaderToStructure();
    this.notifyChange();
  }

  setRenderMode(value: string): void {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    const mode: 'page' | 'dialog' | 'canvas' =
      normalized === 'dialog' || normalized === 'canvas' ? normalized : 'page';
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    structure.settings.renderMode = mode;
    this.renderMode.set(mode);
    this.notifyChange();
  }

  setStatus(value: string): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    const normalized =
      String(value ?? '')
        .trim()
        .toLowerCase() === 'readonly'
        ? 'readonly'
        : 'default';
    structure.settings.status = normalized;
    this.status.set(normalized);
    this.notifyChange();
  }

  setShowToc(value: boolean): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    structure.settings.showToc = Boolean(value);
    this.showToc.set(Boolean(value));
    this.notifyChange();
  }

  setPageNavigationMode(value: string): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    const normalized =
      String(value ?? '')
        .trim()
        .toLowerCase() === 'stepper'
        ? 'stepper'
        : 'default';
    structure.settings.pageNavigationMode = normalized;
    this.pageNavigationMode.set(normalized);
    this.notifyChange();
  }

  setAllowStepWithoutValidation(value: boolean): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    structure.settings.allowStepWithoutValidation = Boolean(value);
    this.allowStepWithoutValidation.set(Boolean(value));
    this.notifyChange();
  }

  setPageNavigationPosition(value: string): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    const normalized = this.normalizeControlPosition(value);
    structure.settings.pageNavigationPosition = normalized;
    this.pageNavigationPosition.set(normalized);
    this.notifyChange();
  }

  setStepperPosition(value: string): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    const normalized = this.normalizeControlPosition(value);
    structure.settings.stepperPosition = normalized;
    this.stepperPosition.set(normalized);
    this.notifyChange();
  }

  setActionButtonsPosition(value: string): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    const normalized = this.normalizeControlPosition(value);
    structure.settings.actionButtonsPosition = normalized;
    this.actionButtonsPosition.set(normalized);
    this.notifyChange();
  }

  setShowValidateButton(value: boolean): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    structure.settings.showValidateButton = Boolean(value);
    this.showValidateButton.set(Boolean(value));
    this.notifyChange();
  }

  setShowSubmitButton(value: boolean): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    structure.settings.showSubmitButton = Boolean(value);
    this.showSubmitButton.set(Boolean(value));
    this.notifyChange();
  }

  setShowValidationIssuesModal(value: boolean): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    structure.settings.showValidationIssuesModal = Boolean(value);
    this.showValidationIssuesModal.set(Boolean(value));
    this.notifyChange();
  }

  setDialogWidth(value: string): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    const resolved = resolveCssSizeSetting(value, this.dialogWidthUnit(), '720px');
    structure.settings.dialogWidth = resolved.css;
    structure.settings.dialogWidthUnit = resolved.unit;
    this.dialogWidth.set(resolved.value);
    this.dialogWidthUnit.set(resolved.unit);
    this.notifyChange();
  }

  setDialogWidthUnit(value: string): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    const nextUnit = normalizeCssSizeUnit(value, this.dialogWidthUnit());
    const resolved = resolveCssSizeSetting(this.dialogWidth(), nextUnit, '720px');
    structure.settings.dialogWidth = resolved.css;
    structure.settings.dialogWidthUnit = resolved.unit;
    this.dialogWidth.set(resolved.value);
    this.dialogWidthUnit.set(resolved.unit);
    this.notifyChange();
  }

  setDialogTitle(value: string): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    structure.settings.dialogTitle = String(value ?? '').trim();
    this.dialogTitle.set(String(structure.settings.dialogTitle ?? ''));
    this.notifyChange();
  }

  setDialogDescription(value: string): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    structure.settings.dialogDescription = String(value ?? '').trim();
    this.dialogDescription.set(String(structure.settings.dialogDescription ?? ''));
    this.notifyChange();
  }

  setDialogFontSize(value: string): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    structure.settings.dialogFontSize = String(value ?? '').trim();
    this.dialogFontSize.set(String(structure.settings.dialogFontSize ?? ''));
    this.notifyChange();
  }

  setDialogMaxWidth(value: string): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    structure.settings.dialogMaxWidth = String(value ?? '').trim();
    this.dialogMaxWidth.set(String(structure.settings.dialogMaxWidth ?? ''));
    this.notifyChange();
  }

  setDialogMaxHeight(value: string): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    structure.settings.dialogMaxHeight = String(value ?? '').trim();
    this.dialogMaxHeight.set(String(structure.settings.dialogMaxHeight ?? ''));
    this.notifyChange();
  }

  setDialogPadding(value: string): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    structure.settings.dialogPadding = String(value ?? '').trim();
    this.dialogPadding.set(String(structure.settings.dialogPadding ?? ''));
    this.notifyChange();
  }

  setDialogShowCloseButton(value: boolean): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    structure.settings.dialogShowCloseButton = Boolean(value);
    this.dialogShowCloseButton.set(Boolean(value));
    this.notifyChange();
  }

  setDialogDraggable(value: boolean): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    structure.settings.dialogDraggable = Boolean(value);
    this.dialogDraggable.set(Boolean(value));
    this.notifyChange();
  }

  onDialogCloseEventsChanged(property: PropertyModel): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    const events = Array.isArray(property?.value) ? [...property.value] : [];
    structure.settings.dialogCloseEvents = events;
    this.dialogCloseEventsProperty.set(
      new PropertyModel({
        ...(property ?? {}),
        value: events,
      }),
    );
    this.notifyChange();
  }

  onDialogFooterActionsChanged(property: PropertyModel): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    const actions = Array.isArray(property?.value) ? [...property.value] : [];
    structure.settings.dialogFooterActions = actions;
    this.dialogFooterActionsProperty.set(
      new PropertyModel({
        ...(property ?? {}),
        value: actions,
      }),
    );
    this.notifyChange();
  }

  setDialogFooterActionsAlign(value: string): void {
    const structure = this.structureService.getStructure();
    if (!structure?.settings) {
      return;
    }
    const normalized = this.normalizeDialogFooterActionsAlign(value);
    structure.settings.dialogFooterActionsAlign = normalized;
    this.dialogFooterActionsAlign.set(normalized);
    this.notifyChange();
  }

  private reload(): void {
    const structure = this.structureService.getStructure();
    if (!structure) {
      return;
    }
    if (!structure.settings) {
      structure.settings = {
        width: '1182',
        language: 'en',
      };
    }
    const normalizedSettings = resolveStructureSettings(structure.settings);
    structure.settings = pruneStructureSettings(structure.settings);
    const localization = this.localizationService.ensureLocalization(structure);
    const width = resolveCssSizeSetting(
      normalizedSettings.width,
      normalizedSettings.widthUnit,
      '1182px',
    );
    this.width.set(width.value);
    this.widthUnit.set(width.unit);
    this.language.set(normalizedSettings.language || String(localization.defaultLanguage ?? 'en'));
    this.locale.set(normalizedSettings.locale);
    this.elementSpacing.set(normalizedSettings.elementSpacing);
    this.contentPadding.set(normalizedSettings.contentPadding);
    this.removeContentPadding.set(normalizedSettings.removeContentPadding);
    this.tabletBreakpoint.set(normalizedSettings.tabletBreakpoint);
    this.mobileBreakpoint.set(normalizedSettings.mobileBreakpoint);
    applyViewportBreakpoints(structure.settings as Record<string, unknown>);
    this.defaultLanguage.set(String(localization.defaultLanguage ?? 'en'));
    this.renderMode.set(normalizedSettings.renderMode);
    this.status.set(normalizedSettings.status);
    this.showToc.set(normalizedSettings.showToc);
    this.pageNavigationMode.set(normalizedSettings.pageNavigationMode);
    this.allowStepWithoutValidation.set(normalizedSettings.allowStepWithoutValidation);
    this.pageNavigationPosition.set(normalizedSettings.pageNavigationPosition);
    this.stepperPosition.set(normalizedSettings.stepperPosition);
    this.actionButtonsPosition.set(normalizedSettings.actionButtonsPosition);
    this.showValidateButton.set(normalizedSettings.showValidateButton);
    this.showSubmitButton.set(normalizedSettings.showSubmitButton);
    this.showValidationIssuesModal.set(normalizedSettings.showValidationIssuesModal);
    const dialogWidth = resolveCssSizeSetting(
      normalizedSettings.dialogWidth,
      normalizedSettings.dialogWidthUnit,
      '720px',
    );
    this.dialogWidth.set(dialogWidth.value);
    this.dialogWidthUnit.set(dialogWidth.unit);
    this.dialogTitle.set(normalizedSettings.dialogTitle);
    this.dialogDescription.set(normalizedSettings.dialogDescription);
    this.dialogFontSize.set(normalizedSettings.dialogFontSize);
    this.dialogFooterActionsAlign.set(normalizedSettings.dialogFooterActionsAlign);
    this.dialogMaxWidth.set(normalizedSettings.dialogMaxWidth);
    this.dialogMaxHeight.set(normalizedSettings.dialogMaxHeight);
    this.dialogPadding.set(normalizedSettings.dialogPadding);
    this.dialogShowCloseButton.set(normalizedSettings.dialogShowCloseButton);
    this.dialogDraggable.set(normalizedSettings.dialogDraggable);
    this.dialogCloseEventsProperty.set(
      new PropertyModel({
        label: 'Dialog close events',
        type: 'eventActions',
        category: 'general',
        value: [...normalizedSettings.dialogCloseEvents],
      }),
    );
    this.dialogFooterActionsProperty.set(
      new PropertyModel({
        label: 'Dialog footer actions',
        type: 'eventActions',
        category: 'general',
        value: [...normalizedSettings.dialogFooterActions],
      }),
    );
    const normalizedHeader = this.normalizeHeader(structure.header);
    this.headerShowTitle.set(Boolean(normalizedHeader?.showTitle));
    this.headerTitle.set(String(normalizedHeader?.label ?? ''));
    this.headerShowDescription.set(Boolean(normalizedHeader?.showDescription));
    this.headerDescription.set(String(normalizedHeader?.description ?? ''));
    this.headerShowLogo.set(Boolean(normalizedHeader?.showLogo));
    this.headerLogo.set(String(normalizedHeader?.logo ?? ''));
    this.headerLogoAlign.set(this.normalizeHeaderLogoAlign(normalizedHeader?.logoAlign));
    this.syncLanguages(localization);
  }

  private syncLanguages(localization: ILocalization): void {
    const normalized = Array.from(
      new Set(
        (localization.languages ?? [])
          .map((language) => String(language ?? '').trim())
          .filter((language) => language.length > 0),
      ),
    );
    if (!normalized.includes(localization.defaultLanguage)) {
      normalized.unshift(localization.defaultLanguage);
    }
    const currentLanguage = String(this.language() ?? '').trim();
    if (currentLanguage && !normalized.includes(currentLanguage)) {
      normalized.push(currentLanguage);
    }
    localization.languages = normalized;
    this.supportedLanguages.set(normalized.join(', '));
    this.languageChoices.set([...normalized]);
  }

  private notifyChange(): void {
    const structure = this.structureService.getStructure();
    if (structure?.settings) {
      structure.settings = pruneStructureSettings(structure.settings);
    }
    this.eventService.afterPropertyChanged.fire({ payload: null });
    this.ngxViewBuilderApiService.notifyStructureChanged();
  }

  private syncHeaderToStructure(): void {
    const structure = this.structureService.getStructure();
    if (!structure) {
      return;
    }
    const nextHeader = this.composeHeaderFromSignals();
    if (!nextHeader) {
      delete structure.header;
      return;
    }
    structure.header = nextHeader;
  }

  private composeHeaderFromSignals(): HeaderModel | null {
    const titleEnabled = this.headerShowTitle();
    const descriptionEnabled = this.headerShowDescription();
    const logoEnabled = this.headerShowLogo();
    const label = String(this.headerTitle() ?? '');
    const description = String(this.headerDescription() ?? '');
    const logo = String(this.headerLogo() ?? '').trim();
    const headerData: Record<string, unknown> = {};

    if (titleEnabled && label.trim().length > 0) {
      headerData['label'] = label;
      headerData['showTitle'] = true;
    }
    if (descriptionEnabled && description.trim().length > 0) {
      headerData['description'] = description;
      headerData['showDescription'] = true;
    }
    if (logoEnabled && logo.length > 0) {
      headerData['logo'] = logo;
      headerData['showLogo'] = true;
      headerData['logoAlign'] = this.normalizeHeaderLogoAlign(this.headerLogoAlign());
    }

    if (Object.keys(headerData).length === 0) {
      return null;
    }

    return new HeaderModel(headerData);
  }

  private normalizeHeader(header: HeaderModel | null | undefined): HeaderModel | null {
    if (!header) {
      return null;
    }
    header.label = String(header.label ?? '');
    header.description = String(header.description ?? '');
    header.logo = String(header.logo ?? '').trim();
    header.showTitle =
      typeof header.showTitle === 'boolean' ? header.showTitle : header.label.trim().length > 0;
    header.showDescription =
      typeof header.showDescription === 'boolean'
        ? header.showDescription
        : header.description.trim().length > 0;
    header.showLogo =
      typeof header.showLogo === 'boolean' ? header.showLogo : header.logo.length > 0;
    header.logoAlign = this.normalizeHeaderLogoAlign(header.logoAlign);
    return header;
  }

  private normalizeHeaderLogoAlign(value: unknown): 'left' | 'right' {
    return String(value ?? '')
      .trim()
      .toLowerCase() === 'right'
      ? 'right'
      : 'left';
  }

  private normalizeControlPosition(value: unknown): 'top' | 'bottom' | 'both' | 'none' {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    if (normalized === 'none') {
      return 'none';
    }
    if (normalized === 'bottom') {
      return 'bottom';
    }
    if (normalized === 'both') {
      return 'both';
    }
    return 'top';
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
}
