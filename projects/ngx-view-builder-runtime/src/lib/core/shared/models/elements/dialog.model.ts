import { ElementBaseModel } from '../structure/element-base.model';
import {
  DialogMode,
  DialogTriggerAlign,
  DialogTriggerIconPosition,
  DialogTriggerVariant,
} from './dialog.types';

export type {
  DialogMode,
  DialogTriggerAlign,
  DialogTriggerIconPosition,
  DialogTriggerVariant,
} from './dialog.types';

export class DialogModel extends ElementBaseModel {
  triggerText?: string;

  triggerIcon?: string;

  triggerIconPosition: DialogTriggerIconPosition = 'left';

  triggerIconOnly = false;

  triggerVariant: DialogTriggerVariant = 'solid';

  triggerColor?: string;

  triggerTextColor?: string;

  triggerWidth?: string;

  triggerMobileWidth?: string;

  triggerAlign: DialogTriggerAlign = 'left';

  showTriggerButton = true;

  dialogMode: DialogMode = 'modal';

  initiallyOpen = false;

  openIf?: string;

  openDataPath?: string;

  stateDataPath?: string;

  showCloseButton = true;

  closeOnBackdrop = true;

  allowFullscreenToggle = false;

  headerTemplateName?: string;

  headerTemplate?: string;

  dialogWidth?: string;

  dialogMaxWidth?: string;

  dialogHeight?: string;

  constructor(data: Partial<DialogModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
  }
}
