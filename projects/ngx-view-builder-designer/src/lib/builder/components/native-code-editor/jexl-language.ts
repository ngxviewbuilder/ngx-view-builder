import { StreamLanguage } from '@codemirror/language';
import { tags } from '@lezer/highlight';

export const jexlLanguage = StreamLanguage.define<null>({
  token(stream) {
    if (stream.eatSpace()) return null;

    // Element/field references: {name} or {nested.path}
    if (stream.peek() === '{') {
      stream.next();
      stream.eatWhile(/[^}\n]/);
      if (!stream.eol()) stream.next();
      return 'elementRef';
    }

    // Strings
    if (stream.peek() === '"' || stream.peek() === "'") {
      const quote = stream.next()!;
      while (!stream.eol()) {
        const ch = stream.next();
        if (ch === '\\') stream.next();
        else if (ch === quote) break;
      }
      return 'string';
    }

    // Numbers
    if (stream.match(/^[0-9]+(?:\.[0-9]+)?/)) return 'number';

    // Identifiers, keywords, function calls
    if (stream.match(/^[a-zA-Z_$][a-zA-Z0-9_$]*/)) {
      const token = stream.current();
      if (token === 'true' || token === 'false' || token === 'null') return 'keyword';
      if (stream.peek() === '(') return 'propertyName';
      return 'variableName';
    }

    // Two-char operators
    if (stream.match(/^(?:==|!=|<=|>=|&&|\|\|)/)) return 'operator';

    // Single-char operators
    if (stream.match(/^[+\-*/%^!<>?:]/)) return 'operator';

    // Punctuation
    if (stream.match(/^[.,()[\]]/)) return 'punctuation';

    stream.next();
    return null;
  },
  tokenTable: {
    elementRef: tags.special(tags.variableName),
  },
});
