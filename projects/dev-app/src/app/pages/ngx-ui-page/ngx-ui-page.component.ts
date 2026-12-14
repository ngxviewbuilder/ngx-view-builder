import { JsonPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, WritableSignal, computed, signal } from '@angular/core';
import { NvbElement, NvbScope, NvbTab } from '@ngxviewbuilder/runtime';
import { IThemePreset, NGX_UI_THEMES } from './ngx-ui-themes';

interface IDemoChild {
  type: string;

  config: Record<string, unknown>;

  /** Only for children of a tabs element: which tab they belong to. */
  tab?: string;
}

interface IDemoEntry {
  type: string;

  title: string;

  note?: string;

  config: Record<string, unknown>;

  children?: IDemoChild[];

  /**
   * Whether this element takes part in the data at all. Display-only elements never read
   * or write a value, so a data panel next to them would just show `{}` forever.
   */
  showsData: boolean;

  /** Wide elements keep the full card width and drop the data panel underneath them. */
  fullWidth?: boolean;

  data: WritableSignal<Record<string, unknown>>;
}

interface IDemoCategory {
  id: string;

  title: string;

  entries: IDemoEntry[];
}

function entry(
  type: string,
  title: string,
  config: Record<string, unknown>,
  options?: {
    note?: string;
    children?: IDemoChild[];
    data?: Record<string, unknown>;
    /** Defaults to true; pass false for elements that only draw something. */
    showsData?: boolean;
    fullWidth?: boolean;
  },
): IDemoEntry {
  return {
    type,
    title,
    config: { name: config['name'] ?? type, ...config },
    note: options?.note,
    children: options?.children,
    showsData: options?.showsData ?? true,
    fullWidth: options?.fullWidth ?? false,
    data: signal<Record<string, unknown>>(options?.data ?? {}),
  };
}

@Component({
  selector: 'app-ngx-ui-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NvbScope, NvbElement, NvbTab, JsonPipe],
  templateUrl: './ngx-ui-page.component.html',
  styleUrl: './ngx-ui-page.component.scss',
})
export class NgxUiPageComponent {
  readonly categories: IDemoCategory[] = [
    {
      id: 'input',
      title: 'Input',
      entries: [
        entry('text', 'Text', { name: 'fullName', label: 'Full name', placeholder: 'Jane Doe' }),
        entry('textarea', 'Textarea', { name: 'comment', label: 'Comment', rows: 3 }),
        entry('number', 'Number', { name: 'amount', label: 'Amount' }, { data: { amount: 42 } }),
        entry('numberStepper', 'Number stepper', {
          name: 'quantity',
          label: 'Quantity',
          min: 0,
          max: 10,
        }),
        entry('phoneInput', 'Phone', {
          name: 'phone',
          label: 'Phone',
          defaultCountryCode: '+370',
        }),
        entry('slider', 'Slider', {
          name: 'volume',
          label: 'Volume',
          min: 0,
          max: 100,
          step: 5,
          showValueLabel: true,
        }),
        entry('datepicker', 'Date picker', { name: 'startDate', label: 'Start date' }),
        entry('dateRange', 'Date range', { name: 'period', label: 'Period' }),
        entry('timePicker', 'Time picker', { name: 'meetingTime', label: 'Time', format: '24' }),
      ],
    },
    {
      id: 'choice',
      title: 'Choice',
      entries: [
        entry('select', 'Select', {
          name: 'country',
          label: 'Country',
          options: [
            { label: 'Lithuania', value: 'LT' },
            { label: 'Latvia', value: 'LV' },
            { label: 'Estonia', value: 'EE' },
          ],
        }),
        entry('multiSelect', 'Multi select', {
          name: 'languages',
          label: 'Languages',
          options: [
            { label: 'Lithuanian', value: 'lt' },
            { label: 'English', value: 'en' },
            { label: 'German', value: 'de' },
          ],
        }),
        entry('radio', 'Radio', {
          name: 'plan',
          label: 'Plan',
          showInline: true,
          options: [
            { label: 'Basic', value: 'basic' },
            { label: 'Pro', value: 'pro' },
          ],
        }),
        entry('checkbox', 'Checkbox group', {
          name: 'extras',
          label: 'Extras',
          showInline: true,
          options: [
            { label: 'Insurance', value: 'insurance' },
            { label: 'Priority', value: 'priority' },
          ],
        }),
        entry('singleCheckbox', 'Single checkbox', {
          name: 'terms',
          label: 'Terms',
          checkboxLabel: 'I accept the terms',
        }),
        entry('toggleSwitch', 'Toggle switch', {
          name: 'notifications',
          label: 'Notifications',
          trueLabel: 'On',
          falseLabel: 'Off',
        }),
        entry('selectButton', 'Select button', {
          name: 'size',
          label: 'Size',
          options: [
            { label: 'S', value: 's' },
            { label: 'M', value: 'm' },
            { label: 'L', value: 'l' },
          ],
        }),
        entry('listBox', 'List box', {
          name: 'assignee',
          label: 'Assignee',
          selectionMode: 'single',
          options: [
            { label: 'Ona', value: 'ona' },
            { label: 'Jonas', value: 'jonas' },
          ],
        }),
      ],
    },
    {
      id: 'data',
      title: 'Data',
      entries: [
        entry(
          'dynamicTable',
          'Dynamic table',
          {
            name: 'lines',
            label: 'Order lines',
            addRowButtonText: 'Add line',
            columns: [
              { type: 'text', name: 'product', label: 'Product' },
              { type: 'number', name: 'qty', label: 'Qty' },
              {
                type: 'select',
                name: 'unit',
                label: 'Unit',
                options: [
                  { label: 'pcs', value: 'pcs' },
                  { label: 'kg', value: 'kg' },
                ],
              },
            ],
          },
          {
            note: 'Columns come from the config, not from nesting. Rows are editable.',
            data: {
              lines: [
                { product: 'Keyboard', qty: 2, unit: 'pcs' },
                { product: 'Coffee', qty: 1, unit: 'kg' },
              ],
            },
          },
        ),
        entry(
          'table',
          'Table',
          {
            name: 'invoices',
            label: 'Invoices',
            paginator: true,
            pageSize: 5,
            showQuickSearch: true,
            quickSearchPlaceholder: 'Search invoices',
            stickyHeader: true,
            columnsConfig: [
              { key: 'number', label: 'Number', sortable: true, width: 120 },
              { key: 'customer', label: 'Customer', sortable: true },
              { key: 'issued', label: 'Issued', type: 'date', sortable: true, width: 130 },
              {
                key: 'total',
                label: 'Total',
                type: 'number',
                align: 'right',
                sortable: true,
                width: 110,
                numberMinFractionDigits: 2,
                numberMaxFractionDigits: 2,
              },
              { key: 'status', label: 'Status', width: 110 },
            ],
          },
          {
            note: 'Without a data source the table reads its rows straight from the scope data, so a plain array is enough. Sorting, search and paging all run client side.',
            fullWidth: true,
            data: {
              invoices: [
                { number: '2026-011', customer: 'Alfa UAB', issued: '2026-08-02', total: 1240.5, status: 'Paid' },
                { number: '2026-012', customer: 'Beta AB', issued: '2026-08-05', total: 890, status: 'Sent' },
                { number: '2026-013', customer: 'Gama OU', issued: '2026-08-09', total: 2310.75, status: 'Paid' },
                { number: '2026-014', customer: 'Delta SIA', issued: '2026-08-14', total: 455.2, status: 'Draft' },
                { number: '2026-015', customer: 'Epsilon Oy', issued: '2026-08-16', total: 1750, status: 'Sent' },
                { number: '2026-016', customer: 'Zeta GmbH', issued: '2026-08-17', total: 620.4, status: 'Draft' },
              ],
            },
          },
        ),
        entry(
          'progressBar',
          'Progress bar',
          { name: 'completion', label: 'Completion', min: 0, max: 100, showValueLabel: true },
          { data: { completion: 65 } },
        ),
        entry(
          'chart',
          'Chart',
          {
            name: 'sales',
            title: 'Sales by quarter',
            chartType: 'bar',
            chartHeight: 180,
            showLegend: false,
            points: [
              { label: 'Q1', value: 12 },
              { label: 'Q2', value: 19 },
              { label: 'Q3', value: 8 },
              { label: 'Q4', value: 22 },
            ],
          },
          { note: 'Static points, no data source needed.', showsData: false },
        ),
      ],
    },
    {
      id: 'containers',
      title: 'Containers',
      entries: [
        entry(
          'panel',
          'Panel',
          { name: 'addressPanel', label: 'Address', description: 'Two nested fields' },
          {
            note: 'Nested tags become the panel content.',
            children: [
              { type: 'text', config: { name: 'street', label: 'Street' } },
              { type: 'text', config: { name: 'zip', label: 'Postal code' } },
            ],
          },
        ),
        entry(
          'tabs',
          'Tabs',
          {
            name: 'productTabs',
            tabs: [
              { label: 'Details', value: 'details' },
              { label: 'Pricing', value: 'pricing' },
            ],
          },
          {
            note: 'Each tab gets its own children through <nvb-tab>. Full width here on purpose: under 768px of container width the tabs switch themselves to the stacked mobile layout.',
            fullWidth: true,
            children: [
              { type: 'text', config: { name: 'title', label: 'Title' }, tab: 'details' },
              { type: 'textarea', config: { name: 'summary', label: 'Summary' }, tab: 'details' },
              { type: 'number', config: { name: 'price', label: 'Price' }, tab: 'pricing' },
              { type: 'number', config: { name: 'vat', label: 'VAT %' }, tab: 'pricing' },
            ],
          },
        ),
        entry(
          'accordion',
          'Accordion',
          {
            name: 'faq',
            items: [
              { label: 'Delivery', value: 'delivery' },
              { label: 'Returns', value: 'returns' },
            ],
          },
          {
            note: 'Content renders inside the open section.',
            children: [{ type: 'text', config: { name: 'note', label: 'Note' } }],
          },
        ),
        entry(
          'dialog',
          'Dialog',
          { name: 'addressDialog', label: 'Edit address' },
          {
            note: 'Opens over the page, with its own fields inside.',
            children: [{ type: 'text', config: { name: 'city', label: 'City' } }],
          },
        ),
        entry(
          'progressFlow',
          'Progress flow',
          {
            name: 'checkout',
            activeIndex: 1,
            showNumbers: true,
            showContent: true,
            items: [
              { label: 'Cart', value: 'cart' },
              { label: 'Payment', value: 'payment' },
              { label: 'Done', value: 'done' },
            ],
          },
          {
            note: 'Steps come from config, content from the nested tag.',
            children: [{ type: 'text', config: { name: 'cardHolder', label: 'Card holder' } }],
          },
        ),
      ],
    },
    {
      id: 'actions',
      title: 'Actions',
      entries: [
        entry(
          'button',
          'Button',
          {
            name: 'save',
            text: 'Save',
            icon: 'check',
            tone: 'primary',
            events: [{ trigger: 'click', actionCode: 'saveInvoice' }],
          },
          {
            note: 'The action carries an actionCode and no built-in type, so the host handles it: listen on (action).',
            showsData: false,
          },
        ),
        entry('fileUpload', 'File upload', {
          name: 'attachment',
          label: 'Attachment',
          dropzoneText: 'Drop a file here',
          maxFiles: 1,
        }),
        entry('signaturePad', 'Signature pad', {
          name: 'signature',
          label: 'Signature',
          canvasHeight: 120,
        }),
      ],
    },
    {
      id: 'display',
      title: 'Display',
      entries: [
        entry(
          'pageTitle',
          'Page title',
          {
            name: 'heading',
            title: 'Invoice 2026-014',
            subtitle: 'Issued on 17 August',
            level: 2,
            showDivider: true,
          },
          { showsData: false },
        ),
        entry(
          'badge',
          'Badge',
          { name: 'status', text: 'Paid', variant: 'success', pill: true },
          { showsData: false },
        ),
        entry(
          'statsCard',
          'Stats card',
          {
            name: 'revenue',
            title: 'Revenue',
            valueText: '12 480 €',
            trendText: '+8.2%',
            trendDirection: 'up',
            variant: 'success',
          },
          { showsData: false },
        ),
        entry(
          'messageCard',
          'Message card',
          {
            name: 'notice',
            title: 'Heads up',
            descriptionText: 'The invoice is due in three days.',
            variant: 'warning',
            showIcon: true,
          },
          { showsData: false },
        ),
        entry(
          'icon',
          'Icon',
          { name: 'star', iconName: 'star', iconSize: 32 },
          { showsData: false },
        ),
        entry(
          'avatar',
          'Avatar',
          { name: 'user', nameText: 'Ona Onaitė', size: 40, shape: 'circle' },
          { showsData: false },
        ),
        entry(
          'divider',
          'Divider',
          { name: 'sep', orientation: 'horizontal', thickness: 1 },
          { showsData: false },
        ),
        entry(
          'breadcrumbs',
          'Breadcrumbs',
          {
            name: 'crumbs',
            items: [
              { label: 'Home', url: '/' },
              { label: 'Invoices', url: '/invoices' },
              { label: '2026-014' },
            ],
          },
          { showsData: false },
        ),
        entry(
          'customHtml',
          'Custom HTML',
          {
            name: 'snippet',
            htmlTemplate: '<p style="margin:0">Rendered from the element\'s own HTML.</p>',
          },
          { showsData: false },
        ),
      ],
    },
  ];

  /**
   * Themes are plain CSS variables set on the element's own container. Nothing is compiled
   * and nothing is imported: the same declarations work in a stylesheet, in a `style`
   * attribute, or handed to the runtime through its `cssVariables` input.
   */
  readonly themes = NGX_UI_THEMES;

  readonly activeThemeId = signal<string>('default');

  readonly activeTheme = computed<IThemePreset>(
    () => this.themes.find((theme) => theme.id === this.activeThemeId()) ?? this.themes[0],
  );

  /**
   * Written as an inline style string onto the `<nvb-scope>` element itself, not onto a
   * wrapper around it. The tokens are declared on `.nvb-root`, which the scope carries, so
   * an override sitting on an ancestor loses to that class rule. Inline wins.
   *
   * A string rather than an object because Angular's style object binding does not carry
   * custom properties through.
   */
  readonly activeThemeStyle = computed<string>(() =>
    Object.entries(this.activeTheme().variables)
      .map(([name, value]) => `${name}: ${value}`)
      .join('; '),
  );

  readonly isThemePickerOpen = signal<boolean>(false);

  readonly lastAction = signal<string>('');

  readonly activeCategoryId = signal<string>('input');

  readonly activeCategory = computed<IDemoCategory>(() => {
    const id = this.activeCategoryId();
    return this.categories.find((category) => category.id === id) ?? this.categories[0];
  });

  selectCategory(id: string): void {
    this.activeCategoryId.set(id);
  }

  openThemePicker(): void {
    this.isThemePickerOpen.set(true);
  }

  closeThemePicker(): void {
    this.isThemePickerOpen.set(false);
  }

  selectTheme(id: string): void {
    this.activeThemeId.set(id);
  }

  themeCss(): string {
    const variables = this.activeTheme().variables;
    const entries = Object.entries(variables);
    if (entries.length === 0) {
      return '/* The default theme sets nothing: these are the shipped values. */';
    }
    const declarations = entries.map(([name, value]) => `  ${name}: ${value};`).join('\n');
    return `/* Anywhere above the elements: a stylesheet, a wrapper, or the\n   runtime's cssVariables input. */\n.nvb-root {\n${declarations}\n}`;
  }

  onDemoAction(demo: IDemoEntry, event: { actionCode: string; trigger: string }): void {
    const code = event.actionCode || '(no actionCode)';
    this.lastAction.set(`${demo.config['name']} → ${event.trigger} → ${code}`);
  }

  /**
   * The snippet a reader would copy: the markup, then the config objects behind it.
   * Containers list their children too, since that nesting is the point.
   */
  snippetFor(demo: IDemoEntry): string {
    const children = demo.children ?? [];
    const markup: string[] = [];
    const configs: string[] = [`config = ${JSON.stringify(demo.config, null, 2)};`];

    if (children.length === 0) {
      markup.push(`<nvb-element type="${demo.type}" [config]="config" />`);
    } else {
      markup.push(`<nvb-element type="${demo.type}" [config]="config">`);
      let lastTab: string | null = null;
      children.forEach((child, index) => {
        const configName = `child${index + 1}`;
        const tab = child.tab ?? null;
        if (tab !== lastTab) {
          if (lastTab !== null) {
            markup.push('  </nvb-tab>');
          }
          if (tab !== null) {
            markup.push(`  <nvb-tab value="${tab}">`);
          }
          lastTab = tab;
        }
        const indent = tab ? '    ' : '  ';
        markup.push(`${indent}<nvb-element type="${child.type}" [config]="${configName}" />`);
        configs.push(`${configName} = ${JSON.stringify(child.config, null, 2)};`);
      });
      if (lastTab !== null) {
        markup.push('  </nvb-tab>');
      }
      markup.push('</nvb-element>');
    }

    return `${markup.join('\n')}\n\n${configs.join('\n\n')}`;
  }
}
