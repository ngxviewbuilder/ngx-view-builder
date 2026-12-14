import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { RICH_TEXT_TOOLBAR_TOOLS } from '@ngxviewbuilder/runtime';

export const richTextProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  htmlContent: new PropertyModel({
    order: 400,
    label: 'HTML content',
    type: 'htmlCode',
    category: 'general',
  }),
  showWordCount: new PropertyModel({
    order: 250,
    label: 'Show word count',
    hint: 'Adds a words and characters line under the editor.',
    type: 'checkbox',
    category: 'design',
    section: 'appearance',
  }),
  toolbarTools: new PropertyModel({
    order: 300,
    label: 'Toolbar tools',
    hint: 'Left alone, the editor shows the basic toolbar. Tick a tool to add it, untick one to hide it.',
    type: 'checklist',
    category: 'design',
    section: 'appearance',
    choices: RICH_TEXT_TOOLBAR_TOOLS.map((tool) => ({
      value: tool.value,
      label: tool.label,
    })),
  }),

  // restrictions
  hidden: reusableProperties.hidden(100),

  // logic
  visibleIf: reusableProperties.visibleIf(100),
  disableIf: reusableProperties.disableIf(200),

  // events
  events: reusableProperties.events(100),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(150),
  mobileWidth: reusableProperties.mobileWidth(200),
};
