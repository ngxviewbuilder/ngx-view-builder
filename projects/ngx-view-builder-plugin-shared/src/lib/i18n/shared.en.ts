/**
 * English texts of the shared plugin pieces: the sentences the logic analysis writes
 * about a view (rules, actions, issues). A host translates them by
 * giving the same keys in its own language, e.g. with
 * `provideNgxViewBuilderUiTranslations({ lt: { 'logic.visibleIf.when': 'Matomas, kai' } })`.
 * Placeholders in braces, `{name}`, are filled in by the plugin and stay as they are.
 */
export const NGX_VIEW_BUILDER_SHARED_UI_EN: Record<string, string> = {
  // Conditions on an element, as the start of a sentence: "Visible when Country is LT".
  'logic.visibleIf.when': 'Visible when',
  'logic.visibleIf.always': 'Always visible',
  'logic.visibleIf.never': 'Always hidden',
  'logic.requireIf.when': 'Required when',
  'logic.requireIf.always': 'Always required',
  'logic.requireIf.never': 'Never required',
  'logic.disableIf.when': 'Disabled when',
  'logic.disableIf.always': 'Always disabled',
  'logic.disableIf.never': 'Never disabled',
  'logic.readonlyIf.when': 'Read-only when',
  'logic.readonlyIf.always': 'Always read-only',
  'logic.readonlyIf.never': 'Never read-only',
  'logic.resetIf.when': 'Cleared when',
  'logic.resetIf.always': 'Always cleared',
  'logic.resetIf.never': 'Never cleared',
  'logic.expression.when': 'Calculated as',

  // Expressions read back in words: `{a} != 'US' && isEmpty({b})`.
  'logic.op.and': 'and',
  'logic.op.or': 'or',
  'logic.op.is': 'is',
  'logic.op.isNot': 'is not',
  'logic.op.not': 'not',
  'logic.op.isEmpty': 'is empty',
  'logic.op.isNotEmpty': 'is not empty',
  'logic.calc.when': 'when',
  'logic.calc.otherwise': 'otherwise',

  // When an event's actions run.
  'logic.trigger.click': 'On click',
  'logic.trigger.submit': 'On submit',
  'logic.trigger.input': 'While typing',
  'logic.trigger.change': 'On change',
  'logic.trigger.blur': 'On leaving the field',
  'logic.trigger.focus': 'On entering the field',
  'logic.trigger.beforeLoad': 'Before load',
  'logic.trigger.onLoad': 'On load',
  'logic.trigger.afterLoad': 'After load',
  'logic.trigger.always': 'On every event',
  'logic.trigger.whenItRuns': 'When it runs',

  // When a view trigger runs: "Runs when a value changes".
  'logic.event.beforeLoad': 'before the view loads',
  'logic.event.onLoad': 'when the view loads',
  'logic.event.afterLoad': 'after the view loads',
  'logic.event.valueChanged': 'when a value changes',
  'logic.event.pageChanged': 'when the page changes',
  'logic.event.dialogClosed': 'when a dialog closes',
  'logic.event.validated': 'after validation',
  'logic.event.completed': 'when the form is completed',
  'logic.event.saveRequested': 'when saving is requested',

  // Validators.
  'logic.validator.required': 'Required',
  'logic.validator.minlength': 'At least {value} characters',
  'logic.validator.maxlength': 'At most {value} characters',
  'logic.validator.min': 'At least {value}',
  'logic.validator.max': 'At most {value}',
  'logic.validator.pattern': 'Must match {value}',
  'logic.validator.email': 'Must be an e-mail address',
  'logic.validator.strictoptions': 'Must be one of the listed options',
  'logic.validator.errorWhen': 'Error when',
  'logic.validator.onlyWhen': 'only when',
  'logic.validator.message': 'Message: "{message}"',

  // Data sources.
  'logic.data.optionsFrom': 'Options come from',
  'logic.data.valueFrom': 'Value loaded from',
  'logic.data.sending': 'sending',
  'logic.data.requestUses': 'Request uses',
  'logic.data.sourceType': '{type} data source',
  'logic.dataSourceType.rest': 'REST',
  'logic.dataSourceType.route': 'Route',
  'logic.dataSourceType.local': 'Local',
  'logic.dataSourceType.websocket': 'WebSocket',

  // Actions an event runs: "On click: calls Eligibility check with amount = Loan amount".
  'logic.action.sets': 'sets',
  'logic.action.changesProperty': 'changes {property} of',
  'logic.action.aProperty': 'a property',
  'logic.action.to': 'to',
  'logic.action.replacesOptions': 'replaces the options of',
  'logic.action.reloads': 'reloads',
  'logic.action.calls': 'calls',
  'logic.action.aDataSource': 'a data source',
  'logic.action.with': 'with',
  'logic.action.putsAnswerIn': 'and puts the answer in',
  'logic.action.sendsMessageOver': 'sends a message over',
  'logic.action.aWebsocket': 'a websocket',
  'logic.action.opensDialog': 'opens the dialog',
  'logic.action.closesDialog': 'closes the dialog',
  'logic.action.togglesDialog': 'toggles the dialog',
  'logic.action.goesTo': 'goes to {target}',
  'logic.action.anotherPage': 'another page',
  'logic.action.showsMessage': 'shows the message "{message}"',
  'logic.action.checksForm': 'checks the form',
  'logic.action.submitsForm': 'submits the form',
  'logic.action.movesProcess': 'moves the process to {state}',
  'logic.action.nextState': 'the next state',
  'logic.action.runsAction': 'runs an action',
  'logic.action.onlyWhen': 'only when',

  // View variables, rules and triggers.
  'logic.variable.view': 'View variable',
  'logic.variable.host': 'Host value',
  'logic.variable.calculatedAs': 'Calculated as',
  'logic.variable.loadedFrom': 'Loaded from',
  'logic.variable.writesTo': 'Writes its value to',
  'logic.automation.viewRule': 'View rule',
  'logic.automation.trigger': 'Trigger {event}',
  'logic.automation.runs': 'Runs {event}',
  'logic.automation.applies': 'Applies',
  'logic.automation.when': 'when',
  'logic.automation.then': 'Then',
  'logic.automation.otherwise': 'Otherwise',

  // Where an element sits.
  'logic.context.column': 'Column of {parent}',
  'logic.context.item': 'Each item of {parent}',
  'logic.context.in': 'In {parent}',
  'logic.missing.field': 'Not in this view (field)',
  'logic.missing.dataSource': 'Not in this view (data source)',

  // Problems the analysis finds.
  'logic.issue.selfReference':
    '{name} is calculated from its own value, so the calculation never settles.',
  'logic.issue.unknownTarget': '{owner} changes "{name}", which is not in this view.',
  'logic.issue.unknownDataSource':
    '{owner} uses the data source "{name}" ({property}), which this view does not define.',
  'logic.issue.unknownReference':
    '{owner} ({property}) refers to "{name}", which is not a field, data source or variable in this view.',
  'logic.issue.cycle': 'These values calculate each other in a loop: {names}.',
};
