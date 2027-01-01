import { globSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { CARDS, GOOD_AT } from '../src/core/drill/cards';
import { INTERVIEWS } from '../src/core/interview';
import { COMPONENTS } from '../src/core/ops/components';
import { DIFFICULTY } from '../src/core/ops/difficulty';
import { FLOW_INFO } from '../src/core/ops/flows';
import { INSIDES } from '../src/core/ops/insides';
import { LEVELS } from '../src/core/ops/levels';
import { BANDS } from '../src/core/ops/call';
import { STAGES } from '../src/core/ops/reward';
import { SOLUTIONS } from '../src/core/ops/solutions';
import { LIBRARY } from '../src/core/ops/library';
import { TRAFFIC } from '../src/core/ops/traffic';
import { isIdentifier } from '../src/core/shared/i18n';

/** Fields that hold no words. */
const NOT_TEXT = new Set(['url', 'wires', 'copies', 'tapes', 'zone', 'short']);

/** Every text in a piece of content, in reading order. */
function textsIn(content: unknown): string[] {
  if (typeof content === 'string') return isIdentifier(content) ? [] : [content];
  if (typeof content !== 'object' || content === null) return [];
  return Object.entries(content).flatMap(([key, value]) =>
    // A unit can be a single word: 'machines'.
    key === 'unit' ? [String(value)] : NOT_TEXT.has(key) ? [] : textsIn(value),
  );
}

/** Every text that the code hands to `t`. */
function textsInCode(): string[] {
  const texts: string[] = [];
  const read = (argument: ts.Expression, place: string): void => {
    if (ts.isStringLiteralLike(argument)) texts.push(argument.text);
    else if (ts.isConditionalExpression(argument)) {
      read(argument.whenTrue, place);
      read(argument.whenFalse, place);
    } else if (!argument.getText().endsWith('.unit')) {
      throw new Error(`${place}: t() needs a text, or nobody can find it to translate it.`);
    }
  };
  for (const file of globSync('src/{client,core}/**/*.ts').sort()) {
    const source = ts.createSourceFile(
      file,
      readFileSync(file, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    );
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node) && node.expression.getText() === 't') {
        read(node.arguments[0]!, file);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return texts;
}

/** All the texts of the game in English, by the file that translates them. Each comes once. */
export function englishTexts(): Record<string, string[]> {
  const seen = new Set<string>();
  const once = (texts: string[]) => texts.filter((text) => !seen.has(text) && seen.add(text));
  return {
    game: once([
      ...textsInCode(),
      ...textsIn([
        COMPONENTS,
        INSIDES,
        TRAFFIC,
        FLOW_INFO,
        DIFFICULTY,
        STAGES,
        GOOD_AT,
        CARDS,
        BANDS,
      ]),
    ]),
    campaign: once(textsIn([LEVELS, SOLUTIONS])),
    library: once(textsIn(LIBRARY)),
    interviews: once(textsIn(INTERVIEWS)),
  };
}
