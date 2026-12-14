import type { IRow, IStructure } from '../interfaces/structure.interface';

type ElementMap = Record<string, Record<string, unknown>>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

interface SourceMap {
  map: ElementMap;
  path: string;
}

/**
 * Moves the definitions of everything laid out inside an object panel from the map they
 * are in into that panel's `template`, nested panels included, and moves translations
 * keyed by the old schema path (`elements.city.label` -> `elements.address.template.city.label`).
 *
 * A child can be misplaced in the root `elements` (the pre-0.10 shape, or an agent that
 * sent it top-level) or in the template of the container around the object panel (a
 * designer before 0.10.1 put what was dropped into a nested object panel there).
 *
 * The AI command API runs this after every batch and the renderer on every structure it
 * loads. Running it on a structure that is already in shape changes nothing.
 */
export function moveObjectPanelChildrenIntoTemplates(structure: IStructure): IStructure {
  moveMisplacedChildren(structure);
  return structure;
}

/**
 * The same repair without touching the input: returns the input itself when nothing was
 * misplaced, otherwise a repaired copy.
 */
export function normalizeObjectPanelTemplates(structure: IStructure): IStructure {
  if (!structure || typeof structure !== 'object') {
    return structure;
  }

  const copy = JSON.parse(JSON.stringify(structure)) as IStructure;

  return moveMisplacedChildren(copy) > 0 ? copy : structure;
}

function moveMisplacedChildren(structure: IStructure): number {
  const root = (structure.elements ?? {}) as unknown as ElementMap;
  const moves: { from: string; to: string }[] = [];

  const walkRows = (
    rows: IRow[] | undefined,
    sources: SourceMap[],
    target: ElementMap,
    targetPath: string,
  ): void => {
    (rows ?? []).forEach((row) => {
      (row?.columns ?? []).forEach((column) => {
        const name = String(column?.elementRef ?? '').trim();
        if (!name) {
          return;
        }

        let element = target[name];
        if (!element) {
          const source = sources.find((candidate) => candidate.map !== target && isRecord(candidate.map[name]));
          if (source) {
            element = source.map[name];
            target[name] = element;
            delete source.map[name];
            moves.push({ from: `${source.path}.${name}`, to: `${targetPath}.${name}` });
          }
        }

        let childSources = sources;
        let childTarget = target;
        let childTargetPath = targetPath;

        if (element?.['type'] === 'objectPanel') {
          if (!isRecord(element['template'])) {
            element['template'] = {};
          }
          childTarget = element['template'] as ElementMap;
          childTargetPath = `${targetPath}.${name}.template`;
          // Its children may sit next to it, in the map that holds the panel itself.
          childSources = [{ map: target, path: targetPath }, ...sources];
        } else if (element?.['type'] === 'dynamicPanel' && isRecord(element['template'])) {
          childTarget = element['template'] as ElementMap;
          childTargetPath = `${targetPath}.${name}.template`;
          childSources = [{ map: childTarget, path: childTargetPath }];
        }

        walkRows(column?.rows, childSources, childTarget, childTargetPath);
        Object.values(column?.tabRows ?? {}).forEach((tabRows) =>
          walkRows(tabRows, childSources, childTarget, childTargetPath),
        );
      });
    });
  };

  (structure.pages ?? []).forEach((page) =>
    walkRows(page?.rows, [{ map: root, path: 'elements' }], root, 'elements'),
  );

  const texts = structure.localization?.texts;
  if (moves.length > 0 && isRecord(texts)) {
    Object.values(texts).forEach((languageTexts) => {
      if (!isRecord(languageTexts)) {
        return;
      }
      Object.keys(languageTexts).forEach((key) => {
        const move = moves.find((m) => key === m.from || key.startsWith(`${m.from}.`));
        if (move) {
          languageTexts[move.to + key.slice(move.from.length)] = languageTexts[key];
          delete languageTexts[key];
        }
      });
    });
  }

  return moves.length;
}
