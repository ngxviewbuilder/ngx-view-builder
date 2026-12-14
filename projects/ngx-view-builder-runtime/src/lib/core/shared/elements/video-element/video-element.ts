import { NgStyle } from '@angular/common';
import {
  AfterViewChecked,
  Component,
  ElementRef,
  Renderer2,
  ViewChild,
  computed,
  inject,
  input,
  ChangeDetectionStrategy,
} from '@angular/core';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { VideoModel } from '../../models/elements/video.model';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';
import { MarkupSecurityService } from '../../services/markup-security.service';

import { createElementTestId } from '../../utils/element-test-id';
@Component({
  selector: 'video-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ElementWrapper, DynamicTextPipe, NgStyle, UiTranslatePipe],
  templateUrl: './video-element.html',
  styleUrl: './video-element.scss',
})
export class VideoElement implements AfterViewChecked {
  model = input.required<VideoModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-video', 'video');

  private markupSecurityService = inject(MarkupSecurityService);
  private renderer = inject(Renderer2);
  private lastIframeSignature: string | null = null;

  @ViewChild('iframeHost') iframeHostRef?: ElementRef<HTMLDivElement>;

  frameStyle = computed<Record<string, string>>(() => {
    const radius = this.normalizeSize(this.model()?.radius, '12px');
    const aspectRatio = this.resolveAspectRatio();
    const height = aspectRatio ? null : this.normalizeSize(this.model()?.frameHeight, '360px');
    return {
      ...(aspectRatio ? { 'aspect-ratio': aspectRatio } : {}),
      ...(height ? { height } : {}),
      'border-radius': radius,
      ...(this.model()?.borderless ? { border: '0' } : {}),
      ...(this.model()?.shadow ? { 'box-shadow': '0 16px 32px rgba(15, 23, 42, 0.18)' } : {}),
      ...(String(this.model()?.backgroundColor ?? '').trim()
        ? { background: String(this.model()?.backgroundColor ?? '').trim() }
        : {}),
    };
  });

  ngAfterViewChecked(): void {
    this.syncEmbedIframe();
  }

  resolveProvider(): 'youtube' | 'embed' | 'file' {
    const provider = String(this.model()?.provider ?? 'youtube')
      .trim()
      .toLowerCase();
    if (provider === 'embed' || provider === 'file') {
      return provider;
    }
    return 'youtube';
  }

  resolveVideoSrc(raw: string | null | undefined): string | null {
    const normalized = String(raw ?? '').trim();
    if (!normalized) {
      return null;
    }
    if (/^data:/i.test(normalized)) {
      return normalized;
    }
    return this.markupSecurityService.sanitizeNavigationUrl(normalized);
  }

  resolveEmbedSrc(raw: string | null | undefined): string | null {
    const normalized = String(raw ?? '').trim();
    if (!normalized) {
      return null;
    }
    if (this.resolveProvider() === 'youtube') {
      return this.buildYoutubeEmbedUrl(normalized);
    }
    return this.markupSecurityService.sanitizeIframeUrl(normalized);
  }

  resolveIframeAllow(): string {
    const customAllow = String(this.model()?.allow ?? '').trim();
    if (customAllow) {
      return customAllow;
    }
    return 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
  }

  private syncEmbedIframe(): void {
    const host = this.iframeHostRef?.nativeElement ?? null;
    if (!host) {
      this.lastIframeSignature = null;
      return;
    }
    const signature = JSON.stringify({
      src: host.dataset['src'] ?? '',
      title: host.dataset['title'] ?? '',
      loading: host.dataset['loading'] ?? '',
      referrerpolicy: host.dataset['referrerpolicy'] ?? '',
      allow: host.dataset['allow'] ?? '',
      allowfullscreen: host.dataset['allowfullscreen'] ?? '',
    });
    if (signature === this.lastIframeSignature) {
      return;
    }
    this.lastIframeSignature = signature;
    this.clearHost(host);

    const src = String(host.dataset['src'] ?? '').trim();
    if (!src) {
      return;
    }

    const iframe = this.renderer.createElement('iframe') as HTMLIFrameElement;
    this.renderer.addClass(iframe, 'nvb-video__media');
    this.renderer.setAttribute(iframe, 'src', src);
    this.renderer.setAttribute(
      iframe,
      'title',
      String(host.dataset['title'] ?? '').trim() || 'Video',
    );

    const loading = String(host.dataset['loading'] ?? '').trim();
    if (loading) {
      this.renderer.setAttribute(iframe, 'loading', loading);
    }

    const referrerPolicy = String(host.dataset['referrerpolicy'] ?? '').trim();
    if (referrerPolicy) {
      this.renderer.setAttribute(iframe, 'referrerpolicy', referrerPolicy);
    }

    const allow = String(host.dataset['allow'] ?? '').trim();
    if (allow) {
      this.renderer.setAttribute(iframe, 'allow', allow);
    }

    if (String(host.dataset['allowfullscreen'] ?? '').trim() === 'true') {
      this.renderer.setAttribute(iframe, 'allowfullscreen', '');
    }

    this.renderer.appendChild(host, iframe);
  }

  private buildYoutubeEmbedUrl(raw: string): string | null {
    const videoId = this.extractYoutubeVideoId(raw);
    if (!videoId) {
      return null;
    }
    const domain = this.model().privacyMode
      ? 'https://www.youtube-nocookie.com'
      : 'https://www.youtube.com';
    const params = new URLSearchParams();
    params.set('rel', this.model().showRelated ? '1' : '0');
    params.set('playsinline', this.model().playsInline ? '1' : '0');
    params.set('controls', this.model().controls ? '1' : '0');
    if (this.model().autoplay) {
      params.set('autoplay', '1');
    }
    if (this.model().muted) {
      params.set('mute', '1');
    }
    if (this.model().loop) {
      params.set('loop', '1');
      params.set('playlist', videoId);
    }
    const startAt = this.normalizeSeconds(this.model().startAt);
    const endAt = this.normalizeSeconds(this.model().endAt);
    if (startAt !== null) {
      params.set('start', String(startAt));
    }
    if (endAt !== null) {
      params.set('end', String(endAt));
    }
    return `${domain}/embed/${videoId}?${params.toString()}`;
  }

  private extractYoutubeVideoId(raw: string): string | null {
    const normalized = raw.trim();
    if (!normalized) {
      return null;
    }
    if (/^[a-zA-Z0-9_-]{11}$/.test(normalized)) {
      return normalized;
    }
    try {
      const parsed = new URL(normalized);
      if (parsed.hostname.includes('youtu.be')) {
        return parsed.pathname.replace(/\//g, '').trim() || null;
      }
      if (parsed.hostname.includes('youtube.com')) {
        const embedId = parsed.pathname.match(/\/embed\/([a-zA-Z0-9_-]{11})/);
        if (embedId?.[1]) {
          return embedId[1];
        }
        const watchId = parsed.searchParams.get('v');
        if (watchId && /^[a-zA-Z0-9_-]{11}$/.test(watchId)) {
          return watchId;
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  private normalizeSeconds(value: unknown): number | null {
    const normalized = String(value ?? '').trim();
    if (!normalized) {
      return null;
    }
    const parsed = Number(normalized);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return null;
    }
    return Math.floor(parsed);
  }

  private resolveAspectRatio(): string | null {
    const normalized = String(this.model()?.aspectRatio ?? '16 / 9').trim();
    if (!normalized || normalized.toLowerCase() === 'auto') {
      return null;
    }
    return normalized;
  }

  private normalizeSize(value: unknown, fallback: string): string {
    const normalized = String(value ?? '').trim();
    if (!normalized) {
      return fallback;
    }
    if (/^-?\d+(\.\d+)?$/.test(normalized)) {
      return `${normalized}px`;
    }
    return normalized;
  }

  private clearHost(host: HTMLElement): void {
    while (host.firstChild) {
      this.renderer.removeChild(host, host.firstChild);
    }
  }
}
