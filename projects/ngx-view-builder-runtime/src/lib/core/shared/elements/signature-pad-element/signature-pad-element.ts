import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  inject,
  Injector,
  input,
  OnDestroy,
  OnInit,
  effect,
  signal,
  ViewChild,
} from '@angular/core';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { ElementActionTrigger } from '../../interfaces/element/element-action.interface';
import { SignaturePadModel } from '../../models/elements/signature-pad.model';
import { DataService } from '../../services/data.service';
import { ElementActionService } from '../../services/element-action.service';
import { EventService } from '../../services/event.service';

import { createElementTestId } from '../../utils/element-test-id';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';

@Component({
  selector: 'signature-pad-element',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DynamicTextPipe, ElementWrapper],
  templateUrl: './signature-pad-element.html',
  styleUrl: './signature-pad-element.scss',
})
export class SignaturePadElement implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('canvas') canvasRef!: ElementRef<HTMLCanvasElement>;

  model = input.required<SignaturePadModel>();


  /** Test ids for this element, namespaced by its data path or name. */

  protected readonly tid = createElementTestId(this.model, 'nvb-signature-pad', 'signature-pad');

  isEmpty = signal<boolean>(true);

  private ctx: CanvasRenderingContext2D | null = null;

  private drawing = false;

  private lastX = 0;

  private lastY = 0;

  private readonly injector = inject(Injector);

  private readonly dataService = inject(DataService);

  private readonly elementActionService = inject(ElementActionService);

  private readonly eventService = inject(EventService);

  private readonly cdr = inject(ChangeDetectorRef);

  private readonly onPropertyChangedHandler = (event: any): void => {
    const dataPath = String(this.model()?.dataPath ?? '').trim();
    if (!dataPath) {
      return;
    }
    const changedPath = String(event?.payload?.elementNameOrPath ?? '').trim();
    if (changedPath !== dataPath) {
      return;
    }
    this.cdr.markForCheck();
  };

  ngOnInit(): void {
    effect(
      () => {
        const dataPath = String(this.model()?.dataPath ?? '').trim();
        if (!dataPath) return;
        const latest = this.dataService.getValue(dataPath);
        if (latest !== this.model().value) {
          this.model().value = latest as string;
          this.loadFromValue(String(latest ?? ''));
        }
      },
      { injector: this.injector },
    );
    this.eventService.afterPropertyChanged.add(this.onPropertyChangedHandler);
  }

  ngAfterViewInit(): void {
    this.initCanvas();
    const existing = String(this.model()?.value ?? '').trim();
    if (existing) {
      this.loadFromValue(existing);
    }
  }

  ngOnDestroy(): void {
    this.eventService.afterPropertyChanged.remove(this.onPropertyChangedHandler);
    const canvas = this.canvasRef?.nativeElement;
    if (canvas) {
      canvas.removeEventListener('mousedown', this.onMouseDown);
      canvas.removeEventListener('mousemove', this.onMouseMove);
      canvas.removeEventListener('mouseup', this.onMouseUp);
      canvas.removeEventListener('mouseleave', this.onMouseUp);
      canvas.removeEventListener('touchstart', this.onTouchStart);
      canvas.removeEventListener('touchmove', this.onTouchMove);
      canvas.removeEventListener('touchend', this.onTouchEnd);
    }
  }

  onClear(event: Event): void {
    event.preventDefault();
    if (this.isLocked()) return;
    this.clearCanvas();
    this.isEmpty.set(true);
    this.commitValue('');
  }

  isLocked(): boolean {
    const m = this.model();
    return (
      Boolean(m?.disabled) ||
      Boolean(m?.readOnly) ||
      Boolean((m as Record<string, unknown>)['__pfInteractionLocked'])
    );
  }

  private initCanvas(): void {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) return;
    canvas.width = canvas.offsetWidth || 400;
    canvas.height = Number(this.model()?.canvasHeight ?? 200);
    this.ctx = canvas.getContext('2d');
    this.fillBackground();
    canvas.addEventListener('mousedown', this.onMouseDown);
    canvas.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('mouseup', this.onMouseUp);
    canvas.addEventListener('mouseleave', this.onMouseUp);
    canvas.addEventListener('touchstart', this.onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', this.onTouchMove, { passive: false });
    canvas.addEventListener('touchend', this.onTouchEnd);
  }

  private fillBackground(): void {
    const canvas = this.canvasRef?.nativeElement;
    const ctx = this.ctx;
    if (!canvas || !ctx) return;
    ctx.fillStyle = String(this.model()?.backgroundColor ?? '#ffffff');
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  private clearCanvas(): void {
    const canvas = this.canvasRef?.nativeElement;
    const ctx = this.ctx;
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    this.fillBackground();
  }

  private loadFromValue(dataUrl: string): void {
    if (!dataUrl.startsWith('data:')) return;
    const canvas = this.canvasRef?.nativeElement;
    const ctx = this.ctx;
    if (!canvas || !ctx) return;
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      this.isEmpty.set(false);
    };
    img.src = dataUrl;
  }

  private startDraw(x: number, y: number): void {
    if (this.isLocked()) return;
    this.drawing = true;
    this.lastX = x;
    this.lastY = y;
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.beginPath();
    ctx.arc(x, y, Number(this.model()?.strokeWidth ?? 2) / 2, 0, Math.PI * 2);
    ctx.fillStyle = String(this.model()?.strokeColor ?? '#000000');
    ctx.fill();
    this.isEmpty.set(false);
  }

  private moveDraw(x: number, y: number): void {
    if (!this.drawing || this.isLocked()) return;
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.beginPath();
    ctx.moveTo(this.lastX, this.lastY);
    ctx.lineTo(x, y);
    ctx.strokeStyle = String(this.model()?.strokeColor ?? '#000000');
    ctx.lineWidth = Number(this.model()?.strokeWidth ?? 2);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    this.lastX = x;
    this.lastY = y;
  }

  private endDraw(): void {
    if (!this.drawing) return;
    this.drawing = false;
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) return;
    const fmt = String(this.model()?.exportFormat ?? 'png').toLowerCase();
    const mimeType = fmt === 'jpeg' ? 'image/jpeg' : 'image/png';
    const dataUrl = canvas.toDataURL(mimeType);
    this.commitValue(dataUrl);
  }

  private commitValue(val: string): void {
    this.model().value = val;
    const dataPath = String(this.model().dataPath ?? '').trim();
    if (dataPath) {
      void this.dataService.setValue(dataPath, val);
    }
    const runtimeContext: Record<string, unknown> = { value: val, item: null, row: null };
    const name = String(this.model().name ?? '').trim();
    if (name) runtimeContext[name] = val;
    void this.elementActionService.runActions(
      this.model(),
      this.model().events ?? [],
      'change' as ElementActionTrigger,
      runtimeContext,
    );
  }

  private getCanvasPos(clientX: number, clientY: number): { x: number; y: number } {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  private readonly onMouseDown = (e: MouseEvent): void => {
    e.preventDefault();
    const pos = this.getCanvasPos(e.clientX, e.clientY);
    this.startDraw(pos.x, pos.y);
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    const pos = this.getCanvasPos(e.clientX, e.clientY);
    this.moveDraw(pos.x, pos.y);
  };

  private readonly onMouseUp = (): void => {
    this.endDraw();
  };

  private readonly onTouchStart = (e: TouchEvent): void => {
    e.preventDefault();
    const touch = e.touches[0];
    if (!touch) return;
    const pos = this.getCanvasPos(touch.clientX, touch.clientY);
    this.startDraw(pos.x, pos.y);
  };

  private readonly onTouchMove = (e: TouchEvent): void => {
    e.preventDefault();
    const touch = e.touches[0];
    if (!touch) return;
    const pos = this.getCanvasPos(touch.clientX, touch.clientY);
    this.moveDraw(pos.x, pos.y);
  };

  private readonly onTouchEnd = (): void => {
    this.endDraw();
  };
}
