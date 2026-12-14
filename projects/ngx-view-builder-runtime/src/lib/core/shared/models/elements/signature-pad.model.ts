import { ElementBaseModel } from '../structure/element-base.model';
import { SignaturePadExportFormat } from './signature-pad.types';

export type { SignaturePadExportFormat } from './signature-pad.types';

export class SignaturePadModel extends ElementBaseModel {
  strokeColor = '#000000';

  strokeWidth = 2;

  backgroundColor = '#ffffff';

  exportFormat: SignaturePadExportFormat = 'png';

  canvasHeight = 200;

  clearLabel = 'Clear';

  constructor(data?: Partial<SignaturePadModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    const w = Number(this.strokeWidth ?? 2);
    this.strokeWidth = Number.isFinite(w) && w > 0 ? w : 2;
    const h = Number(this.canvasHeight ?? 200);
    this.canvasHeight = Number.isFinite(h) && h > 0 ? h : 200;
    const fmt = String(this.exportFormat ?? '').trim().toLowerCase();
    this.exportFormat = (['png', 'jpeg', 'svg'] as SignaturePadExportFormat[]).includes(
      fmt as SignaturePadExportFormat,
    )
      ? (fmt as SignaturePadExportFormat)
      : 'png';
  }
}
