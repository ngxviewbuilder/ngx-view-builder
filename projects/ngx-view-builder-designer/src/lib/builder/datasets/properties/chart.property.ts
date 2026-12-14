import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

/** Only parts of a whole tell items apart by colour, so only they get a legend. */
const NOT_CIRCULAR = '!chartType || (chartType.value != "pie" && chartType.value != "donut")';

export const chartProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  title: new PropertyModel({ order: 400, label: 'Title', type: 'text', category: 'general' }),
  chartType: new PropertyModel({
    order: 500,
    label: 'Chart type',
    type: 'select',
    category: 'general',
    choices: [
      { label: 'Bar', value: 'bar' },
      { label: 'Line', value: 'line' },
      { label: 'Area', value: 'area' },
      { label: 'Pie', value: 'pie' },
      { label: 'Donut', value: 'donut' },
      { label: 'Horizontal bar', value: 'horizontalBar' },
    ],
  }),
  showLegend: new PropertyModel({
    order: 500,
    label: 'Show legend',
    type: 'checkbox',
    category: 'design',
    section: 'appearance',
    hiddenIf: NOT_CIRCULAR,
  }),
  legendLayout: new PropertyModel({
    order: 600,
    label: 'Legend layout',
    type: 'select',
    category: 'design',
    section: 'appearance',
    hiddenIf: `${NOT_CIRCULAR} || !showLegend || !showLegend.value`,
    choices: [
      { label: 'List beside the chart', value: 'vertical' },
      { label: 'Inline under the chart', value: 'horizontal' },
    ],
  }),

  // dataSet
  points: new PropertyModel({ order: 100, label: 'Points', type: 'options', category: 'dataSet' }),
  dataSource: reusableProperties.dataSource(200),
  chartDataPath: new PropertyModel({
    order: 300,
    label: 'Data path',
    type: 'text',
    category: 'dataSet',
    hint: 'Where the items sit inside the data source payload, e.g. data.items. Leave empty when the payload is the array itself.',
  }),
  labelKey: new PropertyModel({
    order: 500,
    label: 'Label key',
    type: 'text',
    category: 'dataSet',
  }),
  mergeDuplicateLabels: new PropertyModel({
    order: 650,
    label: 'Merge items with the same label',
    type: 'checkbox',
    category: 'dataSet',
    hint: 'Items sharing a label become one item whose value is their sum.',
  }),
  valueKey: new PropertyModel({
    order: 600,
    label: 'Value key',
    type: 'text',
    category: 'dataSet',
  }),

  // restrictions
  hidden: reusableProperties.hidden(100),

  // logic
  visibleIf: reusableProperties.visibleIf(100),

  // events
  events: reusableProperties.events(100),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  chartHeight: new PropertyModel({
    order: 400,
    label: 'Chart height',
    type: 'size',
    category: 'design',
  }),
};
