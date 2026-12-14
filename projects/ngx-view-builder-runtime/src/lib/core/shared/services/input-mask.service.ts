import { Injectable } from '@angular/core';

type MaskType =
  | 'none'
  | 'phoneLt'
  | 'phoneIntl'
  | 'personalCodeLt'
  | 'date'
  | 'time'
  | 'dateTime'
  | 'digits'
  | 'custom';

@Injectable({
  providedIn: 'root',
})
export class InputMaskService {
  private readonly tokenPatterns: Record<string, RegExp> = {
    '#': /\d/,
    A: /[A-Za-z]/,
    '*': /[A-Za-z0-9]/,
  };

  private builtInMasks: Record<Exclude<MaskType, 'none' | 'custom'>, string> = {
    phoneLt: '+370 ########',
    phoneIntl: '+###############',
    personalCodeLt: '###########',
    date: '####-##-##',
    time: '##:##',
    dateTime: '####-##-## ##:##',
    digits: '############################',
  };

  registerBuiltInMask(name: string, pattern: string): void {
    const normalizedName = String(name ?? '').trim();
    const normalizedPattern = String(pattern ?? '').trim();
    if (!normalizedName || !normalizedPattern) {
      return;
    }
    this.builtInMasks = {
      ...this.builtInMasks,
      [normalizedName as Exclude<MaskType, 'none' | 'custom'>]: normalizedPattern,
    };
  }

  applyMask(rawValue: string, maskType: unknown, customPattern?: string): string {
    const input = String(rawValue ?? '');
    const type = String(maskType ?? 'none').trim() as MaskType;
    const pattern = this.resolvePattern(type, customPattern);
    if (!pattern) {
      return input;
    }
    const source = this.stripPatternPrefixLiterals(input.replace(/[^0-9A-Za-z]/g, ''), pattern);
    if (!source) {
      const staticPrefix = this.extractLeadingStaticPrefix(pattern);
      if (staticPrefix && input.trim().length > 0) {
        return staticPrefix;
      }
      return '';
    }
    let sourceIndex = 0;
    let output = '';
    for (let i = 0; i < pattern.length; i++) {
      const patternChar = pattern[i];
      const tokenRegex = this.tokenPatterns[patternChar];
      if (tokenRegex) {
        let matched = '';
        while (sourceIndex < source.length) {
          const nextChar = source[sourceIndex++];
          if (tokenRegex.test(nextChar)) {
            matched = nextChar;
            break;
          }
        }
        if (!matched) {
          break;
        }
        output += matched;
        continue;
      }
      if (!this.shouldAppendStaticCharacter(pattern, i, output, sourceIndex, source.length)) {
        continue;
      }
      output += patternChar;
    }
    return output;
  }

  private resolvePattern(maskType: MaskType, customPattern?: string): string {
    if (maskType === 'none') {
      return '';
    }
    if (maskType === 'custom') {
      return String(customPattern ?? '').trim();
    }
    return this.builtInMasks[maskType as Exclude<MaskType, 'none' | 'custom'>] ?? '';
  }

  private shouldAppendStaticCharacter(
    pattern: string,
    index: number,
    output: string,
    sourceIndex: number,
    sourceLength: number,
  ): boolean {
    if (output.length > 0) {
      return true;
    }
    if (sourceIndex >= sourceLength) {
      return false;
    }
    for (let i = index + 1; i < pattern.length; i++) {
      if (this.tokenPatterns[pattern[i]]) {
        return true;
      }
    }
    return false;
  }

  private stripPatternPrefixLiterals(source: string, pattern: string): string {
    const normalizedSource = String(source ?? '');
    if (!normalizedSource) {
      return '';
    }
    const literalPrefix = this.extractLeadingLiteralAlphaNumeric(pattern);
    if (!literalPrefix) {
      return normalizedSource;
    }
    if (normalizedSource.startsWith(literalPrefix)) {
      return normalizedSource.slice(literalPrefix.length);
    }
    return normalizedSource;
  }

  private extractLeadingLiteralAlphaNumeric(pattern: string): string {
    const staticPrefix = this.extractLeadingStaticPrefix(pattern);
    if (!staticPrefix) {
      return '';
    }
    return staticPrefix.replace(/[^0-9A-Za-z]/g, '');
  }

  private extractLeadingStaticPrefix(pattern: string): string {
    let output = '';
    for (let i = 0; i < pattern.length; i++) {
      const char = pattern[i];
      if (this.tokenPatterns[char]) {
        break;
      }
      output += char;
    }
    return output;
  }
}
