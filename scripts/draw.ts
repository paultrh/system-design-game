/** Draws architectures from text: `npm run diagram docs/diagrams/url-shortener.json`. See AGENTS.md. */
import { readFileSync, writeFileSync } from 'node:fs';
import { drawDiagram } from './diagram';

const files = process.argv.slice(2);
if (files.length === 0) throw new Error('Say which file: npm run diagram my-system.json');

for (const file of files) {
  const drawn = drawDiagram(JSON.parse(readFileSync(file, 'utf8')));
  if ('svg' in drawn) {
    const picture = file.replace(/(\.json)?$/, '.svg');
    writeFileSync(picture, drawn.svg);
    console.log([`${picture} is drawn.`, ...drawn.notes].join('\n- '));
  } else {
    console.error(`${file}:\n${drawn.problems.map((problem) => `- ${problem}`).join('\n')}`);
    process.exitCode = 1;
  }
}
