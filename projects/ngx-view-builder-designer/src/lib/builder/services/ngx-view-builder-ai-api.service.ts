import { LocalizationService } from '@ngxviewbuilder/runtime';
import { pruneElementTranslations, renameElementTranslations } from '@ngxviewbuilder/runtime';
import { Injectable, inject } from '@angular/core';
import { isTemplateContainerType } from '@ngxviewbuilder/runtime';
import { EventService } from '@ngxviewbuilder/runtime';
import { moveObjectPanelChildrenIntoTemplates } from '@ngxviewbuilder/runtime';
import type {
  IBaseElement,
  IColumn,
  IDataSource,
  IPage,
  IRow,
  IStructure,
  ITemplateDefinition,
  NgxViewBuilderThemeMode,
} from '@ngxviewbuilder/runtime';
import type { INgxViewBuilderCustomThemeDefinition } from '@ngxviewbuilder/runtime';
import type { PropertyModel } from '@ngxviewbuilder/runtime';
import { HeaderTabEnum } from '@ngxviewbuilder/runtime';
import { ElementFocusService } from '@ngxviewbuilder/runtime';
import { NgxViewBuilderApiService } from '@ngxviewbuilder/runtime';
import { TemplateEngineService } from '@ngxviewbuilder/runtime';
import { FeaturePackRegistryService } from '@ngxviewbuilder/runtime';
import { NgxViewBuilderAiPluginRegistryService } from '../registries/ai-plugin-registry.service';
import { BuilderTabRegistryService } from '@ngxviewbuilder/runtime';
import { AiBuildRevealService } from '@ngxviewbuilder/runtime';
import { IconSvgService } from '@ngxviewbuilder/runtime';
import { NO_LABEL_ELEMENT_TYPES } from '@ngxviewbuilder/runtime';
import { ExpressionService } from '@ngxviewbuilder/runtime';
import { NgxViewBuilderAiAssistService } from './ngx-view-builder-ai-assist.service';
import type {
  INgxViewBuilderAiAssistAnswer,
  INgxViewBuilderAiAssistRequest,
  INgxViewBuilderAiAssistVerdict,
} from './ngx-view-builder-ai-assist.service';
import { lintViewStructure, type INgxViewBuilderLintReport } from '@ngxviewbuilder/runtime';
import { buildViewJsonSchema } from '@ngxviewbuilder/runtime';
import {
  buildViewToolSchema,
  type INgxViewBuilderToolSchema,
  type INgxViewBuilderToolSchemaOptions,
} from '@ngxviewbuilder/runtime';
import {
  INgxViewBuilderAiCommand,
  INgxViewBuilderAiCommandDoc,
  INgxViewBuilderAiElementTypeDescriptor,
  INgxViewBuilderAiError,
  INgxViewBuilderAiExecuteOptions,
  INgxViewBuilderAiFeaturePack,
  INgxViewBuilderAiHelp,
  INgxViewBuilderAiPluginSummary,
  INgxViewBuilderAiPropertyDescriptor,
  INgxViewBuilderAiResult,
  INgxViewBuilderAiSurface,
  INgxViewBuilderAiTarget,
  INgxViewBuilderAiTemplateCatalog,
  INgxViewBuilderAiTemplateDescriptor,
  INgxViewBuilderAiTemplateHost,
  INgxViewBuilderAiTree,
  INgxViewBuilderAiSelection,
  INgxViewBuilderAiAuditEntry,
  INgxViewBuilderAiTreeNode,
  INgxViewBuilderAiValidationIssue,
  INgxViewBuilderAiPreviewAdapter,
  INgxViewBuilderAiPreviewOptions,
  INgxViewBuilderAiPreviewRun,
  INgxViewBuilderAiPreviewStep,
  INgxViewBuilderAiScreenshot,
  INgxViewBuilderAiScreenshotOptions,
  NGX_VIEW_BUILDER_AI_API_VERSION,
  NGX_VIEW_BUILDER_AI_ACTION_TYPES,
  NGX_VIEW_BUILDER_AI_AUTOMATION_ACTION_TYPES,
  NGX_VIEW_BUILDER_AI_ROW_CONTAINERS,
  NGX_VIEW_BUILDER_AI_TAB_CONTAINERS,
  NGX_VIEW_BUILDER_AI_TEMPLATES_CAPABILITY,
  NGX_VIEW_BUILDER_AI_VALIDATOR_TYPES,
  NgxViewBuilderAiErrorCode,
} from './ngx-view-builder-ai-api.types';

/**
 * Keys every element accepts that the runtime reads but the designer has no sidebar
 * control for, so no property catalog lists them. The documentation tells agents to set
 * them; warning about them taught agents to ignore the warnings that matter.
 */
const RUNTIME_ONLY_ELEMENT_KEYS = ['logicExecutionMode', 'validationExecutionMode', 'dependsOn', 'status'];

/** The element keys whose value is an expression with `{field}` placeholders. */
const EXPRESSION_KEYS = ['visibleIf', 'disableIf', 'requireIf', 'readonlyIf', 'resetIf', 'expression'];

/**
 * `{label: 'A'}` in an expression: braces name a field, so this reads a field called
 * "label: 'A'", finds nothing and the whole result quietly becomes null.
 */
const OBJECT_LITERAL_IN_EXPRESSION = /\{\s*['"]?[A-Za-z_$][\w$]*['"]?\s*:/;

/** Where an element is defined, and the layout scope its column lives in. */
interface IAiElementRef {
  /** Root `elements`, or the template of the dynamic or object panel that owns it. */
  map: Record<string, IBaseElement>;

  /** Its key in that map. */
  name: string;

  element: IBaseElement;

  /** The dynamic or object panel it belongs to, null at the top level. */
  owner: IBaseElement | null;

  /** The rows its column is placed in: every page for the top level, the owner's rows otherwise. */
  scope: IRow[][];

  /** `city` at the top level, `billing.city` inside a panel. */
  path: string;
}

interface IColumnLocation {
  rows: IRow[];

  rowIndex: number;

  columnIndex: number;

  column: IColumn;

  pageName: string;
}


/**
 * The AI facing layer. One write door (`execute`) plus a few read methods, all speaking
 * plain JSON so the whole surface survives a trip through `window`, a websocket or a
 * postMessage bridge without anything Angular shaped leaking out.
 *
 * Mutations never touch the live model graph. A command batch is folded into a deep clone
 * of the structure JSON and only handed to `setStructure` once every command in the batch
 * succeeded, which is what makes a batch atomic and what keeps the rehydration logic in
 * one place instead of duplicated here.
 */
@Injectable({
  providedIn: 'root',
})
export class NgxViewBuilderAiApiService {
  private readonly ngxViewBuilderApiService = inject(NgxViewBuilderApiService);

  private readonly localizationService = inject(LocalizationService);

  private readonly elementFocusService = inject(ElementFocusService);

  private readonly eventService = inject(EventService);

  private readonly aiPluginRegistry = inject(NgxViewBuilderAiPluginRegistryService);

  private readonly builderTabRegistry = inject(BuilderTabRegistryService);

  private selection: INgxViewBuilderAiSelection | null = null;

  /** Remembers what the person selects in the designer, for getSelection(). */
  private readonly trackSelection = this.eventService.onElementFocus.add((event: { payload?: unknown }) => {
    const element = event?.payload as Record<string, unknown> | null | undefined;
    const name = String(element?.['name'] ?? '').trim();

    if (!element || !name || String(element['propertyType'] ?? '') === 'tableColumn') {
      this.selection = null;

      return;
    }

    // `billing.template.city` is addressed as `billing.city`.
    const schemaPath = String(element['schemaPath'] ?? '').trim();
    const path = schemaPath ? schemaPath.replace(/\.template\./g, '.') : name;
    const label = String(element['label'] ?? '').trim();

    this.selection = {
      name,
      path,
      type: String(element['type'] ?? ''),
      ...(label && label !== name ? { label } : {}),
    };
  });

  private readonly templateEngineService = inject(TemplateEngineService);

  private readonly featurePackRegistry = inject(FeaturePackRegistryService);

  private readonly aiBuildRevealService = inject(AiBuildRevealService);

  private readonly iconSvgService = inject(IconSvgService);

  private readonly expressionService = inject(ExpressionService);

  private readonly assistService = inject(NgxViewBuilderAiAssistService);

  /** The last committed batch that named a group, and the undo stack top it left behind. */
  private lastGroupedBatch: { group: string; marker: string | null } | null = null;

  /**
   * Derived from the command catalog rather than kept as a second hand written list, so a
   * new action can never be documented as one and then dispatched as a mutation.
   */
  /** True only between the builder mounting and the builder being destroyed. */
  private armed = false;

  private actionOps: Set<string> | null = null;

  private readonly auditLog: INgxViewBuilderAiAuditEntry[] = [];

  /**
   * Templates written by the batch that is currently being folded, keyed by name so a
   * template touched twice is announced once. Flushed after the commit, thrown away when
   * the batch fails or is a dry run.
   */
  private readonly pendingTemplateNotifications = new Map<string, ITemplateDefinition>();

  private static readonly AUDIT_LIMIT = 200;

  /**
   * The gate, and it has to hold two things at once.
   *
   * `armed` is flipped off the moment the builder component is destroyed. Deleting the
   * global is not enough on its own: anything that captured a reference to it earlier
   * still holds a working object, and the adapter stays attached after the builder
   * unmounts, so an adapter check alone would keep answering yes on a runtime page.
   */
  isAvailable(): boolean {
    return this.armed && this.ngxViewBuilderApiService.isBuilderAttached();
  }

  getStructure(): IStructure | null {
    if (!this.isAvailable()) {
      return null;
    }

    return this.ngxViewBuilderApiService.getStructure();
  }

  getData(): Record<string, unknown> {
    if (!this.isAvailable()) {
      return {};
    }

    return this.ngxViewBuilderApiService.getData();
  }

  /** A top-level name, or a dotted path for a child of a dynamic or object panel (`billing.city`). */
  getElement(name: string): IBaseElement | null {
    const structure = this.getStructure();

    return structure ? (this.resolveRef(structure, name)?.element ?? null) : null;
  }

  getElementProperty(name: string, propertyKey: string): unknown {
    const element = this.getElement(name);

    return element ? (element as Record<string, unknown>)[String(propertyKey ?? '').trim()] : undefined;
  }

  getTree(): INgxViewBuilderAiTree | null {
    const structure = this.getStructure();

    if (!structure) {
      return null;
    }

    return this.buildTree(structure);
  }

  describeElementTypes(type?: string): INgxViewBuilderAiElementTypeDescriptor[] {
    const adapter = this.ngxViewBuilderApiService.getBuilderAdapter();

    if (!adapter) {
      return [];
    }

    const wanted = String(type ?? '').trim();

    const registered = adapter.getRegisteredElements() ?? [];

    return registered
      .filter((entry) => !wanted || String(entry?.type ?? '') === wanted)
      .map((entry) => {
        const elementType = String(entry?.type ?? '');

        return {
          type: elementType,

          label: String(entry?.label ?? elementType),

          group: String(entry?.groupCode ?? '') || undefined,

          container: this.resolveContainerKind(elementType),

          properties: this.describeProperties(adapter.getElementProperties(elementType)),
        };
      });
  }

  /**
   * The template library, plus which element types can host a template and under which
   * property. An agent asked for "a person card" starts here: if the name is already in
   * the library it reuses it instead of inventing a second one.
   */
  describeTemplates(name?: string): INgxViewBuilderAiTemplateCatalog {
    const capability = NGX_VIEW_BUILDER_AI_TEMPLATES_CAPABILITY;

    const available = this.featurePackRegistry.hasCapability(capability);

    const catalog: INgxViewBuilderAiTemplateCatalog = {
      available,

      capability,

      hosts: this.describeTemplateHosts(),

      templates: [],
    };

    if (!available) {
      catalog.reason =
        'The templates feature pack is not registered, so template reference properties are hidden. ' +
        'Build with registered element types instead, or ask the host to add provideNgxViewBuilderTemplates().';
    }

    const structure = this.getStructure();

    if (!structure) {
      return catalog;
    }

    const wanted = String(name ?? '').trim();

    catalog.templates = this.templateEngineService
      .getTemplates(structure)
      .filter((template) => !wanted || String(template?.name ?? '').trim() === wanted)
      .map((template) => this.describeTemplate(template));

    return catalog;
  }

  /**
   * Everything an agent needs before its first command, as one block of text. Hosts paste
   * this into a system prompt: without it an agent told to "build a form through the AI
   * API" tends to answer with the JSON it would have sent rather than sending it.
   */
  getSystemInstructions(): string {
    const help = this.help();

    const templates = this.describeTemplates();

    const lines: string[] = [
      'You are driving a live ngx-view-builder instance through its AI API.',
      `You reach it over MCP, one tool per method, against a paired builder session (contract version ${help.version}).`,
      '',
      'This is not a code generator. Commands you send change the view on screen immediately,',
      'so build by calling execute(), never by printing JSON and asking someone to paste it.',
      '',
      'Working order:',
      '1. available() tells you whether the builder is on screen. Everything else is closed when it is false.',
      '2. getTree() for the current layout, describeElementTypes() for the types and their properties.',
      '3. execute(commands, { dryRun: true }) to check a batch, then execute(commands) to apply it.',
      '   An array of commands is atomic: if one fails, none of them apply.',
      '4. Saving is the user\'s call. Build the view, then stop.',
      '',
      'Rules:',
      ...help.guidelines.map((guideline) => `- ${guideline}`),
      '',
      `Capabilities in this builder: ${help.capabilities.length > 0 ? help.capabilities.join(', ') : 'none'}.`,
      `Icons registered by this application: ${help.icons.registered.length > 0 ? help.icons.registered.join(', ') : 'none'}.`,
      `Built-in icons: ${help.icons.builtIn.join(', ')}.`,
    ];

    if (templates.available) {
      const names = templates.templates.map((template) => template.name);

      lines.push(
        'The templates feature pack is active, so the template library is the right place for repeated card markup.',
        `Templates on hand: ${names.length > 0 ? names.join(', ') : 'none yet'}.`,
        'Reuse one by name when it matches. Create a missing one with upsertTemplate, then bind it with useTemplate.',
      );
    } else {
      lines.push(
        'The templates feature pack is not active. Do not write template references: build from element types.',
      );
    }

    if (help.plugins.length > 0) {
      lines.push(
        '',
        'Plugins with data of their own (read with readPlugin, change with executePlugin, never through execute):',
        ...help.plugins.map(
          (plugin) =>
            `- ${plugin.id} (${plugin.title}): ${plugin.description}${plugin.available ? '' : ` Not available: ${plugin.unavailableReason ?? 'unknown reason'}.`}`,
        ),
      );
    }

    lines.push('', `Commands: ${help.commands.map((command) => command.op).join(', ')}.`);

    return lines.join('\n');
  }

  help(): INgxViewBuilderAiHelp {
    const available = this.isAvailable();

    return {
      version: NGX_VIEW_BUILDER_AI_API_VERSION,

      available,

      reason: available
        ? undefined
        : 'The builder is not on screen. This API only runs while <ngx-view-builder-designer> is mounted.',

      methods: [
        'available()',
        'help()',
        'getSystemInstructions()',
        'describeElementTypes(type?)',
        'describeTemplates(name?)',
        'getTree()',
        'getStructure()',
        'getElement(name)',
        'getElementProperty(name, propertyKey)',
        'getData()',
        'getAuditLog()',
        'execute(commands, options?)',
        'listPlugins()',
        'readPlugin(id, query?)',
        'executePlugin(id, command, args?)',
      ],

      notes: [
        'execute() takes one command or an array. An array is atomic: one failing command applies none of them.',
        'Mutation commands are folded into a draft first, then committed in a single structure update. Action commands (switchTab, focusElement, setData, validate) run after the commit, in order.',
        'options.dryRun runs every check and reports what would change without committing.',
        'options.group names one build that spans several batches. Consecutive batches with the same group, with no edit by the person in between, fold into one undo step.',
        'Pass `name` on addElement to make the command idempotent, so a retry does not create a second element.',
        'parent is a container element name. Leave it out to place at page level. Tab style containers also need `tab`.',
        'Each added element gets its own row unless the target names an existing `row`, which is how two fields end up side by side. Use getTree() row indexes or addRow first.',
        'Call describeElementTypes() before writing properties. Unknown property keys are reported as warnings, not errors.',
        'Saving is deliberately not part of this API. Commit the view yourself once you are happy with it.',
      ],

      guidelines: [
        'Build from the registered element types first. Call describeElementTypes() and pick the type that already does the job, rather than assembling the same thing out of markup.',
        'A table column that shows a status, a badge, a toggle or a checkbox is a hosted element: set the column `type` to "element" and its `elementType` to the element that renders it, such as "badge". Reach for a column template only when no element covers it, or when the user asks for custom markup.',
        'customHtml and template markup are the last resort, not the first. They carry no options, no validation and no events, so anything built from them has to be rebuilt by hand later.',
        'When the templates capability is present and the user names a card ("a person card"), call describeTemplates() first. Reuse the template that already carries that name instead of creating a second one under a near identical name.',
        'Create a missing template with upsertTemplate and bind it with useTemplate. useTemplate resolves the right reference property for the element type, so do not set `cardTemplateName` and friends by hand.',
        'Templates hold presentation. Data still comes from the element and its data source, so map slots through the template field map rather than baking values into the markup.',
        'A "button" carries its caption in `text` and has no field label: set `label` to "" so no label row is drawn above it (with `text` empty the button falls back to showing the label). A solid button on a dark fill, which is the default "primary" tone and also "success", "info" and "risk" or any dark `color`, gets light text: set `textColor` to "var(--nvb-color-neutral-000)". Host stylesheets can otherwise leave the caption dark on the dark fill.',
        'Every visible word belongs to one property. Input fields carry their caption in `label`, written for people ("Company code", never a technical name). Elements that show their own text have no label row: `label` is "" on buttons (caption in `text`), badges (`text`), statsCard (`title`, `valueText`), messageCard (`title`, `descriptionText`), pageTitle (`title`, `subtitle`), image (`alt`, `caption`), chart, divider, spacer, emptyBlock, customHtml and richTextViewer. A singleCheckbox puts its statement in `checkboxLabel`.',
        'Layout like a designer: related short fields side by side in one row with `mobileWidth: "100%"` so they stack on a phone. Elements in one row need no `width`: without one they share the row evenly and stretch with it; `width: "50%"` adds nothing and makes the second one wrap, because % ignores the gap. Only an uneven split gets a width, on one element; button bars and alignment in an `emptyBlock` grid; one primary button per area, secondary ones `outline`/`neutral`; theme colors as `var(--nvb-color-...)` with text that contrasts with its fill. Names are meaningful camelCase data keys, never `el1`. Live logic sets `logicExecutionMode: "onChange"`. Dashboards set `showValidateButton` and `showSubmitButton` to false.',
        'Fields side by side line up only while their headers are the same height. When one field in a row has a `description` (or a longer label that wraps), its input sits lower and the row looks stepped. Put that row in an `emptyBlock` with `contentAlign: "flex-end"`: the inputs then line up at the bottom. The fields stay in one row inside the block, as its nested `rows`.',
        'A view with `settings.renderMode: "canvas"` has no spacing of its own: the gap between rows, between fields in a row and around the page is 0, so sections bring their own. A form on a canvas goes in an `emptyBlock` that sets the spacing again: `contentGap` (e.g. "16px") for the space between rows and between fields in a row, `panelPadding` for the space around them. Without it the fields touch each other. The same goes for cards side by side (messageCard, statsCard and other elements with their own border and rounded corners): on a canvas they stick together edge to edge, which looks broken because their corners stay rounded. Put the row of cards in an `emptyBlock` with a small `contentGap` (e.g. "12px"), unless the person asks for them joined.',
        'Icons: an `icon` (or `iconName`) is a name from the icon lists below (help().icons), the icons this application registered first, then the built-in ones, or SVG markup ("<svg viewBox=...>...</svg>") for a one-off icon. Never guess a name: an unknown one draws a question mark. A button that shows only an icon sets `iconOnly: true` and keeps its caption in `text` ("Delete row"): screen readers read it and it shows as a tooltip. It is square in any `variant`; `iconSize` (px) changes the icon (by default 16, 18 or 20 with the button `size`) and the square grows with it, `iconColor` colors the icon alone.',
        'The person is at the builder and can answer. When you are genuinely unsure about something that changes what they get (which control for a choice: radio, select, selectButton or autocomplete; which kind of table; one page or steps; what is required; what happens on submit; where options or data come from), ask before building that part: one short message with every open question, concrete options and your recommendation. Decide small, reversible details yourself (label wording, layout, tones, names) and name those choices in your summary.',
        'A "table" starts basic unless the person asked for more: columns, paging and quick search. Detailed search and export default to on, so set `showDetailedSearch` and `showExport` to false; add detailed search, export, column settings, saved filters, selection, expandable rows or inline editing only on request (suggest them instead). Row actions go in the three-dots menu, `rowActionsDisplayMode: "dropdown"`, unless separate buttons are explicitly asked for, with `showActionsHeaderLabel: false`. When the person does not say how a record opens, it opens from one "Preview" action in that menu, not from a row click; when they do say, build it their way.',
        'A "table" gets a row of its own at full width. Below a 768px container it switches to stacked mobile cards, so it must never land in mobile view on a desktop page: do not put it beside another element, inside a narrow column, a side panel or a small dialog, and do not give it a `width`. Leave `responsiveMode` on "auto" so it stacks only on a real phone; "stack" forces cards everywhere and is only for an explicit request.',
        'Build a new view the way a person would watch it come together: section by section, top to bottom. Up to about eight elements go in one execute() batch; anything larger is sent as a few batches, one per section (header and first fields, each further group of fields, then the buttons), each sent as soon as it is ready. Give every batch of that build the same `group` option (e.g. "build-contact-form"), so undo still takes the whole build back in one step. The person sees the first section appear right away instead of waiting for the whole form. A change to an existing view stays one batch.',
        'When a group of fields should answer as one object (an address, a contact), put them in an "objectPanel" (addElement with parent set to the panel). Its children are defined in the panel\'s own template, so their names only have to be unique inside that panel: a billing and a shipping panel can both have "city". Every element inside it stores its value at "<objectPanel>.<element>", so the data is { address: { city, street } }, expressions refer to {address.city}, and inside the panel {panel.city} means the sibling.',
        'A child of a "dynamicPanel" or "objectPanel" is addressed by its dotted path from the top, which getTree() shows as "path": "billing.city", "customer.address.city". Use that path as `name` in getElement, updateElement, deleteElement, moveElement, renameElement, duplicateElement and useTemplate, and as `parent` to place elements inside it. A bare name works when only one panel has it.',
      ],

      capabilities: this.resolveCapabilities(),

      // Every `icon` / `iconName` takes one of these names, or SVG markup.
      icons: this.iconSvgService.listIconNames(),

      featurePacks: this.describeFeaturePacks(),

      plugins: this.listPlugins(),

      tabs: [
        ...Object.values(HeaderTabEnum),
        ...this.builderTabRegistry.tabs().map((tab) => tab.id),
      ].filter((tab, index, all) => all.indexOf(tab) === index),

      commands: this.describeCommands(),
    };
  }

  private resolveCapabilities(): string[] {
    const capabilities = new Set<string>();

    this.featurePackRegistry.featurePacks().forEach((pack) => {
      (pack?.capabilities ?? []).forEach((capability) => {
        const normalized = String(capability ?? '').trim();

        if (normalized) {
          capabilities.add(normalized);
        }
      });
    });

    return Array.from(capabilities).sort((left, right) => left.localeCompare(right));
  }

  private describeFeaturePacks(): INgxViewBuilderAiFeaturePack[] {
    return this.featurePackRegistry.featurePacks().map((pack) => ({
      id: String(pack?.id ?? ''),
      title: String(pack?.title ?? ''),
      capabilities: [...(pack?.capabilities ?? [])].map((capability) => String(capability ?? '')),
    }));
  }

  private describeTemplate(template: ITemplateDefinition): INgxViewBuilderAiTemplateDescriptor {
    const content = String(template?.content ?? '');

    const descriptor: INgxViewBuilderAiTemplateDescriptor = {
      name: String(template?.name ?? '').trim(),

      slots: this.templateEngineService.extractTemplateFieldSlots(content),

      hasCss: String(template?.css ?? '').trim().length > 0,

      contentPreview: content.length > 240 ? `${content.slice(0, 240)}...` : content,
    };

    const title = String(template?.title ?? '').trim();

    if (title) {
      descriptor.title = title;
    }

    const description = String(template?.description ?? '').trim();

    if (description) {
      descriptor.description = description;
    }

    return descriptor;
  }

  /**
   * Read out of the property catalog rather than hard coded, so an element type a host
   * registers with its own template property is listed here too.
   */
  private describeTemplateHosts(): INgxViewBuilderAiTemplateHost[] {
    const hosts: INgxViewBuilderAiTemplateHost[] = [];

    this.describeElementTypes().forEach((descriptor) => {
      descriptor.properties
        .filter((property) => property.type === 'templateName')
        .forEach((property) => {
          hosts.push({
            type: descriptor.type,
            property: property.key,
            fieldMap: this.resolveTemplateFieldMapKey(property.key),
          });
        });
    });

    return hosts;
  }

  /**
   * `cardTemplateName` pairs with `cardTemplateFieldMap`, `templateName` with
   * `templateFieldMap`. Mirrors what the properties sidebar does, so a template bound
   * through a command and one bound by hand end up written the same way.
   */
  private resolveTemplateFieldMapKey(propertyKey: string): string {
    const normalizedKey = String(propertyKey ?? '').trim();

    if (!normalizedKey) {
      return 'templateFieldMap';
    }

    if (normalizedKey.endsWith('Name')) {
      return `${normalizedKey.slice(0, -4)}FieldMap`;
    }

    return `${normalizedKey}FieldMap`;
  }

  async execute(
    commands: INgxViewBuilderAiCommand | INgxViewBuilderAiCommand[],
    options?: INgxViewBuilderAiExecuteOptions,
  ): Promise<INgxViewBuilderAiResult> {
    const result = await this.executeInternal(commands, options);

    this.recordAudit(commands, result);

    return result;
  }

  /** Every entry `execute()` has produced this session, oldest first. */
  getAuditLog(): INgxViewBuilderAiAuditEntry[] {
    return this.auditLog.map((entry) => ({ ...entry, changed: [...entry.changed] }));
  }

  private recordAudit(
    commands: INgxViewBuilderAiCommand | INgxViewBuilderAiCommand[],
    result: INgxViewBuilderAiResult,
  ): void {
    const list = Array.isArray(commands) ? commands : [commands];

    this.auditLog.push({
      timestamp: Date.now(),
      ops: list.map((command) => String((command as { op?: unknown })?.op ?? '')),
      ok: result.ok,
      dryRun: result.dryRun,
      applied: result.applied,
      changed: [...result.changed],
      errorCount: result.errors.length,
      warningCount: result.warnings.length,
    });

    if (this.auditLog.length > NgxViewBuilderAiApiService.AUDIT_LIMIT) {
      this.auditLog.splice(0, this.auditLog.length - NgxViewBuilderAiApiService.AUDIT_LIMIT);
    }
  }

  private async executeInternal(
    commands: INgxViewBuilderAiCommand | INgxViewBuilderAiCommand[],
    options?: INgxViewBuilderAiExecuteOptions,
  ): Promise<INgxViewBuilderAiResult> {
    const dryRun = Boolean(options?.dryRun);

    // A batch that failed or never committed must not announce templates it only wrote
    // into a draft, so the queue starts empty on every call.
    this.pendingTemplateNotifications.clear();

    const result: INgxViewBuilderAiResult = {
      ok: false,
      version: NGX_VIEW_BUILDER_AI_API_VERSION,
      dryRun,
      applied: 0,
      changed: [],
      errors: [],
      warnings: [],
    };

    if (!this.isAvailable()) {
      result.errors.push({
        index: 0,
        code: 'apiClosed',
        message: 'The builder is not on screen, so the AI API is closed.',
        hint: 'Ask the user to open the builder. The API is live only while <ngx-view-builder-designer> is on screen with settings.mcp configured.',
      });

      return result;
    }

    const list = Array.isArray(commands) ? commands : [commands];

    if (list.length === 0) {
      result.ok = true;

      return result;
    }

    const source = this.ngxViewBuilderApiService.getStructure();

    if (!source) {
      result.errors.push({
        index: 0,
        code: 'noStructure',
        message: 'No structure is loaded in the builder.',
      });

      return result;
    }

    const draft = this.clone(source);

    const changed = new Set<string>();

    const actions: { index: number; command: INgxViewBuilderAiCommand }[] = [];

    let mutations = 0;

    list.forEach((command, index) => {
      if (result.errors.length > 0) {
        return;
      }

      const op = String((command as { op?: unknown })?.op ?? '').trim();

      if (!op) {
        result.errors.push({
          index,
          code: 'badCommand',
          message: 'Command is missing an `op` field.',
          hint: 'Call help() for the list of operations.',
        });

        return;
      }

      if (this.isActionOp(op)) {
        actions.push({ index, command });

        return;
      }

      const applied = this.applyMutation(draft, command, index, result, changed);

      if (applied) {
        mutations += 1;
      }
    });

    if (result.errors.length > 0) {
      return result;
    }

    if (mutations > 0) {
      // Children laid out in an object panel belong in its template. An agent that sent
      // them as top-level elements gets them moved there.
      moveObjectPanelChildrenIntoTemplates(draft);
    }

    result.changed = [...changed];

    if (!dryRun && mutations > 0) {
      const adapter = this.ngxViewBuilderApiService.getBuilderAdapter();
      const group = String(options?.group ?? '').trim();

      // A batch that continues the previous one's group, with nothing edited in between,
      // folds into that batch's undo step: a view built section by section undoes whole.
      const continuesGroup =
        !!group &&
        this.lastGroupedBatch?.group === group &&
        this.lastGroupedBatch.marker !== null &&
        this.lastGroupedBatch.marker === (adapter?.historyMarker?.() ?? null);

      // Bracket the commit so the whole batch collapses into one undo step. Without the
      // leading checkpoint the pre-batch state may never have been pushed, and undo would
      // jump further back than the user expects.
      if (!continuesGroup) {
        adapter?.captureHistoryCheckpoint();
      }

      const added = this.collectAddedElementNames(source, draft);

      pruneElementTranslations(draft.localization, draft.elements);

      this.ngxViewBuilderApiService.setStructure(draft);

      // After the commit, so a host that mirrors the library sees the template exactly
      // as the committed view carries it.
      this.flushTemplateNotifications();

      adapter?.captureHistoryCheckpoint(continuesGroup ? { replaceLast: true } : undefined);

      this.lastGroupedBatch = group ? { group, marker: adapter?.historyMarker?.() ?? null } : null;

      // The structure is final; the canvas only plays the new elements in one by one.
      this.aiBuildRevealService.play(added);
    }

    this.pendingTemplateNotifications.clear();

    result.applied = dryRun ? 0 : mutations;

    for (const entry of actions) {
      await this.runAction(entry.command, entry.index, result, dryRun);

      if (result.errors.length > 0) {
        return result;
      }
    }

    result.ok = true;

    if (options?.returnStructure) {
      result.structure = this.ngxViewBuilderApiService.getStructure() ?? draft;
    }

    if (options?.returnTree) {
      result.tree = this.buildTree(
        dryRun ? draft : (this.ngxViewBuilderApiService.getStructure() ?? draft),
      );
    }

    return result;
  }

  /** Elements the draft lays out that the source did not have, in reading order. */
  private collectAddedElementNames(source: unknown, draft: unknown): string[] {
    const existing = new Set([
      ...Object.keys((source as { elements?: object })?.elements ?? {}),
      ...this.collectLaidOutElementNames(source),
    ]);

    return this.collectLaidOutElementNames(draft).filter((name) => !existing.has(name));
  }

  /** Every element reference in the page layouts, nested rows and tabs included, top to bottom. */
  private collectLaidOutElementNames(structure: unknown): string[] {
    const names: string[] = [];
    const seen = new Set<string>();

    const visitRows = (rows: unknown): void => {
      (Array.isArray(rows) ? rows : []).forEach((row) => {
        const columns = (row as { columns?: unknown })?.columns;

        (Array.isArray(columns) ? columns : []).forEach((column) => {
          const entry = column as { elementRef?: unknown; rows?: unknown; tabRows?: unknown };
          const name = String(entry?.elementRef ?? '');

          if (name && !seen.has(name)) {
            seen.add(name);
            names.push(name);
          }

          visitRows(entry?.rows);

          if (entry?.tabRows && typeof entry.tabRows === 'object') {
            Object.values(entry.tabRows as Record<string, unknown>).forEach(visitRows);
          }
        });
      });
    };

    ((structure as { pages?: { rows?: unknown }[] })?.pages ?? []).forEach((page) => visitRows(page?.rows));

    return names;
  }

  /**
   * Opens the API. Called by the builder component when it mounts, so the surface is
   * reachable exactly as long as the builder is on screen and a runtime only host never
   * opens one at all.
   */
  arm(): void {
    this.armed = true;
  }

  disarm(): void {
    this.armed = false;
  }

  /**
   * Dispatches one method by name.
   *
   * The transport hands over a string and a parameter array, and nothing about the
   * caller reaches this far, which is what lets the same surface answer a bridge socket
   * today and something else later without the command layer knowing the difference.
   * Unknown names are refused here rather than falling through to `undefined is not a
   * function` somewhere in the transport.
   */
  async invoke(method: string, params: unknown[]): Promise<unknown> {
    const surface = this.createSurface() as unknown as Record<string, unknown>;
    // Own properties only: "constructor", "toString" and the rest of Object.prototype are
    // functions too, but not part of the surface.
    const handler = Object.hasOwn(surface, method) ? surface[method] : undefined;

    if (typeof handler !== 'function') {
      throw new Error(
        `Unknown AI API method '${method}'. Known methods: ${Object.keys(surface)
          .filter((key) => typeof surface[key] === 'function')
          .join(', ')}.`,
      );
    }

    return await (handler as (...args: unknown[]) => unknown)(...params);
  }

  /** The callable surface, bound to this service instance. */
  createSurface(): INgxViewBuilderAiSurface {
    return {
      version: NGX_VIEW_BUILDER_AI_API_VERSION,
      available: () => this.isAvailable(),
      help: () => this.help(),
      getSystemInstructions: () => this.getSystemInstructions(),
      describeElementTypes: (type?: string) => this.describeElementTypes(type),
      describeTemplates: (name?: string) => this.describeTemplates(name),
      getTree: () => this.getTree(),
      getStructure: () => this.getStructure(),
      getElement: (name: string) => this.getElement(name),
      getElementProperty: (name: string, propertyKey: string) =>
        this.getElementProperty(name, propertyKey),
      getData: () => this.getData(),
      getSelection: () => this.getSelection(),
      getAuditLog: () => this.getAuditLog(),
      execute: (commands, executeOptions) => this.execute(commands, executeOptions),
      listPlugins: () => this.listPlugins(),
      readPlugin: (id: string, query?: Record<string, unknown>) => this.readPlugin(id, query),
      executePlugin: (id: string, command: string, args?: Record<string, unknown>) =>
        this.executePlugin(id, command, args),
      validate: () => this.validate(),
      getJsonSchema: () => this.getJsonSchema(),
      getToolSchema: (options?: INgxViewBuilderToolSchemaOptions) => this.getToolSchema(options),
      getAssistRequests: () => this.getAssistRequests(),
      answerAssist: (id: string, answer: INgxViewBuilderAiAssistAnswer) => this.answerAssist(id, answer),
      screenshot: (options?: INgxViewBuilderAiScreenshotOptions) => this.screenshot(options),
      previewInteract: (steps: INgxViewBuilderAiPreviewStep[], options?: INgxViewBuilderAiPreviewOptions) =>
        this.previewInteract(steps, options),
    };
  }

  /** The element the person selected in the designer, or null. */
  getSelection(): INgxViewBuilderAiSelection | null {
    return this.selection;
  }

  /** The lint over the open view, with the running library's parser and type list. */
  validate(): INgxViewBuilderLintReport {
    this.requireAvailable();

    const adapter = this.ngxViewBuilderApiService.getBuilderAdapter();
    const knownTypes = adapter ? (adapter.getRegisteredElements() ?? []).map((entry) => String(entry?.type ?? '')).filter(Boolean) : undefined;
    const registeredValidators = this.ngxViewBuilderApiService.getRegisteredValidatorTypes().map((entry) => String(entry?.type ?? ''));

    return lintViewStructure(this.ngxViewBuilderApiService.getStructure(), {
      findExpressionError: (expression) => this.expressionService.findExpressionSyntaxError(expression),
      // The sidebar does not list structural types such as page; they are always valid.
      knownTypes: knownTypes?.length ? [...knownTypes, 'page', 'row', 'column'] : undefined,
      validatorTypes: [...NGX_VIEW_BUILDER_AI_VALIDATOR_TYPES, ...registeredValidators],
    });
  }

  getJsonSchema(): Record<string, unknown> {
    this.requireAvailable();

    return buildViewJsonSchema(this.describeElementTypes(), { id: 'https://ngxviewbuilder.io/schema/view.json' });
  }

  getToolSchema(options?: INgxViewBuilderToolSchemaOptions): INgxViewBuilderToolSchema {
    this.requireAvailable();

    return buildViewToolSchema(this.ngxViewBuilderApiService.getStructure(), options);
  }

  getAssistRequests(): INgxViewBuilderAiAssistRequest[] {
    this.requireAvailable();

    return this.assistService.waitingRequests();
  }

  answerAssist(id: string, answer: INgxViewBuilderAiAssistAnswer): INgxViewBuilderAiAssistVerdict {
    this.requireAvailable();

    return this.assistService.answer(id, answer);
  }

  async screenshot(options?: INgxViewBuilderAiScreenshotOptions): Promise<INgxViewBuilderAiScreenshot> {
    this.requireAvailable();

    const adapter = this.ngxViewBuilderApiService.getBuilderAdapter() as INgxViewBuilderAiPreviewAdapter | null;

    if (!adapter?.capturePreview) {
      throw new Error('This builder cannot take screenshots.');
    }

    return await adapter.capturePreview({ ...(options ?? {}) });
  }

  async previewInteract(
    steps: INgxViewBuilderAiPreviewStep[],
    options?: INgxViewBuilderAiPreviewOptions,
  ): Promise<INgxViewBuilderAiPreviewRun> {
    this.requireAvailable();

    const adapter = this.ngxViewBuilderApiService.getBuilderAdapter() as INgxViewBuilderAiPreviewAdapter | null;

    if (!adapter?.runPreview) {
      throw new Error('This builder cannot run the Preview for an AI.');
    }

    if (!Array.isArray(steps)) {
      throw new Error('steps must be an array, e.g. [{ "set": { "qty": 3 } }, { "click": "submitButton" }].');
    }

    return await adapter.runPreview(steps.slice(0, 50), { ...(options ?? {}) });
  }

  private requireAvailable(): void {
    if (!this.isAvailable()) {
      throw new Error(
        'The builder is not on screen. This API only runs while <ngx-view-builder-designer> is mounted.',
      );
    }
  }

  listPlugins(): INgxViewBuilderAiPluginSummary[] {
    return this.aiPluginRegistry.summaries();
  }

  async readPlugin(id: string, query?: Record<string, unknown>): Promise<unknown> {
    const plugin = this.requirePlugin(id);

    return await plugin.read(this.asRecord(query));
  }

  /**
   * Plugin commands write the plugin's own data, so they skip the draft and undo
   * machinery execute() wraps around the view. They still land in the audit log, which
   * is where a person looks for what an AI client did in their builder.
   */
  async executePlugin(
    id: string,
    command: string,
    args?: Record<string, unknown>,
  ): Promise<unknown> {
    const plugin = this.requirePlugin(id);
    const name = String(command ?? '').trim();
    const handler = (plugin.commands ?? []).find((item) => item.name === name);

    if (!handler) {
      const known = (plugin.commands ?? []).map((item) => item.name);

      throw new Error(
        `Plugin '${plugin.id}' has no command '${name}'. Known commands: ${known.length > 0 ? known.join(', ') : 'none'}.`,
      );
    }

    const result = await handler.run(this.asRecord(args));

    this.auditLog.push({
      timestamp: Date.now(),
      ops: [`${plugin.id}.${name}`],
      ok: true,
      dryRun: false,
      applied: 1,
      changed: [],
      errorCount: 0,
      warningCount: 0,
    });

    if (this.auditLog.length > NgxViewBuilderAiApiService.AUDIT_LIMIT) {
      this.auditLog.splice(0, this.auditLog.length - NgxViewBuilderAiApiService.AUDIT_LIMIT);
    }

    return result;
  }

  private requirePlugin(id: string) {
    if (!this.isAvailable()) {
      throw new Error(
        'The builder is not on screen. This API only runs while <ngx-view-builder-designer> is mounted.',
      );
    }

    const plugin = this.aiPluginRegistry.get(id);

    if (!plugin) {
      const known = this.aiPluginRegistry.plugins().map((item) => item.id);

      throw new Error(
        `No plugin '${String(id ?? '')}'. Plugins in this builder: ${known.length > 0 ? known.join(', ') : 'none'}.`,
      );
    }

    if (plugin.available && plugin.available() === false) {
      throw new Error(plugin.unavailableReason?.() || `Plugin '${plugin.id}' is not available right now.`);
    }

    return plugin;
  }

  private applyMutation(
    draft: IStructure,
    command: INgxViewBuilderAiCommand,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
  ): boolean {
    const raw = command as unknown as Record<string, unknown>;

    const op = String(raw['op'] ?? '');

    switch (op) {
      case 'addElement':
        return this.opAddElement(draft, raw, index, result, changed);

      case 'insertJson':
        return this.opInsertJson(draft, raw, index, result, changed);

      case 'upsertTemplate':
        return this.opUpsertTemplate(draft, raw, index, result);

      case 'useTemplate':
        return this.opUseTemplate(draft, raw, index, result, changed);

      case 'updateElement':
        return this.opUpdateElement(draft, raw, index, result, changed);

      case 'deleteElement':
        return this.opDeleteElement(draft, raw, index, result, changed);

      case 'moveElement':
        return this.opMoveElement(draft, raw, index, result, changed);

      case 'renameElement':
        return this.opRenameElement(draft, raw, index, result, changed);

      case 'duplicateElement':
        return this.opDuplicateElement(draft, raw, index, result, changed);

      case 'addRow':
        return this.opAddRow(draft, raw, index, result, changed);

      case 'deleteRow':
        return this.opDeleteRow(draft, raw, index, result, changed);

      case 'updatePage':
        return this.opUpdatePage(draft, raw, index, result, changed);

      case 'upsertFragment':
        return this.opUpsertSettingsEntry(draft, raw, index, result, changed, {
          op,
          collection: 'fragments',
          payloadKey: 'fragment',
          idKey: 'id',
        });

      case 'deleteFragment':
        return this.opDeleteSettingsEntry(draft, raw, index, result, changed, {
          op,
          collection: 'fragments',
          idKey: 'id',
        });

      case 'setProcess':
        return this.opSetProcess(draft, raw, changed);

      case 'addPage':
        return this.opAddPage(draft, raw, index, result, changed);

      case 'deletePage':
        return this.opDeletePage(draft, raw, index, result, changed);

      case 'renamePage':
        return this.opRenamePage(draft, raw, index, result, changed);

      case 'setSettings':
        return this.opSetSettings(draft, raw, changed);

      case 'setHeader':
        return this.opSetHeader(draft, raw, changed);

      case 'upsertDataSource':
        return this.opUpsertDataSource(draft, raw, index, result, changed);

      case 'deleteDataSource':
        return this.opDeleteDataSource(draft, raw, index, result, changed);

      case 'upsertVariable':
        return this.opUpsertSettingsEntry(draft, raw, index, result, changed, {
          op,
          collection: 'variables',
          payloadKey: 'variable',
          idKey: 'name',
        });

      case 'deleteVariable':
        return this.opDeleteSettingsEntry(draft, raw, index, result, changed, {
          op,
          collection: 'variables',
          idKey: 'name',
        });

      case 'upsertTrigger':
        return this.opUpsertSettingsEntry(draft, raw, index, result, changed, {
          op,
          collection: 'triggers',
          payloadKey: 'trigger',
          idKey: 'id',
        });

      case 'deleteTrigger':
        return this.opDeleteSettingsEntry(draft, raw, index, result, changed, {
          op,
          collection: 'triggers',
          idKey: 'id',
        });

      case 'upsertRule':
        return this.opUpsertSettingsEntry(draft, raw, index, result, changed, {
          op,
          collection: 'rules',
          payloadKey: 'rule',
          idKey: 'id',
        });

      case 'deleteRule':
        return this.opDeleteSettingsEntry(draft, raw, index, result, changed, {
          op,
          collection: 'rules',
          idKey: 'id',
        });

      case 'setLocalization':
        return this.opSetLocalization(draft, raw, changed);

      case 'replaceStructure':
        return this.opReplaceStructure(draft, raw, index, result, changed);

      default:
        result.errors.push({
          index,
          op,
          code: 'unknownOp',
          message: `Unknown operation '${op}'.`,
          hint: 'Call help() for the list of operations.',
        });

        return false;
    }
  }

  private opAddElement(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
  ): boolean {
    const type = String(raw['type'] ?? '').trim();

    if (!type) {
      this.fail(result, index, 'addElement', 'badCommand', 'addElement needs a `type`.', {
        hint: 'Call describeElementTypes() for the available types.',
      });

      return false;
    }

    if (!this.isKnownType(type)) {
      this.fail(result, index, 'addElement', 'unknownType', `Unknown element type '${type}'.`, {
        hint: this.suggestType(type),
      });

      return false;
    }

    const requestedName = String(raw['name'] ?? '').trim();

    if (requestedName && !this.isValidName(requestedName)) {
      this.fail(
        result,
        index,
        'addElement',
        'invalidName',
        `'${requestedName}' is not a usable element name.`,
        { hint: 'Use letters, digits and underscores, starting with a letter.' },
      );

      return false;
    }

    // Inside a dynamic or object panel a name only has to be unique in that panel.
    const definitions = this.childDefinitions(draft, String(raw['parent'] ?? '').trim());

    if (requestedName && definitions[requestedName]) {
      this.fail(
        result,
        index,
        'addElement',
        'nameTaken',
        `An element named '${requestedName}' already exists.`,
        { hint: 'Use updateElement to change it, or pick another name.' },
      );

      return false;
    }

    const rows = this.resolveTargetRows(draft, raw as INgxViewBuilderAiTarget, index, 'addElement', result);

    if (!rows) {
      return false;
    }

    const name =
      requestedName ||
      this.nextFreeName(new Set([...Object.keys(draft.elements ?? {}), ...Object.keys(definitions)]));

    const properties = this.asRecord(raw['properties']);

    this.warnUnknownProperties(type, properties, index, 'addElement', result);

    this.validatePropertyValues(type, properties, index, 'addElement', result, '', requestedName);

    const element: IBaseElement = {
      ...properties,
      name,
      type,
      label: resolveAiDefaultLabel(type, name, raw['label'] ?? properties['label'], Boolean(requestedName)),
    } as IBaseElement;

    // A button's caption is its `text`; a label only draws a second, field-style caption
    // above it. A caption sent as `label` moves to `text`.
    if (type === 'button') {
      const record = element as unknown as Record<string, unknown>;
      const given = String(raw['label'] ?? properties['label'] ?? '').trim();

      if (!String(record['text'] ?? '').trim()) {
        record['text'] = given || (requestedName ? humanizeName(name) : '');
      }

      record['label'] = '';
    }

    definitions[name] = element;

    this.insertColumn(rows, { elementRef: name }, raw as INgxViewBuilderAiTarget);

    changed.add(name);

    return true;
  }

  private opInsertJson(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
  ): boolean {
    return this.insertSubtree(draft, raw, index, result, changed) !== null;
  }

  /** Returns the name the root ended up with, so a caller can keep working with it. */
  private insertSubtree(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
  ): string | null {
    const root = String(raw['root'] ?? '').trim();

    const incoming = this.asRecord(raw['elements']) as Record<string, Partial<IBaseElement>>;

    if (!root || Object.keys(incoming).length === 0) {
      this.fail(
        result,
        index,
        'insertJson',
        'badCommand',
        'insertJson needs `root` and a non empty `elements` map.',
      );

      return null;
    }

    if (!incoming[root]) {
      this.fail(
        result,
        index,
        'insertJson',
        'badCommand',
        `Root '${root}' is not present in \`elements\`.`,
      );

      return null;
    }

    const rows = this.resolveTargetRows(draft, raw as INgxViewBuilderAiTarget, index, 'insertJson', result);

    if (!rows) {
      return null;
    }

    const shouldRename = raw['rename'] !== false;

    const definitions = this.childDefinitions(draft, String(raw['parent'] ?? '').trim());

    const reserved = new Set(Object.keys(definitions));

    const renameMap: Record<string, string> = {};

    for (const oldName of Object.keys(incoming)) {
      if (!reserved.has(oldName)) {
        renameMap[oldName] = oldName;

        reserved.add(oldName);

        continue;
      }

      if (!shouldRename) {
        this.fail(
          result,
          index,
          'insertJson',
          'nameTaken',
          `An element named '${oldName}' already exists.`,
          { hint: 'Leave `rename` unset to let the insert rename colliding elements.' },
        );

        return null;
      }

      const fresh = this.nextFreeName(reserved);

      renameMap[oldName] = fresh;

      reserved.add(fresh);
    }

    const nextElements: Record<string, IBaseElement> = {};

    for (const oldName of Object.keys(incoming)) {
      const body = this.clone(incoming[oldName]) as Record<string, unknown>;

      this.replaceNamesDeep(body, renameMap);

      const newName = renameMap[oldName];

      body['name'] = newName;

      const type = String(body['type'] ?? '').trim();

      if (!type) {
        this.fail(
          result,
          index,
          'insertJson',
          'badCommand',
          `Element '${oldName}' has no \`type\`.`,
        );

        return null;
      }

      if (!this.isKnownType(type)) {
        this.fail(
          result,
          index,
          'insertJson',
          'unknownType',
          `Element '${oldName}' has unknown type '${type}'.`,
          { hint: this.suggestType(type) },
        );

        return null;
      }

      this.warnUnknownProperties(type, body, index, 'insertJson', result);

      this.validatePropertyValues(type, body, index, 'insertJson', result);

      // An explicit empty label is a choice, not an omission: message cards and dividers
      // want no caption at all. Only fill in a label that was never supplied.
      if (body['label'] === undefined || body['label'] === null) {
        body['label'] = newName;
      }

      nextElements[newName] = body as unknown as IBaseElement;

      changed.add(newName);
    }

    Object.assign(definitions, nextElements);

    const nestedRows = this.remapRows(this.clone((raw['rows'] as IRow[]) ?? []), renameMap);

    const rawTabRows = raw['tabRows'] as Record<string, IRow[]> | undefined;

    const nestedTabRows = rawTabRows
      ? Object.keys(rawTabRows).reduce<Record<string, IRow[]>>((acc, key) => {
          acc[key] = this.remapRows(this.clone(rawTabRows[key] ?? []), renameMap);

          return acc;
        }, {})
      : undefined;

    const column: IColumn = { elementRef: renameMap[root] };

    if (nestedRows.length > 0) {
      column.rows = nestedRows;
    }

    if (nestedTabRows) {
      column.tabRows = nestedTabRows;
    }

    this.insertColumn(rows, column, raw as INgxViewBuilderAiTarget);

    return renameMap[root];
  }

  /**
   * Writes into the draft's template store rather than calling the host API straight
   * away, so a `useTemplate` later in the same batch already finds the template. The host
   * is told about it after the batch commits, through `flushTemplateNotifications`.
   */
  private opUpsertTemplate(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
  ): boolean {
    if (!this.requireTemplatesCapability(index, 'upsertTemplate', result)) {
      return false;
    }

    const name = String(raw['name'] ?? '').trim();

    if (!name) {
      this.fail(result, index, 'upsertTemplate', 'badCommand', 'upsertTemplate needs a `name`.', {
        hint: 'The name is what useTemplate and the properties sidebar reference.',
      });

      return false;
    }

    const content = String(raw['content'] ?? '');

    if (!content.trim()) {
      this.fail(
        result,
        index,
        'upsertTemplate',
        'badCommand',
        'upsertTemplate needs `content`.',
        { hint: 'Write field slots as row[0], row[1] and map them with useTemplate.' },
      );

      return false;
    }

    const template: ITemplateDefinition = {
      name,
      content,
    };

    const css = String(raw['css'] ?? '');

    if (css.trim()) {
      template.css = css;
    }

    const title = String(raw['title'] ?? '').trim();

    if (title) {
      template.title = title;
    }

    const description = String(raw['description'] ?? '').trim();

    if (description) {
      template.description = description;
    }

    if (Array.isArray(raw['tags'])) {
      template.tags = (raw['tags'] as unknown[]).map((tag) => String(tag ?? '').trim()).filter(Boolean);
    }

    this.templateEngineService.upsertTemplate(template, draft);

    this.pendingTemplateNotifications.set(name, template);

    return true;
  }

  /**
   * Binds a library template to an element. The reference property differs per element
   * type, so the command looks it up instead of trusting the caller to know that a
   * listGrid uses `cardTemplateName` while customHtml uses `htmlTemplateName`.
   */
  private opUseTemplate(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
  ): boolean {
    if (!this.requireTemplatesCapability(index, 'useTemplate', result)) {
      return false;
    }

    const name = String(raw['name'] ?? '').trim();

    const element = this.resolveRef(draft, name)?.element as Record<string, unknown> | undefined;

    if (!element) {
      this.fail(result, index, 'useTemplate', 'unknownElement', `No element named '${name}'.`, {
        hint: this.describeRef(draft, name),
      });

      return false;
    }

    const templateName = String(raw['template'] ?? '').trim();

    // An empty template name is how a binding is removed, so it skips the existence check.
    if (templateName && !this.templateEngineService.getTemplateByName(templateName, draft)) {
      const known = this.templateEngineService.getTemplateNames(draft);

      this.fail(
        result,
        index,
        'useTemplate',
        'unknownTemplate',
        `No template named '${templateName}'.`,
        {
          hint:
            known.length > 0
              ? `Known templates: ${known.join(', ')}. Create a new one with upsertTemplate first.`
              : 'The library is empty. Create the template with upsertTemplate first.',
        },
      );

      return false;
    }

    const fieldMap = raw['fieldMap'] === undefined ? null : this.asRecord(raw['fieldMap']);

    const columnKey = String(raw['column'] ?? '').trim();

    if (columnKey) {
      return this.applyColumnTemplate(element, name, columnKey, templateName, fieldMap, index, result, changed);
    }

    const elementType = String(element['type'] ?? '').trim();

    const propertyKey = this.resolveTemplatePropertyKey(
      elementType,
      String(raw['property'] ?? '').trim(),
      index,
      result,
    );

    if (!propertyKey) {
      return false;
    }

    element[propertyKey] = templateName;

    if (fieldMap) {
      element[this.resolveTemplateFieldMapKey(propertyKey)] = fieldMap;
    } else if (!templateName) {
      element[this.resolveTemplateFieldMapKey(propertyKey)] = {};
    }

    changed.add(name);

    return true;
  }

  /**
   * A table column keeps its own `templateName`, so binding one means finding the column
   * inside the element rather than writing a property on the element itself.
   */
  private applyColumnTemplate(
    element: Record<string, unknown>,
    elementName: string,
    columnKey: string,
    templateName: string,
    fieldMap: Record<string, unknown> | null,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
  ): boolean {
    const columns = Array.isArray(element['columnsConfig'])
      ? (element['columnsConfig'] as Record<string, unknown>[])
      : null;

    if (!columns) {
      this.fail(
        result,
        index,
        'useTemplate',
        'badCommand',
        `'${elementName}' has no columnsConfig, so it has no columns to bind a template to.`,
        { hint: 'Drop `column` to bind the template to the element itself.' },
      );

      return false;
    }

    // A table column is identified by `key`. The other three are accepted because a
    // caller reading the rendered table sees the label first, and a column authored
    // elsewhere may still carry a name.
    const column = columns.find(
      (entry) =>
        String(entry?.['key'] ?? '').trim() === columnKey ||
        String(entry?.['name'] ?? '').trim() === columnKey ||
        String(entry?.['field'] ?? '').trim() === columnKey ||
        String(entry?.['label'] ?? '').trim() === columnKey,
    );

    if (!column) {
      const known = columns
        .map((entry) => String(entry?.['key'] ?? entry?.['name'] ?? '').trim())
        .filter(Boolean);

      this.fail(
        result,
        index,
        'useTemplate',
        'badCommand',
        `'${elementName}' has no column '${columnKey}'.`,
        { hint: known.length > 0 ? `Known columns: ${known.join(', ')}` : undefined },
      );

      return false;
    }

    column['templateName'] = templateName;

    if (fieldMap) {
      column['templateFieldMap'] = fieldMap;
    } else if (!templateName) {
      column['templateFieldMap'] = {};
    }

    if (templateName) {
      result.warnings.push(
        `[${index}] useTemplate: '${columnKey}' now renders custom markup. A status, badge or toggle column ` +
          'is better served by column type "element" with the matching elementType.',
      );
    }

    changed.add(elementName);

    return true;
  }

  private resolveTemplatePropertyKey(
    elementType: string,
    explicitKey: string,
    index: number,
    result: INgxViewBuilderAiResult,
  ): string | null {
    if (explicitKey) {
      return explicitKey;
    }

    const hosts = this.describeTemplateHosts().filter((host) => host.type === elementType);

    if (hosts.length === 0) {
      this.fail(
        result,
        index,
        'useTemplate',
        'unknownProperty',
        `Element type '${elementType}' has no template reference property.`,
        {
          hint: 'describeTemplates().hosts lists the types that can host a template.',
        },
      );

      return null;
    }

    if (hosts.length > 1) {
      this.fail(
        result,
        index,
        'useTemplate',
        'badCommand',
        `Element type '${elementType}' has more than one template slot.`,
        { hint: `Pass \`property\`, one of: ${hosts.map((host) => host.property).join(', ')}` },
      );

      return null;
    }

    return hosts[0].property;
  }

  private requireTemplatesCapability(
    index: number,
    op: string,
    result: INgxViewBuilderAiResult,
  ): boolean {
    if (this.featurePackRegistry.hasCapability(NGX_VIEW_BUILDER_AI_TEMPLATES_CAPABILITY)) {
      return true;
    }

    this.fail(
      result,
      index,
      op,
      'capabilityMissing',
      'The templates feature pack is not registered in this builder.',
      {
        hint:
          'Template reference properties stay hidden without it, so the binding would never render. ' +
          'Build from registered element types, or ask the host to add provideNgxViewBuilderTemplates().',
      },
    );

    return false;
  }

  /**
   * Templates live in the view JSON, so the commit already persisted them. This is only
   * the notification hosts listen to when they mirror the library somewhere else.
   */
  private flushTemplateNotifications(): void {
    const pending = Array.from(this.pendingTemplateNotifications.values());

    this.pendingTemplateNotifications.clear();

    pending.forEach((template) => {
      this.ngxViewBuilderApiService.saveTemplate(template);
    });
  }

  private opUpdateElement(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
  ): boolean {
    const ref = this.resolveRef(draft, raw['name']);

    if (!ref) {
      const name = String(raw['name'] ?? '').trim();

      this.fail(result, index, 'updateElement', 'unknownElement', `No element named '${name}'.`, {
        hint: this.describeRef(draft, name),
      });

      return false;
    }

    const name = ref.name;
    const element = ref.element;

    const properties = this.asRecord(raw['properties']);

    this.warnUnknownProperties(String(element.type ?? ''), properties, index, 'updateElement', result);

    this.validatePropertyValues(
      String(element.type ?? ''),
      properties,
      index,
      'updateElement',
      result,
      '',
      String(element.name ?? ''),
    );

    const merge = raw['merge'] !== false;

    const next = merge
      ? { ...element, ...properties }
      : ({ ...properties, name, type: element.type } as unknown as IBaseElement);

    next.name = name;

    // List translations are keyed by index; keep them on their item when a list is
    // reordered or shortened. Only top-level elements have `elements.<name>` keys.
    if (ref.map === draft.elements) {
      Object.keys(properties).forEach((key) => {
        this.localizationService.remapListTranslations(
          draft,
          `elements.${name}.${key}`,
          (element as unknown as Record<string, unknown>)[key],
          (next as unknown as Record<string, unknown>)[key],
        );
      });
    }

    ref.map[name] = next as IBaseElement;

    changed.add(ref.path);

    return true;
  }

  private opDeleteElement(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
  ): boolean {
    const ref = this.resolveRef(draft, raw['name']);

    if (!ref) {
      const name = String(raw['name'] ?? '').trim();

      this.fail(result, index, 'deleteElement', 'unknownElement', `No element named '${name}'.`, {
        hint: this.describeRef(draft, name),
      });

      return false;
    }

    const location = this.findColumnInScope(ref.scope, ref.map, ref.name);

    const removed = new Set<string>([ref.name]);

    // A dynamic or object panel takes its template (its children) with it.
    if (location && !isTemplateContainerType(ref.element.type)) {
      this.collectRefsInScope(location.column.rows ?? [], ref.map, removed);

      Object.values(location.column.tabRows ?? {}).forEach((tabRows) => {
        this.collectRefsInScope(tabRows ?? [], ref.map, removed);
      });
    }

    if (location) {
      this.detachColumn(location);
    }

    const prefix = ref.owner ? ref.path.slice(0, ref.path.length - ref.name.length) : '';

    removed.forEach((entry) => {
      delete ref.map[entry];

      changed.add(`${prefix}${entry}`);
    });

    return true;
  }

  private opMoveElement(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
  ): boolean {
    const name = String(raw['name'] ?? '').trim();

    const ref = this.resolveRef(draft, name);

    const location = ref ? this.findColumnInScope(ref.scope, ref.map, ref.name) : null;

    if (!ref || !location) {
      this.fail(result, index, 'moveElement', 'unknownElement', `'${name}' is not placed in any page.`, {
        hint: this.describeRef(draft, name),
      });

      return false;
    }

    const parent = String(raw['parent'] ?? '').trim();
    const parentRef = parent ? this.resolveRef(draft, parent) : null;

    const subtree = new Set<string>([ref.name]);

    if (!isTemplateContainerType(ref.element.type)) {
      this.collectRefsInScope(location.column.rows ?? [], ref.map, subtree);
      Object.values(location.column.tabRows ?? {}).forEach((tabRows) =>
        this.collectRefsInScope(tabRows ?? [], ref.map, subtree),
      );
    }

    const movesIntoItself =
      Boolean(parentRef) &&
      ((parentRef!.map === ref.map && subtree.has(parentRef!.name)) || parentRef!.path.startsWith(`${ref.path}.`));

    if (parent && (movesIntoItself || (!parentRef && this.isDescendantOf(draft, parent, name)))) {
      this.fail(
        result,
        index,
        'moveElement',
        'cycle',
        `'${parent}' sits inside '${name}', so it cannot become its parent.`,
      );

      return false;
    }

    // Into or out of a dynamic or object panel, the definitions move with the layout.
    const targetDefinitions = this.childDefinitions(draft, parent);

    if (targetDefinitions !== ref.map) {
      const clash = [...subtree].find((entry) => targetDefinitions[entry]);

      if (clash) {
        this.fail(
          result,
          index,
          'moveElement',
          'nameTaken',
          `The target already has an element named '${clash}'.`,
          { hint: 'Rename one of them first with renameElement.' },
        );

        return false;
      }
    }

    const column = this.clone(location.column);

    this.detachColumn(location);

    const rows = this.resolveTargetRows(draft, raw as INgxViewBuilderAiTarget, index, 'moveElement', result);

    if (!rows) {
      return false;
    }

    if (targetDefinitions !== ref.map) {
      subtree.forEach((entry) => {
        if (ref.map[entry]) {
          targetDefinitions[entry] = ref.map[entry];
          delete ref.map[entry];
        }
      });
    }

    this.insertColumn(rows, column, raw as INgxViewBuilderAiTarget);

    changed.add(ref.path);

    return true;
  }

  private opRenameElement(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
  ): boolean {
    const name = String(raw['name'] ?? '').trim();

    const newName = String(raw['newName'] ?? '').trim();

    const ref = this.resolveRef(draft, name);

    if (!ref) {
      this.fail(result, index, 'renameElement', 'unknownElement', `No element named '${name}'.`, {
        hint: this.describeRef(draft, name),
      });

      return false;
    }

    if (!this.isValidName(newName)) {
      this.fail(result, index, 'renameElement', 'invalidName', `'${newName}' is not a usable name.`, {
        hint: 'Use letters, digits and underscores, starting with a letter.',
      });

      return false;
    }

    if (ref.map[newName]) {
      this.fail(
        result,
        index,
        'renameElement',
        'nameTaken',
        ref.owner
          ? `This panel already has an element named '${newName}'.`
          : `An element named '${newName}' already exists.`,
      );

      return false;
    }

    if (ref.owner) {
      // A child of a dynamic or object panel: only this panel's names and rows change.
      const renamed: Record<string, IBaseElement> = {};

      Object.keys(ref.map).forEach((key) => {
        renamed[key === ref.name ? newName : key] = key === ref.name ? { ...ref.map[key], name: newName } : ref.map[key];
      });
      Object.keys(ref.map).forEach((key) => delete ref.map[key]);
      Object.assign(ref.map, renamed);

      ref.scope.forEach((rows) => this.renameRefsInScope(rows, ref.map, ref.name, newName));
      Object.values(ref.map).forEach((sibling) =>
        this.replaceNamesDeep(sibling as unknown as Record<string, unknown>, { [ref.name]: newName }),
      );
      ref.map[newName].name = newName;

      const prefix = ref.path.slice(0, ref.path.length - ref.name.length);

      changed.add(ref.path);
      changed.add(`${prefix}${newName}`);

      return true;
    }

    renameElementTranslations(draft.localization, name, newName);

    this.renameDeep(draft, name, newName);

    changed.add(name);

    changed.add(newName);

    return true;
  }

  private opDuplicateElement(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
  ): boolean {
    const rawName = String(raw['name'] ?? '').trim();

    const ref = this.resolveRef(draft, rawName);

    if (!ref) {
      this.fail(result, index, 'duplicateElement', 'unknownElement', `No element named '${rawName}'.`, {
        hint: this.describeRef(draft, rawName),
      });

      return false;
    }

    const name = ref.name;

    const location = this.findColumnInScope(ref.scope, ref.map, ref.name);

    const subtree = new Set<string>([name]);

    if (location && !isTemplateContainerType(ref.element.type)) {
      this.collectRefsInScope(location.column.rows ?? [], ref.map, subtree);

      Object.values(location.column.tabRows ?? {}).forEach((tabRows) => {
        this.collectRefsInScope(tabRows ?? [], ref.map, subtree);
      });
    }

    const elements: Record<string, Partial<IBaseElement>> = {};

    subtree.forEach((entry) => {
      if (ref.map[entry]) {
        elements[entry] = this.clone(ref.map[entry]);
      }
    });

    const requestedName = String(raw['newName'] ?? '').trim();

    const insertCommand: Record<string, unknown> = {
      op: 'insertJson',
      root: name,
      elements,
      rows: location ? this.clone(location.column.rows ?? []) : [],
      tabRows: location?.column.tabRows ? this.clone(location.column.tabRows) : undefined,
      parent: raw['parent'] ?? (ref.owner ? this.parentPathOf(draft, ref) : this.resolveParentName(draft, name)),
      page: raw['page'] ?? (this.findColumn(draft, name)?.pageName || undefined),
      tab: raw['tab'] ?? null,
      index: raw['index'] ?? null,
    };

    const createdName = this.insertSubtree(draft, insertCommand, index, result, changed);

    if (createdName === null) {
      return false;
    }

    if (!requestedName) {
      return true;
    }

    if (!this.isValidName(requestedName)) {
      this.fail(
        result,
        index,
        'duplicateElement',
        'invalidName',
        `'${requestedName}' is not a usable element name.`,
        { hint: 'Use letters, digits and underscores, starting with a letter.' },
      );

      return false;
    }

    if (ref.map[requestedName]) {
      this.fail(
        result,
        index,
        'duplicateElement',
        'nameTaken',
        `An element named '${requestedName}' already exists.`,
      );

      return false;
    }

    // insertSubtree gave the copy the next free name; swap it for the requested one.
    if (ref.owner) {
      const prefix = ref.path.slice(0, ref.path.length - ref.name.length);

      return this.opRenameElement(draft, { name: `${prefix}${createdName}`, newName: requestedName }, index, result, changed);
    }

    this.renameDeep(draft, createdName, requestedName);

    changed.delete(createdName);

    changed.add(requestedName);

    return true;
  }

  private opAddRow(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
  ): boolean {
    const rows = this.resolveTargetRows(draft, raw as INgxViewBuilderAiTarget, index, 'addRow', result);

    if (!rows) {
      return false;
    }

    const at = this.asIndex(raw['index']);

    const row: IRow = { columns: [] };

    if (at === null || at >= rows.length) {
      rows.push(row);
    } else {
      rows.splice(Math.max(0, at), 0, row);
    }

    changed.add(String(raw['parent'] ?? raw['page'] ?? 'layout'));

    return true;
  }

  private opDeleteRow(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
  ): boolean {
    const rows = this.resolveTargetRows(
      draft,
      raw as INgxViewBuilderAiTarget,
      index,
      'deleteRow',
      result,
    );

    if (!rows) {
      return false;
    }

    const rowIndex = this.asIndex(raw['row']);

    if (rowIndex === null || !rows[rowIndex]) {
      this.fail(result, index, 'deleteRow', 'badCommand', `There is no row ${raw['row']} here.`, {
        hint: `This container has ${rows.length} row(s).`,
      });

      return false;
    }

    const occupants = new Set<string>();

    const rowDefinitions = this.childDefinitions(draft, String(raw['parent'] ?? '').trim());

    this.collectRefsInScope([rows[rowIndex]], rowDefinitions, occupants);

    if (occupants.size > 0 && raw['force'] !== true) {
      this.fail(
        result,
        index,
        'deleteRow',
        'badCommand',
        `Row ${rowIndex} still holds ${[...occupants].join(', ')}.`,
        { hint: 'Move those elements out first, or pass force: true to delete them with it.' },
      );

      return false;
    }

    rows.splice(rowIndex, 1);

    occupants.forEach((name) => {
      delete rowDefinitions[name];

      changed.add(name);
    });

    changed.add('layout');

    return true;
  }

  private opUpdatePage(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
  ): boolean {
    const name = String(raw['name'] ?? '').trim();

    const page = (draft.pages ?? []).find((entry) => entry?.name === name);

    if (!page) {
      this.fail(result, index, 'updatePage', 'unknownPage', `No page named '${name}'.`, {
        hint: `Known pages: ${(draft.pages ?? []).map((entry) => entry?.name).join(', ')}`,
      });

      return false;
    }

    const properties = this.asRecord(raw['properties']);

    // A page carries both a layout entry and an element entry; `rows` and `name` belong to
    // the layout and must never be patched from here.
    Object.keys(properties).forEach((key) => {
      if (key === 'rows' || key === 'name') {
        return;
      }

      (page as unknown as Record<string, unknown>)[key] = properties[key];
    });

    if (draft.elements?.[name]) {
      draft.elements[name] = { ...draft.elements[name], ...properties, name } as IBaseElement;
    }

    changed.add(name);

    return true;
  }

  private opSetProcess(
    draft: IStructure,
    raw: Record<string, unknown>,
    changed: Set<string>,
  ): boolean {
    const settings = (draft.settings ?? {}) as Record<string, unknown>;

    if (raw['process'] === null) {
      delete settings['process'];

      draft.settings = { ...settings } as IStructure['settings'];

      changed.add('process');

      return true;
    }

    const incoming = this.asRecord(raw['process']);

    const current =
      raw['merge'] === false ? {} : this.asRecord(settings['process'] as Record<string, unknown>);

    draft.settings = {
      ...settings,
      process: { ...current, ...incoming },
    } as unknown as IStructure['settings'];

    changed.add('process');

    return true;
  }

  private opAddPage(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
  ): boolean {
    const name = String(raw['name'] ?? '').trim();

    if (!name) {
      this.fail(result, index, 'addPage', 'badCommand', 'addPage needs a `name`.');

      return false;
    }

    draft.pages = Array.isArray(draft.pages) ? draft.pages : [];

    if (draft.pages.some((page) => page?.name === name)) {
      this.fail(result, index, 'addPage', 'nameTaken', `A page named '${name}' already exists.`);

      return false;
    }

    if (draft.elements?.[name]) {
      this.fail(result, index, 'addPage', 'nameTaken', `An element named '${name}' already exists.`, {
        hint: 'A page needs an element entry of the same name, so the two share a namespace.',
      });

      return false;
    }

    const page: IPage = { name, rows: [] };

    const at = this.asIndex(raw['index']);

    if (at === null || at >= draft.pages.length) {
      draft.pages.push(page);
    } else {
      draft.pages.splice(Math.max(0, at), 0, page);
    }

    // Every page also carries an element entry holding its own properties.
    draft.elements = {
      ...(draft.elements ?? {}),
      [name]: { name, type: 'page', label: String(raw['label'] ?? name) } as IBaseElement,
    };

    changed.add(name);

    return true;
  }

  private opDeletePage(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
  ): boolean {
    const name = String(raw['name'] ?? '').trim();

    const pageIndex = (draft.pages ?? []).findIndex((page) => page?.name === name);

    if (pageIndex < 0) {
      this.fail(result, index, 'deletePage', 'unknownPage', `No page named '${name}'.`, {
        hint: `Known pages: ${(draft.pages ?? []).map((page) => page?.name).join(', ')}`,
      });

      return false;
    }

    if ((draft.pages ?? []).length <= 1) {
      this.fail(result, index, 'deletePage', 'badCommand', 'A structure needs at least one page.');

      return false;
    }

    const removed = new Set<string>();

    this.collectRefs(draft.pages[pageIndex].rows ?? [], removed);

    removed.add(name);

    draft.pages.splice(pageIndex, 1);

    removed.forEach((entry) => {
      delete draft.elements[entry];

      changed.add(entry);
    });

    changed.add(name);

    return true;
  }

  private opRenamePage(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
  ): boolean {
    const name = String(raw['name'] ?? '').trim();

    const newName = String(raw['newName'] ?? '').trim();

    const page = (draft.pages ?? []).find((entry) => entry?.name === name);

    if (!page) {
      this.fail(result, index, 'renamePage', 'unknownPage', `No page named '${name}'.`);

      return false;
    }

    if (!newName) {
      this.fail(result, index, 'renamePage', 'badCommand', 'renamePage needs a `newName`.');

      return false;
    }

    if ((draft.pages ?? []).some((entry) => entry?.name === newName)) {
      this.fail(result, index, 'renamePage', 'nameTaken', `A page named '${newName}' already exists.`);

      return false;
    }

    if (draft.elements?.[newName]) {
      this.fail(
        result,
        index,
        'renamePage',
        'nameTaken',
        `An element named '${newName}' already exists.`,
      );

      return false;
    }

    page.name = newName;

    // Carry the page's own element entry across with it.
    if (draft.elements?.[name]) {
      this.renameDeep(draft, name, newName);
    }

    changed.add(name);

    changed.add(newName);

    return true;
  }

  private opSetSettings(
    draft: IStructure,
    raw: Record<string, unknown>,
    changed: Set<string>,
  ): boolean {
    const settings = this.asRecord(raw['settings']);

    draft.settings = (
      raw['merge'] === false ? settings : { ...(draft.settings ?? {}), ...settings }
    ) as IStructure['settings'];

    changed.add('settings');

    return true;
  }

  private opSetHeader(
    draft: IStructure,
    raw: Record<string, unknown>,
    changed: Set<string>,
  ): boolean {
    if (raw['header'] === null) {
      delete draft.header;

      changed.add('header');

      return true;
    }

    const header = this.asRecord(raw['header']);

    draft.header =
      raw['merge'] === false ? (header as IStructure['header']) : { ...(draft.header ?? {}), ...header };

    changed.add('header');

    return true;
  }

  private opUpsertDataSource(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
  ): boolean {
    const incoming = this.asRecord(raw['dataSource']);

    const name = String(incoming['name'] ?? '').trim();

    if (!name) {
      this.fail(
        result,
        index,
        'upsertDataSource',
        'badCommand',
        'upsertDataSource needs `dataSource.name`.',
      );

      return false;
    }

    draft.dataSources = Array.isArray(draft.dataSources) ? draft.dataSources : [];

    const existing = draft.dataSources.findIndex((entry) => entry?.name === name);

    const merged = {
      title: name,
      type: 'rest',
      params: {},
      ...(existing >= 0 ? draft.dataSources[existing] : {}),
      ...incoming,
    } as IDataSource;

    if (existing >= 0) {
      draft.dataSources[existing] = merged;
    } else {
      draft.dataSources.push(merged);
    }

    changed.add(name);

    return true;
  }

  private opDeleteDataSource(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
  ): boolean {
    const name = String(raw['name'] ?? '').trim();

    const at = (draft.dataSources ?? []).findIndex((entry) => entry?.name === name);

    if (at < 0) {
      this.fail(result, index, 'deleteDataSource', 'badCommand', `No data source named '${name}'.`);

      return false;
    }

    draft.dataSources!.splice(at, 1);

    changed.add(name);

    return true;
  }

  /**
   * Variables, triggers and rules are all named entries in a `settings` array, so they
   * share one upsert and one delete instead of three near identical copies.
   */
  private opUpsertSettingsEntry(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
    spec: { op: string; collection: string; payloadKey: string; idKey: string },
  ): boolean {
    const incoming = this.asRecord(raw[spec.payloadKey]);

    const id = String(incoming[spec.idKey] ?? '').trim();

    if (!id) {
      this.fail(
        result,
        index,
        spec.op,
        'badCommand',
        `${spec.op} needs \`${spec.payloadKey}.${spec.idKey}\`.`,
      );

      return false;
    }

    const settings = (draft.settings ?? {}) as Record<string, unknown>;

    const list = Array.isArray(settings[spec.collection])
      ? [...(settings[spec.collection] as Record<string, unknown>[])]
      : [];

    const actions = incoming['actions'];

    if (Array.isArray(actions)) {
      actions.forEach((action, actionIndex) => {
        const actionType = String((action as Record<string, unknown>)?.['type'] ?? '').trim();

        if (!actionType || NGX_VIEW_BUILDER_AI_AUTOMATION_ACTION_TYPES.includes(actionType)) {
          return;
        }

        const closest = this.closestMatch(
          actionType,
          NGX_VIEW_BUILDER_AI_AUTOMATION_ACTION_TYPES as string[],
        );

        result.warnings.push(
          `[${index}] ${spec.op}: actions[${actionIndex}] has unknown automation action '${actionType}'.` +
            (closest ? ` Did you mean '${closest}'?` : '') +
            ` Known: ${NGX_VIEW_BUILDER_AI_AUTOMATION_ACTION_TYPES.join(', ')}.`,
        );
      });
    }

    if (spec.collection === 'variables') {
      this.checkExpression(incoming['expression'], index, spec.op, result, `variable.expression`, id);
    }

    const at = list.findIndex((entry) => String(entry?.[spec.idKey] ?? '') === id);

    list[at >= 0 ? at : list.length] = at >= 0 ? { ...list[at], ...incoming } : incoming;

    draft.settings = { ...settings, [spec.collection]: list } as IStructure['settings'];

    changed.add(id);

    return true;
  }

  private opDeleteSettingsEntry(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
    spec: { op: string; collection: string; idKey: string },
  ): boolean {
    const id = String(raw[spec.idKey] ?? '').trim();

    const settings = (draft.settings ?? {}) as Record<string, unknown>;

    const list = Array.isArray(settings[spec.collection])
      ? [...(settings[spec.collection] as Record<string, unknown>[])]
      : [];

    const at = list.findIndex((entry) => String(entry?.[spec.idKey] ?? '') === id);

    if (at < 0) {
      this.fail(
        result,
        index,
        spec.op,
        'badCommand',
        `No ${spec.collection} entry with ${spec.idKey} '${id}'.`,
        {
          hint: `Known: ${list.map((entry) => entry?.[spec.idKey]).join(', ') || 'none'}`,
        },
      );

      return false;
    }

    list.splice(at, 1);

    draft.settings = { ...settings, [spec.collection]: list } as IStructure['settings'];

    changed.add(id);

    return true;
  }

  private opSetLocalization(
    draft: IStructure,
    raw: Record<string, unknown>,
    changed: Set<string>,
  ): boolean {
    const replace = raw['merge'] === false;

    const current = replace
      ? { defaultLanguage: 'en', languages: [] as string[], texts: {} }
      : {
          defaultLanguage: draft.localization?.defaultLanguage ?? 'en',
          languages: [...(draft.localization?.languages ?? [])],
          texts: { ...(draft.localization?.texts ?? {}) },
        };

    const defaultLanguage = String(raw['defaultLanguage'] ?? '').trim() || current.defaultLanguage;

    const languages = Array.isArray(raw['languages'])
      ? (raw['languages'] as string[]).map((entry) => String(entry).trim()).filter(Boolean)
      : current.languages;

    const incomingTexts = this.asRecord(raw['texts']) as Record<string, Record<string, string>>;

    const texts = { ...current.texts };

    Object.keys(incomingTexts).forEach((language) => {
      texts[language] = replace
        ? { ...incomingTexts[language] }
        : { ...(texts[language] ?? {}), ...incomingTexts[language] };
    });

    draft.localization = {
      defaultLanguage,
      languages: languages.length > 0 ? languages : [defaultLanguage],
      texts,
    };

    changed.add('localization');

    return true;
  }

  private opReplaceStructure(
    draft: IStructure,
    raw: Record<string, unknown>,
    index: number,
    result: INgxViewBuilderAiResult,
    changed: Set<string>,
  ): boolean {
    const incoming = raw['structure'] as IStructure | undefined;

    if (!incoming || typeof incoming !== 'object' || !Array.isArray(incoming.pages)) {
      this.fail(
        result,
        index,
        'replaceStructure',
        'invalidStructure',
        'replaceStructure needs a structure object with a `pages` array.',
      );

      return false;
    }

    const next = this.clone(incoming);

    draft.pages = next.pages;

    draft.elements = next.elements ?? {};

    draft.settings = next.settings ?? draft.settings;

    draft.header = next.header ?? draft.header;

    draft.dataSources = next.dataSources ?? draft.dataSources;

    draft.localization = next.localization ?? draft.localization;

    draft.schemaVersion = next.schemaVersion ?? draft.schemaVersion;

    changed.add('structure');

    return true;
  }

  private async runAction(
    command: INgxViewBuilderAiCommand,
    index: number,
    result: INgxViewBuilderAiResult,
    dryRun: boolean,
  ): Promise<void> {
    const raw = command as unknown as Record<string, unknown>;

    const op = String(raw['op'] ?? '');

    if (dryRun) {
      result.warnings.push(`dryRun skipped action '${op}'.`);

      return;
    }

    try {
      switch (op) {
        case 'switchTab': {
          const tab = String(raw['tab'] ?? '').trim();

          const knownTabs = [
            ...Object.values(HeaderTabEnum),
            ...this.builderTabRegistry.tabs().map((item) => item.id),
          ] as string[];

          if (!knownTabs.includes(tab)) {
            this.fail(result, index, op, 'badCommand', `Unknown tab '${tab}'.`, {
              hint: `Known tabs: ${knownTabs.join(', ')}`,
            });

            return;
          }

          this.ngxViewBuilderApiService.switchToTab(tab as HeaderTabEnum);

          return;
        }

        case 'focusElement': {
          const name = String(raw['name'] ?? '').trim();

          const model = this.ngxViewBuilderApiService.getElementModel(name);

          if (!model) {
            this.fail(result, index, op, 'unknownElement', `No element named '${name}'.`);

            return;
          }

          this.elementFocusService.setFocus(model);

          return;
        }

        case 'setData': {
          const data = this.asRecord(raw['data']);

          const api = this.ngxViewBuilderApiService;

          const structure = api.getStructure();

          const elements = (structure?.elements ?? {}) as Record<string, Record<string, unknown>>;

          const owned = new Set(Object.keys(elements));

          // Replace unless merge was asked for. What the data does not name is emptied
          // first, through the same pipeline as typing, so summaries and computed fields
          // follow. The store is never swapped wholesale: that skipped the value pipeline,
          // and took the library's own `__` state with it. Fields are emptied by writing
          // null rather than with clearElementValue, which in the builder preview leaves
          // the fields that depend on them alone.
          if (raw['merge'] !== true) {
            const emptied: string[] = [];

            const given = new Set(Object.keys(data));

            const rootOf = (path: string): string => path.split(/[.[]/)[0];

            const elementRoots = new Set<string>();

            owned.forEach((name) => {
              const path = api.getElementDataPath(name) ?? name;

              elementRoots.add(rootOf(path));

              // A computed field follows its inputs; emptying it would only leave it blank.
              const computed = String(elements[name]?.['expression'] ?? '').trim().length > 0;

              const value = api.getElementValue(path);

              if (!computed && !given.has(name) && !given.has(rootOf(path)) && value !== undefined && value !== null) {
                emptied.push(name);
              }
            });

            for (const name of emptied) {
              await api.setElementValue(name, null);
            }

            // Variables projected into the data are recomputed by the runtime, not set.
            const variableRoots = new Set(
              ((structure?.settings as Record<string, unknown> | undefined)?.['variables'] as Record<string, unknown>[] | undefined ?? [])
                .map((variable) => rootOf(String(variable?.['targetPath'] || variable?.['name'] || ''))),
            );

            Object.keys(api.getData()).forEach((key) => {
              if (!given.has(key) && !elementRoots.has(key) && !variableRoots.has(key)) {
                api.clearValue(key);
              }
            });
          }

          // Every value goes through the same pipeline as typing, so visibleIf, requireIf
          // and computed expressions re-evaluate.
          for (const key of Object.keys(data)) {
            if (owned.has(key)) {
              await api.setElementValue(key, data[key]);
            } else {
              await api.setValue(key, data[key]);
            }
          }

          return;
        }

        case 'setTheme': {
          const mode = String(raw['mode'] ?? '').trim();

          if (mode) {
            this.ngxViewBuilderApiService.setThemeMode(mode as NgxViewBuilderThemeMode);
          }

          if (raw['cssVariables'] !== undefined) {
            this.ngxViewBuilderApiService.setCssVariables(
              this.asRecord(raw['cssVariables']) as Record<string, string>,
            );
          }

          if (raw['customCss'] !== undefined) {
            this.ngxViewBuilderApiService.setCustomCss(raw['customCss'] as string | null);
          }

          if (Array.isArray(raw['customCssUrls'])) {
            this.ngxViewBuilderApiService.setCustomCssUrls(raw['customCssUrls'] as string[]);
          }

          if (raw['customTheme'] !== undefined) {
            this.ngxViewBuilderApiService.setCustomTheme(
              raw['customTheme'] as INgxViewBuilderCustomThemeDefinition | null,
            );
          }

          return;
        }

        case 'saveTemplate': {
          this.ngxViewBuilderApiService.saveTemplate(
            this.asRecord(raw['template']),
            String(raw['previousCode'] ?? '') || undefined,
          );

          return;
        }

        case 'deleteTemplate': {
          this.ngxViewBuilderApiService.deleteTemplate(String(raw['code'] ?? '').trim());

          return;
        }

        case 'saveSidebarGroup': {
          this.ngxViewBuilderApiService.saveSidebarGroup(
            this.asRecord(raw['group']) as never,
            String(raw['previousCode'] ?? '') || undefined,
          );

          return;
        }

        case 'deleteSidebarGroup': {
          this.ngxViewBuilderApiService.deleteSidebarGroup(String(raw['code'] ?? '').trim());

          return;
        }

        case 'setTableSettings': {
          this.ngxViewBuilderApiService.setTableSettings(
            String(raw['table'] ?? '').trim(),
            (raw['settings'] ?? []) as never,
          );

          return;
        }

        case 'setTableFilters': {
          this.ngxViewBuilderApiService.setTableFilters(
            String(raw['table'] ?? '').trim(),
            (raw['filters'] ?? []) as never,
          );

          return;
        }

        case 'setRuntimeVariableContext': {
          this.ngxViewBuilderApiService.setRuntimeVariableContext(
            this.asRecord(raw['values']),
            raw['merge'] !== false,
          );

          return;
        }

        case 'reloadDataSource': {
          await this.ngxViewBuilderApiService.reloadDataSource(String(raw['name'] ?? '').trim());

          return;
        }

        case 'undo':
        case 'redo': {
          const adapter = this.ngxViewBuilderApiService.getBuilderAdapter();

          const stepped = op === 'undo' ? adapter?.undo() : adapter?.redo();

          if (!stepped) {
            result.warnings.push(`[${index}] ${op}: nothing to ${op}.`);
          }

          return;
        }

        case 'setLanguage': {
          const language = String(raw['language'] ?? '').trim();

          if (!language) {
            this.fail(result, index, op, 'badCommand', 'setLanguage needs a `language`.');

            return;
          }

          this.ngxViewBuilderApiService.setLanguage(language);

          return;
        }

        case 'setUiTranslations': {
          const dictionaries = this.asRecord(raw['dictionaries']) as Record<
            string,
            Record<string, string>
          >;

          this.ngxViewBuilderApiService.setUiTranslations(dictionaries, raw['merge'] !== false);

          return;
        }

        case 'validate': {
          const structure = this.ngxViewBuilderApiService.getStructure();

          if (!structure) {
            this.fail(result, index, op, 'noStructure', 'No structure is loaded.');

            return;
          }

          const data =
            raw['data'] === undefined || raw['data'] === null
              ? this.ngxViewBuilderApiService.getData({ includeInternal: true })
              : this.asRecord(raw['data']);

          const validation = await this.ngxViewBuilderApiService.validateData(structure, data, {
            emitValidationEvent: false,
            includeHidden: Boolean(raw['includeHidden']),
            includeDisabled: Boolean(raw['includeDisabled']),
          });

          result.validation = [
            ...(result.validation ?? []),
            {
              isValid: validation.isValid,
              issues: (validation.issues ?? []) as INgxViewBuilderAiValidationIssue[],
            },
          ];

          return;
        }

        default:
          this.fail(result, index, op, 'unknownOp', `Unknown operation '${op}'.`);
      }
    } catch (error) {
      this.fail(
        result,
        index,
        op,
        'actionFailed',
        error instanceof Error ? error.message : `Action '${op}' failed.`,
      );
    }
  }

  /**
   * Where the definitions of a container's children live: the template of a dynamic or
   * object panel, the root `elements` map for everything else (and for page level).
   */
  private childDefinitions(draft: IStructure, parent: string): Record<string, IBaseElement> {
    draft.elements = draft.elements ?? {};
    const parentRef = parent ? this.resolveRef(draft, parent) : null;
    if (!parentRef) {
      return draft.elements;
    }
    const owner = parentRef.element as unknown as Record<string, unknown>;
    if (isTemplateContainerType(owner['type'])) {
      if (!owner['template'] || typeof owner['template'] !== 'object' || Array.isArray(owner['template'])) {
        owner['template'] = {};
      }
      return owner['template'] as Record<string, IBaseElement>;
    }
    // A plain container keeps its children wherever it is itself defined, which inside a
    // dynamic or object panel is that panel's template.
    return parentRef.map;
  }

  private resolveTargetRows(
    draft: IStructure,
    target: INgxViewBuilderAiTarget,
    index: number,
    op: string,
    result: INgxViewBuilderAiResult,
  ): IRow[] | null {
    const parent = String(target?.parent ?? '').trim();

    if (!parent) {
      const pages = Array.isArray(draft.pages) ? draft.pages : [];

      const pageName = String(target?.page ?? '').trim();

      const page = pageName ? pages.find((entry) => entry?.name === pageName) : pages[0];

      if (!page) {
        this.fail(
          result,
          index,
          op,
          'unknownPage',
          pageName ? `No page named '${pageName}'.` : 'The structure has no pages.',
          { hint: `Known pages: ${pages.map((entry) => entry?.name).join(', ')}` },
        );

        return null;
      }

      page.rows = Array.isArray(page.rows) ? page.rows : [];

      return page.rows;
    }

    const parentRef = this.resolveRef(draft, parent);

    if (!parentRef) {
      this.fail(result, index, op, 'unknownElement', `No element named '${parent}'.`, {
        hint: this.describeRef(draft, parent),
      });

      return null;
    }

    const parentType = String(parentRef.element.type ?? '');

    const kind = this.resolveContainerKind(parentType);

    if (!kind) {
      this.fail(
        result,
        index,
        op,
        'notAContainer',
        `'${parent}' is a '${parentType}' and cannot hold children.`,
        {
          hint: `Containers are: ${[...NGX_VIEW_BUILDER_AI_ROW_CONTAINERS, ...NGX_VIEW_BUILDER_AI_TAB_CONTAINERS].join(', ')}`,
        },
      );

      return null;
    }

    const location = this.findColumnInScope(parentRef.scope, parentRef.map, parentRef.name);

    if (!location) {
      this.fail(
        result,
        index,
        op,
        'unknownElement',
        `'${parent}' exists but is not placed in any page.`,
      );

      return null;
    }

    if (kind === 'rows') {
      location.column.rows = Array.isArray(location.column.rows) ? location.column.rows : [];

      return location.column.rows;
    }

    const tab = String(target?.tab ?? '').trim();

    location.column.tabRows =
      location.column.tabRows && typeof location.column.tabRows === 'object'
        ? location.column.tabRows
        : {};

    if (!tab) {
      const known = Object.keys(location.column.tabRows);

      this.fail(result, index, op, 'missingTab', `'${parent}' is a '${parentType}' and needs a \`tab\`.`, {
        hint: known.length > 0 ? `Known sections: ${known.join(', ')}` : 'Add a section to it first.',
      });

      return null;
    }

    location.column.tabRows[tab] = Array.isArray(location.column.tabRows[tab])
      ? location.column.tabRows[tab]
      : [];

    return location.column.tabRows[tab];
  }

  /**
   * Places a column either in a brand new row, or inside an existing one when the target
   * names a `row`. Side by side fields are the second case, and without it every element
   * would be stuck on its own line.
   */
  private insertColumn(
    rows: IRow[],
    column: IColumn,
    target: INgxViewBuilderAiTarget | null,
  ): void {
    const rowIndex = this.asIndex(target?.row);

    if (rowIndex !== null && rows[rowIndex]) {
      const existing = rows[rowIndex];

      existing.columns = Array.isArray(existing.columns) ? existing.columns : [];

      const columnIndex = this.asIndex(target?.column);

      if (columnIndex === null || columnIndex >= existing.columns.length) {
        existing.columns.push(column);
      } else {
        existing.columns.splice(Math.max(0, columnIndex), 0, column);
      }

      return;
    }

    const at = this.asIndex(target?.index);

    const row: IRow = { columns: [column] };

    if (at === null || at >= rows.length) {
      rows.push(row);

      return;
    }

    rows.splice(Math.max(0, at), 0, row);
  }

  private detachColumn(location: IColumnLocation): void {
    const row = location.rows[location.rowIndex];

    if (!row) {
      return;
    }

    row.columns.splice(location.columnIndex, 1);

    if (row.columns.length === 0) {
      location.rows.splice(location.rowIndex, 1);
    }
  }

  /**
   * Finds an element by reference. Top-level elements answer to their name. Children of a
   * dynamic or object panel only have to be unique inside that panel, so they answer to a
   * dotted path from the top (`billing.city`, `customer.address.city`); a bare name that is
   * not top-level but lives in exactly one panel is accepted as well.
   */
  private resolveRef(structure: IStructure, rawRef: unknown): IAiElementRef | null {
    const segments = String(rawRef ?? '')
      .trim()
      .split('.')
      .map((segment) => segment.trim())
      .filter(Boolean);

    if (segments.length === 0) {
      return null;
    }

    let map = (structure.elements ?? {}) as Record<string, IBaseElement>;
    let owner: IBaseElement | null = null;
    let scope: IRow[][] = (Array.isArray(structure.pages) ? structure.pages : []).map((page) => page?.rows ?? []);
    let path = '';

    for (let i = 0; i < segments.length; i += 1) {
      const segment = segments[i];
      const element = map[segment];

      if (!element) {
        if (segments.length === 1) {
          const candidates = this.templatePathsOf(structure, segment);

          return candidates.length === 1 ? this.resolveRef(structure, candidates[0]) : null;
        }

        return null;
      }

      path = path ? `${path}.${segment}` : segment;

      if (i === segments.length - 1) {
        return { map, name: segment, element, owner, scope, path };
      }

      const template = (element as Record<string, unknown>)['template'];

      if (!isTemplateContainerType(element.type) || !template || typeof template !== 'object') {
        return null;
      }

      const column = this.findColumnInScope(scope, map, segment);

      scope = column ? [column.column.rows ?? [], ...Object.values(column.column.tabRows ?? {})] : [];
      owner = element;
      map = template as Record<string, IBaseElement>;
    }

    return null;
  }

  /** Every dotted path under which a panel child named `name` exists, e.g. billing.city, shipping.city. */
  private templatePathsOf(structure: IStructure, name: string): string[] {
    const paths: string[] = [];

    const visit = (map: Record<string, IBaseElement>, prefix: string, depth: number): void => {
      if (depth > 8) {
        return;
      }

      Object.entries(map ?? {}).forEach(([key, element]) => {
        const template = (element as Record<string, unknown> | undefined)?.['template'];

        if (!element || !isTemplateContainerType(element.type) || !template || typeof template !== 'object') {
          return;
        }

        const containerPath = prefix ? `${prefix}.${key}` : key;
        const children = template as Record<string, IBaseElement>;

        if (children[name]) {
          paths.push(`${containerPath}.${name}`);
        }

        visit(children, containerPath, depth + 1);
      });
    };

    visit((structure.elements ?? {}) as Record<string, IBaseElement>, '', 0);

    return paths;
  }

  /** Where a reference would be looked for, and what matched, for a helpful error. */
  private describeRef(structure: IStructure, rawRef: unknown): string {
    const ref = String(rawRef ?? '').trim();
    const candidates = ref.includes('.') ? [] : this.templatePathsOf(structure, ref);

    if (candidates.length > 1) {
      return `'${ref}' exists in several panels; name one by its path: ${candidates.join(', ')}.`;
    }

    return this.suggestElement(structure, ref);
  }

  /**
   * The layout column of `name` among rows that belong to one definition map. The rows of a
   * dynamic or object panel are the panel's own scope, so the search does not go into them.
   */
  private findColumnInScope(
    scope: IRow[][],
    map: Record<string, IBaseElement>,
    name: string,
  ): IColumnLocation | null {
    const search = (rows: IRow[]): IColumnLocation | null => {
      if (!Array.isArray(rows)) {
        return null;
      }

      for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
        const columns = rows[rowIndex]?.columns ?? [];

        for (let columnIndex = 0; columnIndex < columns.length; columnIndex += 1) {
          const column = columns[columnIndex];

          if (column?.elementRef === name) {
            return { rows, rowIndex, columnIndex, column, pageName: '' };
          }

          if (isTemplateContainerType(map[column?.elementRef ?? '']?.type)) {
            continue;
          }

          const nested =
            search(column?.rows ?? []) ??
            Object.values(column?.tabRows ?? {}).reduce<IColumnLocation | null>(
              (hit, tabRows) => hit ?? search(tabRows ?? []),
              null,
            );

          if (nested) {
            return nested;
          }
        }
      }

      return null;
    };

    for (const rows of scope) {
      const found = search(rows);

      if (found) {
        return found;
      }
    }

    return null;
  }

  /** Element refs under `rows` that belong to the same definition map (not a panel's own). */
  private collectRefsInScope(rows: IRow[], map: Record<string, IBaseElement>, output: Set<string>): void {
    (Array.isArray(rows) ? rows : []).forEach((row) => {
      (row?.columns ?? []).forEach((column) => {
        const ref = String(column?.elementRef ?? '').trim();

        if (ref) {
          output.add(ref);
        }

        if (isTemplateContainerType(map[ref]?.type)) {
          return;
        }

        this.collectRefsInScope(column?.rows ?? [], map, output);

        Object.values(column?.tabRows ?? {}).forEach((tabRows) => {
          this.collectRefsInScope(tabRows ?? [], map, output);
        });
      });
    });
  }

  /** Renames refs in rows of one scope, in place, leaving panels' own rows alone. */
  private renameRefsInScope(rows: IRow[], map: Record<string, IBaseElement>, from: string, to: string): void {
    (Array.isArray(rows) ? rows : []).forEach((row) => {
      (row?.columns ?? []).forEach((column) => {
        if (column.elementRef === from) {
          column.elementRef = to;
        }

        if (isTemplateContainerType(map[column.elementRef]?.type)) {
          return;
        }

        this.renameRefsInScope(column.rows ?? [], map, from, to);

        Object.values(column.tabRows ?? {}).forEach((tabRows) => this.renameRefsInScope(tabRows ?? [], map, from, to));
      });
    });
  }

  /** The dotted path of the container holding `ref` (for placing a copy next to it), or null at page level. */
  private parentPathOf(_structure: IStructure, ref: IAiElementRef): string | null {
    const location = this.findColumnInScope(ref.scope, ref.map, ref.name);
    const ownerPath = ref.owner ? ref.path.slice(0, ref.path.length - ref.name.length - 1) : '';

    if (!location) {
      return ownerPath || null;
    }

    // A plain container in the same scope whose own rows hold the column is the direct parent.
    const direct = Object.keys(ref.map).find((key) => {
      if (key === ref.name) {
        return false;
      }

      const container = this.findColumnInScope(ref.scope, ref.map, key);

      return Boolean(container) &&
        [container!.column.rows ?? [], ...Object.values(container!.column.tabRows ?? {})].includes(location.rows);
    });

    if (direct) {
      return ownerPath ? `${ownerPath}.${direct}` : direct;
    }

    return ownerPath || null;
  }

  private findColumn(structure: IStructure, elementName: string): IColumnLocation | null {
    const pages = Array.isArray(structure.pages) ? structure.pages : [];

    for (const page of pages) {
      const found = this.findColumnInRows(page?.rows ?? [], elementName, page?.name ?? '');

      if (found) {
        return found;
      }
    }

    return null;
  }

  private findColumnInRows(
    rows: IRow[],
    elementName: string,
    pageName: string,
  ): IColumnLocation | null {
    if (!Array.isArray(rows)) {
      return null;
    }

    for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
      const columns = rows[rowIndex]?.columns ?? [];

      for (let columnIndex = 0; columnIndex < columns.length; columnIndex += 1) {
        const column = columns[columnIndex];

        if (column?.elementRef === elementName) {
          return { rows, rowIndex, columnIndex, column, pageName };
        }

        const nested = this.findColumnInRows(column?.rows ?? [], elementName, pageName);

        if (nested) {
          return nested;
        }

        const tabRows = column?.tabRows ?? {};

        for (const key of Object.keys(tabRows)) {
          const inTab = this.findColumnInRows(tabRows[key] ?? [], elementName, pageName);

          if (inTab) {
            return inTab;
          }
        }
      }
    }

    return null;
  }

  private resolveParentName(structure: IStructure, elementName: string): string | null {
    const pages = Array.isArray(structure.pages) ? structure.pages : [];

    for (const page of pages) {
      const found = this.findParentInRows(page?.rows ?? [], elementName, null);

      if (found !== undefined) {
        return found;
      }
    }

    return null;
  }

  private findParentInRows(
    rows: IRow[],
    elementName: string,
    parent: string | null,
  ): string | null | undefined {
    if (!Array.isArray(rows)) {
      return undefined;
    }

    for (const row of rows) {
      for (const column of row?.columns ?? []) {
        if (column?.elementRef === elementName) {
          return parent;
        }

        const nested = this.findParentInRows(column?.rows ?? [], elementName, column?.elementRef ?? null);

        if (nested !== undefined) {
          return nested;
        }

        const tabRows = column?.tabRows ?? {};

        for (const key of Object.keys(tabRows)) {
          const inTab = this.findParentInRows(
            tabRows[key] ?? [],
            elementName,
            column?.elementRef ?? null,
          );

          if (inTab !== undefined) {
            return inTab;
          }
        }
      }
    }

    return undefined;
  }

  private isDescendantOf(structure: IStructure, candidate: string, ancestor: string): boolean {
    const location = this.findColumn(structure, ancestor);

    if (!location) {
      return false;
    }

    const names = new Set<string>();

    this.collectRefs(location.column.rows ?? [], names);

    Object.values(location.column.tabRows ?? {}).forEach((rows) => {
      this.collectRefs(rows ?? [], names);
    });

    return candidate === ancestor || names.has(candidate);
  }

  private collectRefs(rows: IRow[], output: Set<string>): void {
    if (!Array.isArray(rows)) {
      return;
    }

    rows.forEach((row) => {
      (row?.columns ?? []).forEach((column) => {
        const ref = String(column?.elementRef ?? '').trim();

        if (ref) {
          output.add(ref);
        }

        this.collectRefs(column?.rows ?? [], output);

        Object.values(column?.tabRows ?? {}).forEach((tabRows) => {
          this.collectRefs(tabRows ?? [], output);
        });
      });
    });
  }

  private remapRows(rows: IRow[], renameMap: Record<string, string>): IRow[] {
    if (!Array.isArray(rows)) {
      return [];
    }

    return rows.map((row) => ({
      ...row,
      columns: (row?.columns ?? []).map((column) => {
        const next: IColumn = {
          ...column,
          elementRef: renameMap[column?.elementRef ?? ''] ?? column?.elementRef,
        };

        if (Array.isArray(column?.rows)) {
          next.rows = this.remapRows(column.rows, renameMap);
        }

        if (column?.tabRows && typeof column.tabRows === 'object') {
          next.tabRows = Object.keys(column.tabRows).reduce<Record<string, IRow[]>>((acc, key) => {
            acc[key] = this.remapRows(column.tabRows![key] ?? [], renameMap);

            return acc;
          }, {});
        }

        return next;
      }),
    }));
  }

  private renameDeep(structure: IStructure, oldName: string, newName: string): void {
    const element = structure.elements[oldName];

    if (!element) {
      return;
    }

    const next: Record<string, IBaseElement> = {};

    Object.keys(structure.elements).forEach((key) => {
      if (key === oldName) {
        next[newName] = { ...structure.elements[key], name: newName };

        return;
      }

      next[key] = structure.elements[key];
    });

    structure.elements = next;

    const renameMap = { [oldName]: newName };

    // Only the top-level scope: a panel's own rows name its own children.
    (structure.pages ?? []).forEach((page) =>
      this.renameRefsInScope(page?.rows ?? [], structure.elements as Record<string, IBaseElement>, oldName, newName),
    );

    Object.keys(structure.elements).forEach((key) => {
      this.replaceNamesDeep(structure.elements[key] as unknown as Record<string, unknown>, renameMap);
    });

    structure.elements[newName].name = newName;
  }

  /**
   * Rewrites name references buried in expressions, bindings and nested templates. Names
   * are matched on word boundaries so `email` does not corrupt `emailConfirm`.
   */
  private replaceNamesDeep(node: unknown, renameMap: Record<string, string>): void {
    const entries = Object.entries(renameMap).filter(([from, to]) => from && to && from !== to);

    if (entries.length === 0 || !node || typeof node !== 'object') {
      return;
    }

    const visit = (value: unknown): unknown => {
      if (typeof value === 'string') {
        return entries.reduce(
          (acc, [from, to]) => acc.replace(new RegExp(`\\b${this.escapeRegExp(from)}\\b`, 'g'), to),
          value,
        );
      }

      if (Array.isArray(value)) {
        return value.map((entry) => visit(entry));
      }

      if (value && typeof value === 'object') {
        const record = value as Record<string, unknown>;

        Object.keys(record).forEach((key) => {
          record[key] = visit(record[key]);
        });

        return record;
      }

      return value;
    };

    const record = node as Record<string, unknown>;

    Object.keys(record).forEach((key) => {
      if (key === 'name') {
        return;
      }

      record[key] = visit(record[key]);
    });
  }

  private buildTree(structure: IStructure): INgxViewBuilderAiTree {
    const referenced = new Set<string>();

    const pages = (Array.isArray(structure.pages) ? structure.pages : []).map((page, index) => ({
      name: String(page?.name ?? ''),
      index,
      children: this.buildNodes(structure, page?.rows ?? [], referenced, undefined, (structure.elements ?? {}) as Record<string, IBaseElement>, ''),
    }));

    // A page carries its own element entry holding its properties, and no column ever
    // references it, so it is not an orphan.
    const pageNames = new Set(pages.map((page) => page.name));

    const orphans = Object.keys(structure.elements ?? {}).filter(
      (name) => !referenced.has(name) && !pageNames.has(name),
    );

    return {
      pages,
      orphans,
      elementCount: Object.keys(structure.elements ?? {}).length,
    };
  }

  /**
   * `map` is where the definitions of these rows live; `prefix` is the dotted path of the
   * dynamic or object panel they belong to, '' at the top. Children of such a panel carry
   * their `path`, which is how every command addresses them.
   */
  private buildNodes(
    structure: IStructure,
    rows: IRow[],
    referenced: Set<string>,
    tab: string | undefined,
    map: Record<string, IBaseElement>,
    prefix: string,
  ): INgxViewBuilderAiTreeNode[] {
    const nodes: INgxViewBuilderAiTreeNode[] = [];

    (Array.isArray(rows) ? rows : []).forEach((row) => {
      (row?.columns ?? []).forEach((column) => {
        const name = String(column?.elementRef ?? '').trim();

        if (!name) {
          return;
        }

        if (!prefix) {
          referenced.add(name);
        }

        const element = map?.[name];

        const node: INgxViewBuilderAiTreeNode = {
          name,
          type: String(element?.type ?? 'unknown'),
        };

        if (prefix) {
          node.path = `${prefix}.${name}`;
        }

        const template = (element as Record<string, unknown> | undefined)?.['template'];
        const ownsChildren = isTemplateContainerType(element?.type) && template && typeof template === 'object';
        const childMap = ownsChildren ? (template as Record<string, IBaseElement>) : map;
        const childPrefix = ownsChildren ? (prefix ? `${prefix}.${name}` : name) : prefix;

        const label = String(element?.label ?? '').trim();

        if (label && label !== name) {
          node.label = label;
        }

        if (tab) {
          node.tab = tab;
        }

        const children = this.buildNodes(structure, column?.rows ?? [], referenced, undefined, childMap, childPrefix);

        Object.keys(column?.tabRows ?? {}).forEach((key) => {
          children.push(...this.buildNodes(structure, column!.tabRows![key] ?? [], referenced, key, childMap, childPrefix));
        });

        if (children.length > 0) {
          node.children = children;
        }

        nodes.push(node);
      });
    });

    return nodes;
  }

  private describeProperties(
    properties: Record<string, PropertyModel> | null | undefined,
  ): INgxViewBuilderAiPropertyDescriptor[] {
    if (!properties || typeof properties !== 'object') {
      return [];
    }

    return Object.keys(properties)
      .filter((key) => !properties[key]?.hidden)
      .map((key) => {
        const property = properties[key];

        const descriptor: INgxViewBuilderAiPropertyDescriptor = {
          key,
          type: String(property?.type ?? 'unknown'),
        };

        if (property?.label) {
          descriptor.label = property.label;
        }

        if (property?.category) {
          descriptor.category = property.category;
        }

        if (property?.hint) {
          descriptor.hint = property.hint;
        }

        if (property?.value !== undefined) {
          descriptor.default = property.value;
        }

        if (Array.isArray(property?.choices) && property.choices.length > 0) {
          descriptor.choices = property.choices.map((choice) => ({
            label: String((choice as { label?: unknown })?.label ?? ''),
            value: (choice as { value?: unknown })?.value,
          }));
        }

        return descriptor;
      });
  }

  private resolveContainerKind(type: string): 'rows' | 'tabRows' | null {
    if (NGX_VIEW_BUILDER_AI_TAB_CONTAINERS.includes(type)) {
      return 'tabRows';
    }

    if (NGX_VIEW_BUILDER_AI_ROW_CONTAINERS.includes(type)) {
      return 'rows';
    }

    return null;
  }

  private isKnownType(type: string): boolean {
    const adapter = this.ngxViewBuilderApiService.getBuilderAdapter();

    if (!adapter) {
      return false;
    }

    return (adapter.getRegisteredElements() ?? []).some((entry) => entry?.type === type);
  }

  private suggestType(type: string): string {
    const adapter = this.ngxViewBuilderApiService.getBuilderAdapter();

    const types = (adapter?.getRegisteredElements() ?? []).map((entry) => String(entry?.type ?? ''));

    const closest = this.closestMatch(type, types);

    return closest
      ? `Did you mean '${closest}'? Call describeElementTypes() for the full list.`
      : 'Call describeElementTypes() for the available types.';
  }

  private suggestElement(structure: IStructure, name: string): string {
    const names = Object.keys(structure.elements ?? {});

    const closest = this.closestMatch(name, names);

    return closest
      ? `Did you mean '${closest}'? Call getTree() to see what exists.`
      : 'Call getTree() to see what exists.';
  }

  private warnUnknownProperties(
    type: string,
    properties: Record<string, unknown>,
    index: number,
    op: string,
    result: INgxViewBuilderAiResult,
    path = '',
    extraKnown: string[] = [],
  ): void {
    const adapter = this.ngxViewBuilderApiService.getBuilderAdapter();

    if (!adapter || !type) {
      return;
    }

    const registered = Object.keys(adapter.getElementProperties(type) ?? {});

    if (registered.length === 0) {
      return;
    }

    const known = [...registered, ...RUNTIME_ONLY_ELEMENT_KEYS, ...extraKnown];

    // The element body is an open record, so an unrecognised key is suspicious rather
    // than wrong. Reporting it as a warning keeps legitimate custom fields working.
    Object.keys(properties).forEach((key) => {
      if (known.includes(key) || key === 'name' || key === 'type' || key === 'label') {
        return;
      }

      const closest = this.closestMatch(key, known);

      result.warnings.push(
        `[${index}] ${op}: '${type}' has no registered property '${path ? `${path}.${key}` : key}'.` +
          (closest ? ` Did you mean '${closest}'?` : ''),
      );
    });
  }

  /**
   * Checks the inside of the few properties whose value is itself structured. Property
   * names alone are not enough: `validators: [{ type: 'expression' }]` is a perfectly
   * spelled property carrying a shape the runtime silently ignores, which is the worst
   * kind of failure because the command still reports success.
   */
  /**
   * Custom markup is the expensive way to build anything the palette already covers: it
   * carries no options, no validation and no events, so it has to be rebuilt by hand
   * later. These stay warnings, because a caller who was explicitly asked for custom
   * markup is right to ignore them.
   */
  private warnPreferRegisteredElements(
    type: string,
    body: Record<string, unknown>,
    index: number,
    op: string,
    result: INgxViewBuilderAiResult,
    prefix: string,
  ): void {
    if (type === 'customHtml') {
      result.warnings.push(
        `[${index}] ${op}: ${prefix}customHtml renders raw markup, with no options, validation or events. ` +
          'Call describeElementTypes() and use the element that already does this, unless custom markup was asked for.',
      );
    }

    const columns = body['columnsConfig'];

    if (!Array.isArray(columns)) {
      return;
    }

    columns.forEach((entry, columnIndex) => {
      const column = entry as Record<string, unknown>;

      if (!column || typeof column !== 'object') {
        return;
      }

      const usesTemplate = String(column['templateName'] ?? '').trim().length > 0;

      const columnType = String(column['type'] ?? '').trim();

      if (usesTemplate && columnType !== 'element') {
        result.warnings.push(
          `[${index}] ${op}: ${prefix}columnsConfig[${columnIndex}] renders through a template. ` +
            'A status, badge, toggle or checkbox column is better as type "element" with the matching ' +
            'elementType, such as "badge", so it keeps its options and events.',
        );
      }
    });
  }

  private validatePropertyValues(
    type: string,
    body: Record<string, unknown>,
    index: number,
    op: string,
    result: INgxViewBuilderAiResult,
    path = '',
    owner = String(body['name'] ?? ''),
  ): void {
    const prefix = path ? `${path}.` : '';

    this.warnPreferRegisteredElements(type, body, index, op, result, prefix);

    EXPRESSION_KEYS.forEach((key) => {
      this.checkExpression(body[key], index, op, result, `${prefix}${key}`, owner);
    });

    // An unknown icon name draws a question mark, which reads as a broken view.
    ['icon', 'iconName'].forEach((key) => {
      const value = body[key];
      if (typeof value === 'string' && value.trim() && !this.iconSvgService.isKnownIcon(value)) {
        result.warnings.push(
          `[${index}] ${op}: ${owner ? `'${owner}' ` : ''}${prefix}${key} "${value.trim()}" is not an icon this builder has, so a question mark is drawn. ` +
            'Use a name from help().icons (registered by the application, or built in) or SVG markup.',
        );
      }
    });

    if (Array.isArray(body['validators'])) {
      (body['validators'] as Record<string, unknown>[]).forEach((validator, validatorIndex) => {
        this.checkExpression(
          validator?.['expression'],
          index,
          op,
          result,
          `${prefix}validators[${validatorIndex}].expression`,
          owner,
        );
      });
    }

    const options = body['options'];

    if (options !== undefined) {
      if (!Array.isArray(options)) {
        result.warnings.push(`[${index}] ${op}: ${prefix}options must be an array.`);
      } else {
        options.forEach((option, optionIndex) => {
          const entry = option as Record<string, unknown>;

          if (!entry || typeof entry !== 'object' || entry['value'] === undefined) {
            result.warnings.push(
              `[${index}] ${op}: ${prefix}options[${optionIndex}] needs a \`value\`, and normally a \`label\`.`,
            );
          }
        });
      }
    }

    const validators = body['validators'];

    if (validators !== undefined) {
      if (!Array.isArray(validators)) {
        result.warnings.push(`[${index}] ${op}: ${prefix}validators must be an array.`);
      } else {
        validators.forEach((validator, validatorIndex) => {
          const entry = (validator ?? {}) as Record<string, unknown>;

          const validatorType = String(entry['type'] ?? '')
            .trim()
            .toLowerCase();

          const where = `${prefix}validators[${validatorIndex}]`;

          if (!validatorType) {
            result.warnings.push(`[${index}] ${op}: ${where} needs a \`type\`.`);

            return;
          }

          if (!NGX_VIEW_BUILDER_AI_VALIDATOR_TYPES.includes(validatorType)) {
            const closest = this.closestMatch(
              validatorType,
              NGX_VIEW_BUILDER_AI_VALIDATOR_TYPES as string[],
            );

            result.warnings.push(
              `[${index}] ${op}: ${where} has unknown type '${entry['type']}'.` +
                (closest ? ` Did you mean '${closest}'?` : '') +
                ` Known: ${NGX_VIEW_BUILDER_AI_VALIDATOR_TYPES.join(', ')}.`,
            );

            return;
          }

          if (validatorType === 'custom' && !String(entry['condition'] ?? '').trim()) {
            result.warnings.push(
              `[${index}] ${op}: ${where} is a custom validator and needs a \`condition\` expression that is true when the value is invalid.`,
            );
          }
        });
      }
    }

    const events = body['events'];

    if (events !== undefined) {
      if (!Array.isArray(events)) {
        result.warnings.push(`[${index}] ${op}: ${prefix}events must be an array.`);
      } else {
        events.forEach((action, actionIndex) => {
          const entry = (action ?? {}) as Record<string, unknown>;

          const actionType = String(entry['type'] ?? '').trim();

          const where = `${prefix}events[${actionIndex}]`;

          if (!actionType) {
            result.warnings.push(`[${index}] ${op}: ${where} needs a \`type\`.`);

            return;
          }

          if (!NGX_VIEW_BUILDER_AI_ACTION_TYPES.includes(actionType)) {
            const closest = this.closestMatch(
              actionType,
              NGX_VIEW_BUILDER_AI_ACTION_TYPES as string[],
            );

            result.warnings.push(
              `[${index}] ${op}: ${where} has unknown action type '${actionType}'.` +
                (closest ? ` Did you mean '${closest}'?` : '') +
                ` Known: ${NGX_VIEW_BUILDER_AI_ACTION_TYPES.join(', ')}.`,
            );
          }
        });
      }
    }

    this.validateNestedElements(type, body, index, op, result, prefix);
  }

  /**
   * `dynamicTable.columns` and `dynamicPanel.template` hold whole elements inside another
   * element's body, and nothing else on the way in looks at them. Validating them here is
   * what stops an agent from quietly building a table of unknown column types.
   */
  private validateNestedElements(
    type: string,
    body: Record<string, unknown>,
    index: number,
    op: string,
    result: INgxViewBuilderAiResult,
    prefix: string,
  ): void {
    const columns = body['columns'];

    if (Array.isArray(columns)) {
      // A column is an element plus the column's own settings (totals, header group, ...).
      const columnKeys = Object.keys(
        this.ngxViewBuilderApiService.getBuilderAdapter()?.getTableColumnProperties?.() ?? {},
      );

      columns.forEach((column, columnIndex) => {
        this.validateNestedElement(
          column,
          index,
          op,
          result,
          `${prefix}columns[${columnIndex}]`,
          columnKeys,
        );
      });
    }

    const template = body['template'];

    if (template && typeof template === 'object' && !Array.isArray(template)) {
      Object.keys(template as Record<string, unknown>).forEach((key) => {
        this.validateNestedElement(
          (template as Record<string, unknown>)[key],
          index,
          op,
          result,
          `${prefix}template.${key}`,
        );
      });
    }
  }

  private validateNestedElement(
    candidate: unknown,
    index: number,
    op: string,
    result: INgxViewBuilderAiResult,
    where: string,
    extraKnown: string[] = [],
  ): void {
    const entry = (candidate ?? {}) as Record<string, unknown>;

    if (!entry || typeof entry !== 'object') {
      result.warnings.push(`[${index}] ${op}: ${where} is not an element object.`);

      return;
    }

    const nestedType = String(entry['type'] ?? '').trim();

    if (!nestedType) {
      // Table columns may be plain data columns rather than embedded elements.
      return;
    }

    if (!this.isKnownType(nestedType)) {
      result.warnings.push(
        `[${index}] ${op}: ${where} has unknown element type '${nestedType}'. ${this.suggestType(nestedType)}`,
      );

      return;
    }

    if (!String(entry['name'] ?? '').trim()) {
      result.warnings.push(`[${index}] ${op}: ${where} needs a \`name\`.`);
    }

    this.warnUnknownProperties(nestedType, entry, index, op, result, where, extraKnown);

    this.validatePropertyValues(nestedType, entry, index, op, result, where);
  }

  private closestMatch(value: string, candidates: string[]): string | null {
    const needle = value.toLowerCase();

    let best: string | null = null;

    let bestScore = Number.POSITIVE_INFINITY;

    candidates.forEach((candidate) => {
      const score = this.editDistance(needle, candidate.toLowerCase());

      if (score < bestScore) {
        bestScore = score;

        best = candidate;
      }
    });

    const threshold = Math.max(2, Math.floor(needle.length / 2));

    return bestScore <= threshold ? best : null;
  }

  private editDistance(a: string, b: string): number {
    if (a === b) {
      return 0;
    }

    const rows = a.length + 1;

    const cols = b.length + 1;

    let previous = Array.from({ length: cols }, (_, i) => i);

    for (let i = 1; i < rows; i += 1) {
      const current = [i];

      for (let j = 1; j < cols; j += 1) {
        current[j] = Math.min(
          previous[j] + 1,
          current[j - 1] + 1,
          previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
        );
      }

      previous = current;
    }

    return previous[cols - 1];
  }

  private nextElementName(structure: IStructure): string {
    return this.nextFreeName(new Set(Object.keys(structure.elements ?? {})));
  }

  private nextFreeName(reserved: Set<string>): string {
    let counter = 1;

    while (reserved.has(`el${counter}`)) {
      counter += 1;
    }

    return `el${counter}`;
  }

  private isValidName(name: string): boolean {
    return /^[A-Za-z][A-Za-z0-9_]*$/.test(name);
  }

  private asRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? ({ ...(value as Record<string, unknown>) } as Record<string, unknown>)
      : {};
  }

  private asIndex(value: unknown): number | null {
    const parsed = Number(value);

    return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : null;
  }

  /**
   * Refuses an expression that can only ever evaluate to null. The runtime swallows the
   * failure, so without this the batch would report success and the field stay empty.
   */
  private checkExpression(
    value: unknown,
    index: number,
    op: string,
    result: INgxViewBuilderAiResult,
    path: string,
    owner: string,
  ): void {
    if (typeof value !== 'string') {
      return;
    }

    const match = value.match(OBJECT_LITERAL_IN_EXPRESSION);

    if (!match) {
      return;
    }

    const at = match.index ?? 0;

    this.fail(
      result,
      index,
      op,
      'badExpression',
      `${owner ? `'${owner}' ` : ''}${path}: an object literal at character ${at + 1} ` +
        `(\`${value.slice(at, at + 24)}${value.length > at + 24 ? '…' : ''}\`). In an expression, braces read a field: ` +
        '`{name}` is the value of the field called name, so this evaluates to null.',
      {
        path,
        hint: "Build objects with obj(): [obj('label', 'A', 'value', 1)] instead of [{label: 'A', value: 1}].",
      },
    );
  }

  private escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  private clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value ?? null)) as T;
  }

  private fail(
    result: INgxViewBuilderAiResult,
    index: number,
    op: string,
    code: NgxViewBuilderAiErrorCode,
    message: string,
    extra?: { path?: string; hint?: string },
  ): void {
    const error: INgxViewBuilderAiError = { index, op, code, message };

    if (extra?.path) {
      error.path = extra.path;
    }

    if (extra?.hint) {
      error.hint = extra.hint;
    }

    result.errors.push(error);
  }

  private isActionOp(op: string): boolean {
    if (!this.actionOps) {
      this.actionOps = new Set(
        this.describeCommands()
          .filter((entry) => entry.kind === 'action')
          .map((entry) => String(entry.op)),
      );
    }

    return this.actionOps.has(op);
  }

  private describeCommands(): INgxViewBuilderAiCommandDoc[] {
    return [
      {
        op: 'addElement',
        kind: 'mutation',
        summary: 'Creates an element and places it in the layout.',
        params: {
          type: 'required, see describeElementTypes()',
          name: 'optional, makes the command idempotent',
          label: 'optional',
          properties: 'optional element body',
          parent: 'optional container element name, omit for page level',
          page: 'optional page name, defaults to the first page',
          tab: 'required when parent is a tab style container',
          index: 'optional row position',
        },
        example: {
          op: 'addElement',
          type: 'text',
          parent: 'panel1',
          properties: { label: 'Email', required: true },
        },
      },
      {
        op: 'insertJson',
        kind: 'mutation',
        summary: 'Inserts a whole subtree: elements keyed by name, plus its nested layout.',
        params: {
          root: 'required, which key in `elements` is the top of the subtree',
          elements: 'required map of name to element body',
          rows: 'optional nested layout under the root',
          tabRows: 'optional nested layout per section',
          rename: 'default true, renames colliding names',
        },
        example: {
          op: 'insertJson',
          root: 'card',
          elements: {
            card: { type: 'panel', label: 'Address' },
            city: { type: 'text', label: 'City' },
          },
          rows: [{ columns: [{ elementRef: 'city' }] }],
        },
      },
      {
        op: 'upsertTemplate',
        kind: 'mutation',
        summary:
          'Creates or replaces a library template. Needs the templates feature pack. Lands in the draft, so a useTemplate in the same batch can already reference it.',
        params: {
          name: 'required, the name useTemplate references',
          content: 'required markup, field slots written as row[0], row[1]',
          css: 'optional, scoped to the template',
          title: 'optional',
          description: 'optional',
          tags: 'optional string list',
        },
        example: {
          op: 'upsertTemplate',
          name: 'person card',
          content: '<div class="nvb-person"><b>{{row[0]}}</b><span>{{row[1]}}</span></div>',
          css: '.person { display: grid; gap: 4px; }',
        },
      },
      {
        op: 'useTemplate',
        kind: 'mutation',
        summary:
          'Points an element at a library template and maps its slots. Resolves the reference property for the element type, so cardTemplateName and friends do not have to be set by hand.',
        params: {
          name: 'required element name',
          template: 'required template name, empty clears the binding',
          fieldMap: 'optional slot to data path, e.g. { "0": "firstName" }',
          column: 'optional table column, binds that column instead of the element',
          property: 'optional explicit *TemplateName key, for a type with several slots',
        },
        example: {
          op: 'useTemplate',
          name: 'peopleGrid',
          template: 'person card',
          fieldMap: { '0': 'fullName', '1': 'email' },
        },
      },
      {
        op: 'updateElement',
        kind: 'mutation',
        summary: 'Patches an element body.',
        params: { name: 'required', properties: 'required', merge: 'default true' },
        example: { op: 'updateElement', name: 'el3', properties: { label: 'Full name' } },
      },
      {
        op: 'deleteElement',
        kind: 'mutation',
        summary: 'Removes an element, its layout slot and everything nested under it.',
        params: { name: 'required' },
        example: { op: 'deleteElement', name: 'el3' },
      },
      {
        op: 'moveElement',
        kind: 'mutation',
        summary: 'Moves an element, keeping its children, to another parent or position.',
        params: { name: 'required', parent: 'optional', page: 'optional', tab: 'optional', index: 'optional' },
        example: { op: 'moveElement', name: 'el3', parent: 'panel1', index: 0 },
      },
      {
        op: 'renameElement',
        kind: 'mutation',
        summary: 'Renames an element and rewrites every reference to it.',
        params: { name: 'required', newName: 'required' },
        example: { op: 'renameElement', name: 'el3', newName: 'customerEmail' },
      },
      {
        op: 'duplicateElement',
        kind: 'mutation',
        summary: 'Copies an element with its subtree.',
        params: { name: 'required', newName: 'optional', parent: 'optional', index: 'optional' },
        example: { op: 'duplicateElement', name: 'panel1' },
      },
      {
        op: 'addRow',
        kind: 'mutation',
        summary: 'Adds an empty row, so later commands can drop several elements into it.',
        params: { parent: 'optional', page: 'optional', tab: 'optional', index: 'optional' },
        example: { op: 'addRow', parent: 'panel1' },
      },
      {
        op: 'deleteRow',
        kind: 'mutation',
        summary: 'Removes a row. Refuses a non empty row unless force is true.',
        params: { row: 'required row index', parent: 'optional', force: 'default false' },
        example: { op: 'deleteRow', parent: 'panel1', row: 2 },
      },
      {
        op: 'updatePage',
        kind: 'mutation',
        summary: 'Patches page properties such as label, status, readOnly and disabled.',
        params: { name: 'required', properties: 'required' },
        example: { op: 'updatePage', name: 'Step 1', properties: { readOnly: true } },
      },
      {
        op: 'upsertFragment',
        kind: 'mutation',
        summary: 'Creates or updates a reusable fragment in settings.fragments, by id.',
        params: { fragment: 'required, needs an `id`' },
        example: { op: 'upsertFragment', fragment: { id: 'addressBlock' } },
      },
      {
        op: 'deleteFragment',
        kind: 'mutation',
        summary: 'Removes a fragment.',
        params: { id: 'required' },
        example: { op: 'deleteFragment', id: 'addressBlock' },
      },
      {
        op: 'setProcess',
        kind: 'mutation',
        summary: 'Sets the process definition in settings.process, or removes it with null.',
        params: { process: 'required, null removes it', merge: 'default true' },
        example: { op: 'setProcess', process: { steps: [] } },
      },
      {
        op: 'addPage',
        kind: 'mutation',
        summary: 'Adds an empty page.',
        params: { name: 'required', index: 'optional' },
        example: { op: 'addPage', name: 'Step 2' },
      },
      {
        op: 'deletePage',
        kind: 'mutation',
        summary: 'Removes a page and every element on it.',
        params: { name: 'required' },
        example: { op: 'deletePage', name: 'Step 2' },
      },
      {
        op: 'renamePage',
        kind: 'mutation',
        summary: 'Renames a page.',
        params: { name: 'required', newName: 'required' },
        example: { op: 'renamePage', name: 'Page 1', newName: 'Details' },
      },
      {
        op: 'setSettings',
        kind: 'mutation',
        summary: 'Patches structure settings.',
        params: { settings: 'required', merge: 'default true' },
        example: { op: 'setSettings', settings: { width: '960px' } },
      },
      {
        op: 'setHeader',
        kind: 'mutation',
        summary: 'Patches the view header, or removes it with null.',
        params: { header: 'required, null removes it', merge: 'default true' },
        example: { op: 'setHeader', header: { label: 'Registration', showTitle: true } },
      },
      {
        op: 'upsertDataSource',
        kind: 'mutation',
        summary: 'Creates or updates a data source by name.',
        params: { dataSource: 'required, needs a `name`' },
        example: {
          op: 'upsertDataSource',
          dataSource: { name: 'countries', type: 'rest', params: { url: '/api/countries' } },
        },
      },
      {
        op: 'deleteDataSource',
        kind: 'mutation',
        summary: 'Removes a data source.',
        params: { name: 'required' },
        example: { op: 'deleteDataSource', name: 'countries' },
      },
      {
        op: 'replaceStructure',
        kind: 'mutation',
        summary: 'Replaces the whole view JSON.',
        params: { structure: 'required' },
        example: { op: 'replaceStructure', structure: { settings: {}, pages: [], elements: {} } },
      },
      {
        op: 'switchTab',
        kind: 'action',
        summary: 'Moves the builder to another tab, preview included.',
        params: { tab: `one of ${Object.values(HeaderTabEnum).join(', ')}` },
        example: { op: 'switchTab', tab: 'preview' },
      },
      {
        op: 'focusElement',
        kind: 'action',
        summary: 'Selects an element so its properties open in the sidebar.',
        params: { name: 'required' },
        example: { op: 'focusElement', name: 'el3' },
      },
      {
        op: 'setData',
        kind: 'action',
        summary:
          'Replaces the working data the preview renders with: every value the data does not name is cleared, the way a person emptying the field would. Pass merge: true to change only the keys given.',
        params: { data: 'required', merge: 'optional, true keeps every value the data does not name' },
        example: { op: 'setData', data: { customerEmail: 'a@b.lt' } },
      },
      {
        op: 'upsertVariable',
        kind: 'mutation',
        summary:
          'Creates or updates a runtime variable in settings.variables, by name. sourceType picks constant, expression or dataSource.',
        params: { variable: 'required, needs a `name`' },
        example: {
          op: 'upsertVariable',
          variable: {
            name: 'isAdult',
            sourceType: 'expression',
            expression: '{age} >= 18',
            includeInDataJson: true,
          },
        },
      },
      {
        op: 'deleteVariable',
        kind: 'mutation',
        summary: 'Removes a runtime variable.',
        params: { name: 'required' },
        example: { op: 'deleteVariable', name: 'isAdult' },
      },
      {
        op: 'upsertTrigger',
        kind: 'mutation',
        summary: 'Creates or updates a trigger in settings.triggers, by id.',
        params: { trigger: 'required, needs an `id`' },
        example: {
          op: 'upsertTrigger',
          trigger: { id: 'onLoad', event: 'init', actions: [] },
        },
      },
      {
        op: 'deleteTrigger',
        kind: 'mutation',
        summary: 'Removes a trigger.',
        params: { id: 'required' },
        example: { op: 'deleteTrigger', id: 'onLoad' },
      },
      {
        op: 'upsertRule',
        kind: 'mutation',
        summary: 'Creates or updates a rule in settings.rules, by id.',
        params: { rule: 'required, needs an `id`' },
        example: {
          op: 'upsertRule',
          rule: { id: 'adultOnly', condition: '{age} >= 18', actions: [] },
        },
      },
      {
        op: 'deleteRule',
        kind: 'mutation',
        summary: 'Removes a rule.',
        params: { id: 'required' },
        example: { op: 'deleteRule', id: 'adultOnly' },
      },
      {
        op: 'setLocalization',
        kind: 'mutation',
        summary:
          'Sets content translations. Keys are structure paths; the structure itself holds the default language.',
        params: {
          defaultLanguage: 'optional',
          languages: 'optional list of supported languages',
          texts: 'language then structure path, e.g. elements.firstName.label',
          merge: 'default true',
        },
        example: {
          op: 'setLocalization',
          defaultLanguage: 'en',
          languages: ['en', 'de'],
          texts: { de: { 'elements.firstName.label': 'Vorname' } },
        },
      },
      {
        op: 'setLanguage',
        kind: 'action',
        summary: 'Switches the active language, which re-applies content translations.',
        params: { language: 'required, e.g. "de"' },
        example: { op: 'setLanguage', language: 'de' },
      },
      {
        op: 'setUiTranslations',
        kind: 'action',
        summary: 'Overrides built-in control text such as select placeholders, per language.',
        params: { dictionaries: 'required, language then key', merge: 'default true' },
        example: {
          op: 'setUiTranslations',
          dictionaries: { en: { 'select.placeholder': 'Select' } },
        },
      },
      {
        op: 'setTheme',
        kind: 'action',
        summary: 'Sets theme mode, CSS variables, custom CSS, stylesheet urls or a custom theme.',
        params: {
          mode: "optional, 'light' or 'dark'",
          cssVariables: 'optional',
          customCss: 'optional, null clears it',
          customCssUrls: 'optional',
          customTheme: 'optional',
        },
        example: { op: 'setTheme', mode: 'dark', cssVariables: { '--nvb-radius': '8px' } },
      },
      {
        op: 'saveTemplate',
        kind: 'action',
        summary: 'Creates or updates a reusable template in the Templates tab.',
        params: { template: 'required', previousCode: 'optional, when renaming' },
        example: { op: 'saveTemplate', template: { code: 'addressCard', content: '<div></div>' } },
      },
      {
        op: 'deleteTemplate',
        kind: 'action',
        summary: 'Removes a template.',
        params: { code: 'required' },
        example: { op: 'deleteTemplate', code: 'addressCard' },
      },
      {
        op: 'saveSidebarGroup',
        kind: 'action',
        summary: 'Saves a reusable element group into the builder sidebar library.',
        params: { group: 'required', previousCode: 'optional' },
        example: { op: 'saveSidebarGroup', group: { id: 'address', label: 'Address block' } },
      },
      {
        op: 'deleteSidebarGroup',
        kind: 'action',
        summary: 'Removes a sidebar library group.',
        params: { code: 'required' },
        example: { op: 'deleteSidebarGroup', code: 'address' },
      },
      {
        op: 'setTableSettings',
        kind: 'action',
        summary: 'Applies column visibility, order and width to a table.',
        params: { table: 'required table or element name', settings: 'required' },
        example: {
          op: 'setTableSettings',
          table: 'ordersTable',
          settings: [{ key: 'total', visible: true, order: 0 }],
        },
      },
      {
        op: 'setTableFilters',
        kind: 'action',
        summary: 'Applies filters to a table.',
        params: { table: 'required', filters: 'required' },
        example: { op: 'setTableFilters', table: 'ordersTable', filters: [] },
      },
      {
        op: 'setRuntimeVariableContext',
        kind: 'action',
        summary: 'Feeds external values that runtime variables can map from.',
        params: { values: 'required', merge: 'default true' },
        example: { op: 'setRuntimeVariableContext', values: { tenantId: 42 } },
      },
      {
        op: 'reloadDataSource',
        kind: 'action',
        summary: 'Re-runs a data source and refreshes whatever depends on it.',
        params: { name: 'required' },
        example: { op: 'reloadDataSource', name: 'countries' },
      },
      {
        op: 'undo',
        kind: 'action',
        summary: 'Steps the builder history back. Warns when there is nothing to undo.',
        params: {},
        example: { op: 'undo' },
      },
      {
        op: 'redo',
        kind: 'action',
        summary: 'Steps the builder history forward.',
        params: {},
        example: { op: 'redo' },
      },
      {
        op: 'validate',
        kind: 'action',
        summary: 'Validates the current view against data and reports issues.',
        params: {
          data: 'optional, defaults to the current data',
          includeHidden: 'default false',
          includeDisabled: 'default false',
        },
        example: { op: 'validate' },
      },
    ];
  }
}


/**
 * The label addElement falls back to. An explicit label always wins. Display elements get
 * none. Anything else named by the caller reads as words ("companyCode" -> "Company code");
 * an auto-generated name ("el3") stays as it is, so the missing label is obvious.
 */
function resolveAiDefaultLabel(type: string, name: string, given: unknown, named: boolean): string {
  if (given !== undefined && given !== null) {
    return String(given);
  }

  if (NO_LABEL_ELEMENT_TYPES.has(type)) {
    return '';
  }

  return named ? humanizeName(name) : name;
}

/** "firstName", "first_name", "first-name" -> "First name". */
function humanizeName(name: string): string {
  const words = String(name ?? '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_\-.]+/g, ' ')
    .trim()
    .toLowerCase();

  return words ? words.charAt(0).toUpperCase() + words.slice(1) : '';
}

