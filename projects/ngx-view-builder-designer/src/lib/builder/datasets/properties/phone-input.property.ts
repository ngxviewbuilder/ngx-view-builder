import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { PHONE_COUNTRY_PROPERTY_CHOICES } from '@ngxviewbuilder/runtime';

export const phoneInputProperties: Record<string, PropertyModel> = {
  // general
  type: reusableProperties.type(100),
  name: reusableProperties.name(200),
  label: reusableProperties.label(300),
  description: reusableProperties.description(400),
  placeholder: reusableProperties.placeholder(500),
  labelTooltip: reusableProperties.labelTooltip(600),
  defaultCountryCode: new PropertyModel({
    order: 700,
    label: 'Default country code',
    type: 'select',
    category: 'general',
    section: 'input',
    choices: PHONE_COUNTRY_PROPERTY_CHOICES,
  }),
  autocomplete: new PropertyModel({
    order: 800,
    label: 'Autocomplete',
    type: 'text',
    category: 'general',
    section: 'input',
  }),

  //restrictions
  required: reusableProperties.required(100),
  disabled: reusableProperties.disabled(200),
  readOnly: reusableProperties.readOnly(300),
  hidden: reusableProperties.hidden(400),
  inheritParentState: reusableProperties.inheritParentState(500),
  maxlength: new PropertyModel({
    order: 600,
    label: 'Max length',
    type: 'number',
    category: 'restrictions',
  }),
  allowedCountryCodes: new PropertyModel({
    order: 700,
    label: 'Allowed country codes',
    type: 'text',
    category: 'restrictions',
  }),

  // validators
  requiredMessage: reusableProperties.requiredMessage(100),
  validators: reusableProperties.validators(200),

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
};
