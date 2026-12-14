import type {
  IViewLogicRule,
  ViewLogicKind,
} from '@ngxviewbuilder/plugin-shared';
import { ILogicMapLayout, NODE_HEIGHT, NODE_WIDTH } from './logic-map-layout';

/** The validated categorical steps, light and dark; mirrors the variables in logic-map.scss. */
export const LOGIC_KIND_COLORS: Record<'light' | 'dark', Record<ViewLogicKind, string>> = {
  light: {
    visibility: '#2a78d6',
    value: '#eb6834',
    reset: '#eb6834',
    data: '#1baf7a',
    required: '#eda100',
    validation: '#e87ba4',
    locked: '#008300',
    action: '#4a3aa7',
  },
  dark: {
    visibility: '#3987e5',
    value: '#d95926',
    reset: '#d95926',
    data: '#199e70',
    required: '#c98500',
    validation: '#d55181',
    locked: '#008300',
    action: '#9085e9',
  },
};

const DASH: Record<ViewLogicKind, string> = {
  visibility: '',
  required: '7 4',
  locked: '9 3 2 3',
  value: '',
  reset: '4 3',
  validation: '2 3',
  data: '',
  action: '12 4',
};

/**
 * A standalone SVG of the map as laid out, with a legend, for pasting into a wiki page or
 * a ticket. Text is measured with a canvas so long labels end in an ellipsis instead of
 * spilling over the card.
 */
export function buildLogicMapSvg(
  layout: ILogicMapLayout,
  rulesByOwner: Map<string, IViewLogicRule[]>,
  dark: boolean,
  /** The legend's words for a link type, in the builder's language. */
  legendLabel: (kind: ViewLogicKind) => string,
): string {
  const colors = LOGIC_KIND_COLORS[dark ? 'dark' : 'light'];
  const surface = dark ? '#1a1a19' : '#fcfcfb';
  const card = dark ? '#252524' : '#ffffff';
  const border = dark ? '#3d3d3b' : '#d4d4d1';
  const text = dark ? '#ffffff' : '#0b0b0b';
  const muted = dark ? '#c3c2b7' : '#52514e';
  const font = 'Inter, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  const pad = 32;
  const usedKinds = Array.from(new Set(layout.links.flatMap((link) => link.kinds)));
  const legendHeight = usedKinds.length > 0 ? 40 : 0;
  const width = layout.width + pad * 2;
  const height = layout.height + pad * 2 + legendHeight;
  const fit = textFitter();

  const markers = usedKinds
    .map(
      (kind) =>
        `<marker id="a-${kind}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="${colors[kind]}"/></marker>`,
    )
    .join('');

  const links = layout.links
    .map((link) => {
      const kind = link.kinds[0];
      const dash = DASH[kind] || (link.backward ? '6 4' : '');
      return `<path d="${link.path}" fill="none" stroke="${colors[kind]}" stroke-width="2" ${dash ? `stroke-dasharray="${dash}"` : ''} marker-end="url(#a-${kind})"/>`;
    })
    .join('');

  const nodes = layout.nodes
    .map(({ node, x, y }) => {
      const missing = node.kind === 'missing';
      const rules = rulesByOwner.get(node.id)?.length ?? 0;
      const title = fit(node.label, NODE_WIDTH - (rules ? 52 : 24), `600 13px ${font}`);
      const subtitle = fit(
        `${node.typeLabel ?? ''}${node.kind === 'element' ? ` · ${node.name}` : ''}`,
        NODE_WIDTH - 24,
        `400 11px ${font}`,
      );
      return [
        `<g transform="translate(${x} ${y})">`,
        `<rect width="${NODE_WIDTH}" height="${NODE_HEIGHT}" rx="8" fill="${card}" stroke="${missing ? '#d03b3b' : border}" ${missing ? 'stroke-dasharray="5 3"' : ''}/>`,
        node.context
          ? `<text x="12" y="17" font-family='${font}' font-size="10.5" font-weight="600" fill="${dark ? '#6ea3ec' : '#2c5aa0'}">${escapeXml(fit(node.context, NODE_WIDTH - 24, `600 10.5px ${font}`))}</text>`
          : '',
        `<text x="12" y="${node.context ? 34 : 27}" font-family='${font}' font-size="13" font-weight="600" fill="${text}">${escapeXml(title)}</text>`,
        `<text x="12" y="${node.context ? 51 : 45}" font-family='${font}' font-size="11" fill="${missing ? '#d03b3b' : muted}">${escapeXml(subtitle)}</text>`,
        rules
          ? `<g transform="translate(${NODE_WIDTH - 36} ${NODE_HEIGHT / 2 - 9})"><rect width="26" height="18" rx="9" fill="${dark ? '#333331' : '#f0f0ee'}"/><text x="13" y="13" text-anchor="middle" font-family='${font}' font-size="11" font-weight="600" fill="${muted}">${rules}</text></g>`
          : '',
        '</g>',
      ].join('');
    })
    .join('');

  let legendX = pad;
  const legend = usedKinds
    .map((kind) => {
      const label = legendLabel(kind);
      const item = `<g transform="translate(${legendX} ${height - 24})"><line x1="0" y1="0" x2="22" y2="0" stroke="${colors[kind]}" stroke-width="2" ${DASH[kind] ? `stroke-dasharray="${DASH[kind]}"` : ''}/><text x="28" y="4" font-family='${font}' font-size="11" fill="${muted}">${escapeXml(label)}</text></g>`;
      legendX += 40 + fit.measure(label, `400 11px ${font}`);
      return item;
    })
    .join('');

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<defs>${markers}</defs>`,
    `<rect width="100%" height="100%" fill="${surface}"/>`,
    `<g transform="translate(${pad} ${pad})">${links}${nodes}</g>`,
    legend,
    '</svg>',
  ].join('');
}

function textFitter(): ((value: string, max: number, font: string) => string) & {
  measure: (value: string, font: string) => number;
} {
  const context = document.createElement('canvas').getContext('2d');
  const measure = (value: string, font: string): number => {
    if (!context) {
      return value.length * 7;
    }
    context.font = font;
    return context.measureText(value).width;
  };
  const fit = (value: string, max: number, font: string): string => {
    if (measure(value, font) <= max) {
      return value;
    }
    let low = 0;
    let high = value.length;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (measure(`${value.slice(0, middle)}…`, font) <= max) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }
    return `${value.slice(0, low).trimEnd()}…`;
  };
  return Object.assign(fit, { measure });
}

function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, (char) => `&#${char.charCodeAt(0)};`);
}
