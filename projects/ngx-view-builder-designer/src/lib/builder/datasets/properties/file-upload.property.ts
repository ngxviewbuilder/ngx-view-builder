import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

/** The server settings only matter when files are uploaded through a data source. */
const SERVER_ONLY_HIDDEN_IF = '!storageMode || storageMode.value != "server"';

export const fileUploadProperties: Record<string, PropertyModel> = {
  // general
  type: reusableProperties.type(100),
  name: reusableProperties.name(200),
  label: reusableProperties.label(300),
  description: reusableProperties.description(400),
  placeholder: reusableProperties.placeholder(500),
  labelTooltip: reusableProperties.labelTooltip(600),

  multiple: new PropertyModel({
    order: 100,
    label: 'Multiple',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
  }),
  showPreview: new PropertyModel({
    order: 200,
    label: 'Open preview on click',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
  }),

  accept: new PropertyModel({
    order: 600,
    label: 'Accept',
    type: 'text',
    category: 'restrictions',
    section: 'limits',
  }),
  maxFiles: new PropertyModel({
    order: 700,
    label: 'Max files',
    type: 'number',
    category: 'restrictions',
    section: 'limits',
  }),
  maxFileSizeMb: new PropertyModel({
    order: 800,
    label: 'Max file size (MB)',
    type: 'number',
    category: 'restrictions',
    section: 'limits',
  }),
  dropzoneText: new PropertyModel({
    order: 700,
    label: 'Dropzone text',
    type: 'textarea',
    category: 'general',
    section: 'content',
  }),

  //dataSet
  storageMode: new PropertyModel({
    order: 50,
    label: 'Save files as',
    type: 'select',
    category: 'dataSet',
    choices: [
      { label: 'Base64 in the form data', value: 'base64' },
      { label: 'Upload to server (data source)', value: 'server' },
    ],
  }),
  uploadDataSourceName: new PropertyModel({
    order: 100,
    label: 'Upload data source',
    type: 'sourceName',
    category: 'dataSet',
    hiddenIf: SERVER_ONLY_HIDDEN_IF,
  }),
  downloadDataSourceName: new PropertyModel({
    order: 200,
    label: 'Download data source',
    type: 'sourceName',
    category: 'dataSet',
    hiddenIf: SERVER_ONLY_HIDDEN_IF,
  }),
  deleteDataSourceName: new PropertyModel({
    order: 300,
    label: 'Delete data source',
    type: 'sourceName',
    category: 'dataSet',
    hiddenIf: SERVER_ONLY_HIDDEN_IF,
  }),
  fileKeyField: new PropertyModel({
    order: 400,
    label: 'File key field',
    type: 'text',
    category: 'dataSet',
    hiddenIf: SERVER_ONLY_HIDDEN_IF,
  }),
  fileNameField: new PropertyModel({
    order: 500,
    label: 'File name field',
    type: 'text',
    category: 'dataSet',
    hiddenIf: SERVER_ONLY_HIDDEN_IF,
  }),
  fileTypeField: new PropertyModel({
    order: 600,
    label: 'File type field',
    type: 'text',
    category: 'dataSet',
    hiddenIf: SERVER_ONLY_HIDDEN_IF,
  }),
  fileSizeField: new PropertyModel({
    order: 700,
    label: 'File size field',
    type: 'text',
    category: 'dataSet',
    hiddenIf: SERVER_ONLY_HIDDEN_IF,
  }),
  uploadFormFieldName: new PropertyModel({
    order: 800,
    label: 'Upload form file field',
    type: 'text',
    category: 'dataSet',
    hiddenIf: SERVER_ONLY_HIDDEN_IF,
  }),

  // restrictions
  required: reusableProperties.required(100),
  disabled: reusableProperties.disabled(200),
  readOnly: reusableProperties.readOnly(300),
  hidden: reusableProperties.hidden(400),
  inheritParentState: reusableProperties.inheritParentState(500),

  // logic
  readonlyIf: reusableProperties.readonlyIf(100),
  resetIf: reusableProperties.resetIf(200),
  visibleIf: reusableProperties.visibleIf(300),
  disableIf: reusableProperties.disableIf(400),
  requireIf: reusableProperties.requireIf(500),
  resetOnHide: reusableProperties.resetOnHide(600),

  // events
  events: reusableProperties.events(100),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  fitContent: reusableProperties.fitContent(400),
  displayMode: new PropertyModel({
    order: 500,
    label: 'Display mode',
    type: 'select',
    category: 'design',
    choices: [
      { label: 'List', value: 'modern' },
      { label: 'Grid', value: 'grid' },
    ],
  }),
};
