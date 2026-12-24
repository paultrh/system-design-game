/** Writes the documentation that comes from the data of the game: `npm run docs`. */
import { writeFileSync } from 'node:fs';
import { componentDocs } from './component-docs';

writeFileSync('docs/COMPONENTS.md', componentDocs());
