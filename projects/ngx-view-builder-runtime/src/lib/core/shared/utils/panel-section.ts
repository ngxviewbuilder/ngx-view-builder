/**
 * A panel can act as a page section: a full width band with its own background, and the
 * content centred inside it at a readable width. This is what web pages are made of (hero,
 * features, call to action), and it works in every render mode, best in `canvas`.
 *
 * The content is centred with side padding of `max(gutter, (100% - width) / 2)` rather than
 * an extra wrapper element, so the panel keeps the same DOM in the builder and the runtime.
 */

export type PanelSectionTheme = 'light' | 'dark';

export interface IPanelSectionLayout {
  active: boolean;
  theme: PanelSectionTheme;
  style: Record<string, string | null>;
}

const DEFAULT_CONTENT_WIDTH = '1120px';
const DEFAULT_PADDING_Y = 'clamp(48px, 8vw, 96px)';
const DEFAULT_GUTTER = '24px';

export function resolvePanelSectionLayout(
  model: Record<string, unknown> | null | undefined,
): IPanelSectionLayout {
  const source = model ?? {};
  if (!source['sectionMode']) {
    return { active: false, theme: 'light', style: {} };
  }
  const theme: PanelSectionTheme = source['sectionTheme'] === 'dark' ? 'dark' : 'light';
  const contentWidth = cssSize(source['sectionContentWidth']) ?? DEFAULT_CONTENT_WIDTH;
  const paddingY = cssSize(source['sectionPaddingY']) ?? DEFAULT_PADDING_Y;
  const minHeight = cssSize(source['sectionMinHeight']);
  const image = String(source['backgroundImage'] ?? '').trim();
  const overlay = String(source['backgroundOverlayColor'] ?? '').trim();
  const layers: string[] = [];
  if (image) {
    // A flat overlay over the photo keeps text on it readable.
    if (overlay) {
      layers.push(`linear-gradient(${overlay}, ${overlay})`);
    }
    layers.push(`url("${image.replace(/"/g, '\\"')}")`);
  }
  const align = String(source['sectionVerticalAlign'] ?? '').trim();
  return {
    active: true,
    theme,
    style: {
      width: '100%',
      'box-sizing': 'border-box',
      padding: `${paddingY} max(${DEFAULT_GUTTER}, calc((100% - ${contentWidth}) / 2))`,
      'min-height': minHeight,
      display: minHeight ? 'flex' : null,
      'flex-direction': minHeight ? 'column' : null,
      'justify-content': minHeight
        ? align === 'end'
          ? 'flex-end'
          : align === 'start'
            ? 'flex-start'
            : 'center'
        : null,
      border: '0',
      'border-radius': cssSize(source['panelRadius']) ?? '0',
      'box-shadow': 'none',
      'background-color':
        String(source['panelBackgroundColor'] ?? '').trim() ||
        (theme === 'dark' ? 'var(--nvb-color-neutral-000)' : 'transparent'),
      'background-image': layers.length ? layers.join(', ') : null,
      'background-size': image ? 'cover' : null,
      'background-position': image ? 'center' : null,
      color: 'var(--nvb-color-neutral-900)',
      // Elements inside a section get the configured spacing back, even on a canvas
      // where the outer level runs edge to edge.
      '--nvb-form-element-spacing': 'var(--nvb-section-element-spacing, 16px)',
    },
  };
}

function cssSize(value: unknown): string | null {
  const text = String(value ?? '').trim();
  if (!text) {
    return null;
  }
  return /^-?\d+(\.\d+)?$/.test(text) ? `${text}px` : text;
}
