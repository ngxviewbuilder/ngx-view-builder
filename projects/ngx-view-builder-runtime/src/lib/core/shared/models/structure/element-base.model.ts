import { Injectable } from '@angular/core';
import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { ElementTypesEnum } from '../../enums/element-types.enum';
import {
  ElementExecutionMode,
  IBaseElement,
  IElementDataSource,
  NgxViewBuilderInteractionStatus,
} from '../../interfaces/structure.interface';
import { ValidatorModel } from './validator.model';
import { IElementActionConfig } from '../../interfaces/element/element-action.interface';

@Injectable({
  providedIn: 'root',
})
export class ElementBaseModel implements IBaseElement {
  [key: string]: any;

  name: string;

  label: string;

  description?: string;

  labelTooltip?: string;

  type: ElementTypesEnum;

  required: boolean;

  requiredMessage?: string;

  hidden: boolean;

  disabled: boolean;

  readOnly: boolean;

  status?: NgxViewBuilderInteractionStatus;

  ignoreParentState?: boolean;

  inheritParentState?: boolean;

  placeholder?: string;

  visibleIf: string;

  disableIf: string;

  requireIf: string;

  readonlyIf?: string;

  resetIf?: string;

  /**
   * Containers only: clear every descendant field when this element becomes hidden
   * (or, for a dialog, when it closes). Without it a reopened dialog still shows the
   * values typed the previous time.
   */
  resetChildrenOnHide?: boolean;

  /**
   * Input fields: clear this field's own value whenever it stops being visible
   * whether that's its own `visibleIf` turning false, an ancestor container being
   * hidden by its `visibleIf`, or a dialog closing.
   */
  resetOnHide?: boolean;

  expression: string;

  logicExecutionMode?: ElementExecutionMode;

  validationExecutionMode?: ElementExecutionMode;

  value?: any;

  defaultValue?: any;

  template: {
    [key: string]: ElementBaseModel;
  };

  columns: ElementBaseModel[];

  validators: ValidatorModel[];

  dataSource?: IElementDataSource;

  events?: IElementActionConfig[];

  width: string;

  fitContent?: boolean;

  tabletWidth?: string;

  mobileWidth?: string;

  @IgnoreInJson()
  templateElementParentDataPath?: string;

  @IgnoreInJson()
  isTemplateElement?: boolean;

  @IgnoreInJson()
  index?: number;

  @IgnoreInJson()
  parentName?: string;

  @IgnoreInJson()
  parentType?: string;

  @IgnoreInJson()
  parentPath?: string;

  @IgnoreInJson()
  errors: string[];

  @IgnoreInJson()
  parentElement?: ElementBaseModel;

  @IgnoreInJson()
  dependsOn?: string[];

  @IgnoreInJson()
  uuid?: string;

  @IgnoreInJson()
  dataPath?: string;

  @IgnoreInJson()
  schemaPath?: string;

  @IgnoreInJson()
  allowBuilderInteractions?: boolean;
}
