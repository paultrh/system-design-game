import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** The rules may not know where they run. This one is part of the language in all but name. */
const PLATFORM = Object.keys({ ...globals.browser, ...globals.node }).filter(
  (name) => name !== 'structuredClone',
);

const UNSAFE_HTML = {
  group: ['lit/directives/unsafe-*', 'lit/static-html*'],
  message: 'Templates escape what they show. Keep it that way.',
};
const ONLY_ZOD = {
  regex: '^(?!\\.|zod$)',
  message: 'The only package that src/core may use is zod.',
};

/** Forbids files in `src/<folder>` to import what `pattern` says, or from folders called `others`. */
const layer = (folder, pattern, ...others) => ({
  files: [`src/${folder}/**/*.ts`],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          pattern,
          ...others.map((other) => ({
            group: [`**/${other}/**`],
            message: `src/${folder} must not depend on this. See docs/ARCHITECTURE.md.`,
          })),
        ],
      },
    ],
  },
});

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'test-results', 'playwright-report'] },
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      eqeqeq: 'error',
      'no-eval': 'error',
      'no-new-func': 'error',
      // Too many ways through one function: name its parts, and call them.
      complexity: ['error', 20],
    },
  },
  {
    // These need type information. They catch forgotten `await`s, which types alone do not.
    files: ['**/*.ts'],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-implied-eval': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
    },
  },
  {
    // The same seed gives the same outage to everybody, and lets tests replay it.
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...PLATFORM.map((name) => ({ name, message: 'Core has no browser and no server.' })),
        { name: 'Date', message: 'Core has no clock; count ticks.' },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use core/shared/rng, which has a seed.' },
      ],
    },
  },
  {
    files: ['src/client/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'MemberExpression[property.name=/^(innerHTML|outerHTML|insertAdjacentHTML|srcdoc)$/]',
          message: 'Use a Lit template, which escapes what it shows.',
        },
      ],
    },
  },
  // Who may import whom. A later entry replaces an earlier one for the same file.
  layer('core/shared', ONLY_ZOD, 'client', 'interview', 'ops'),
  layer('core/ops', ONLY_ZOD, 'client', 'interview'),
  layer('core/interview', ONLY_ZOD, 'client'),
  layer('client', UNSAFE_HTML),
  layer('client/ui', UNSAFE_HTML, 'interview'),
  layer('client/ops', UNSAFE_HTML, 'interview'),
);
