import globals from 'globals';
import pluginJs from '@eslint/js';
import tsEsLint from 'typescript-eslint';
import sonarjs from 'eslint-plugin-sonarjs';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import path from 'node:path';
import eslintPluginUnicorn from 'eslint-plugin-unicorn';
import sortImport from 'eslint-plugin-import';

import { fixupConfigRules, fixupPluginRules } from '@eslint/compat';

const OFF = 'off';
const ON = 'error';

const __filename = import.meta.url.replaceAll('file:', '');
const __dirname = path.dirname(__filename);

const common = {
  languageOptions: {
    globals: globals.node,
    parser: tsEsLint.parser,
    parserOptions: {
      project: 'tsconfig.json',
      tsconfigRootDir: __dirname,
      sourceType: 'module',
    },
  },
  plugins: {
    unicorn: eslintPluginUnicorn,
    import: fixupPluginRules(sortImport),
    ...eslintPluginPrettierRecommended.plugins,
    ...sonarjs.configs.recommended.plugins,
    ...flat(tsEsLint.configs.recommended).plugins,
  },
  settings: {
    ...sonarjs.configs.recommended.settings,
  },
  rules: {
    ...eslintPluginPrettierRecommended.rules,
    ...pluginJs.configs.recommended.rules,
    ...eslintPluginUnicorn.configs.recommended.rules,
    ...backCompatRules(sortImport, 'typescript').rules,
    ...sonarjs.configs.recommended.rules,
    ...flat(tsEsLint.configs.recommended).rules,
    // https://eslint.org/docs/rules/#suggestions
    'block-scoped-var': ON,
    'consistent-return': ON,
    curly: ON,
    eqeqeq: [ON, 'always'],
    'no-alert': ON,
    'no-bitwise': ON,
    'no-caller': ON,
    'no-case-declarations': ON,
    'no-console': OFF,
    'no-eq-null': ON,
    'no-eval': ON,
    'no-extra-bind': ON,
    'no-extra-label': ON,
    'no-floating-decimal': ON,
    'no-implicit-coercion': ON,
    'no-implicit-globals': ON,
    'no-implied-eval': ON,
    'no-invalid-this': ON,
    'no-iterator': ON,
    'no-labels': ON,
    'no-lone-blocks': ON,
    'no-new-func': ON,
    'no-new-wrappers': ON,
    'no-param-reassign': ON,
    'no-proto': ON,
    'no-return-assign': ON,
    'no-return-await': ON,
    'no-throw-literal': ON,
    'spaced-comment': ON,
    'array-callback-return': ON,
    'lines-between-class-members': [
      ON,
      'always',
      { exceptAfterSingleLine: true },
    ],
    // https://eslint.org/docs/rules/#layout-formatting
    'function-call-argument-newline': [ON, 'consistent'],
    'new-parens': ON,
    'no-trailing-spaces': ON,
    'padding-line-between-statements': [
      ON,
      {
        blankLine: 'any',
        prev: '*',
        next: 'return',
      },
      {
        blankLine: 'always',
        prev: 'function',
        next: 'function',
      },
    ],
    'space-before-function-paren': [
      ON,
      {
        anonymous: 'always',
        asyncArrow: 'always',
        named: 'never',
      },
    ],

    // https://eslint.org/docs/rules/#possible-problems
    'no-duplicate-imports': ON,
    'no-promise-executor-return': ON,
    'no-self-compare': ON,
    'no-unreachable-loop': ON,
    'no-undef': OFF,

    // https://typescript-eslint.io/rules/#supported-rules
    '@typescript-eslint/consistent-type-definitions': [ON, 'interface'],
    '@typescript-eslint/explicit-module-boundary-types': ON,
    '@typescript-eslint/member-ordering': [
      ON,
      {
        default: [
          'public-static-field',
          'protected-static-field',
          'private-static-field',
        ],
      },
    ],
    '@typescript-eslint/no-empty-interface': ON,
    '@typescript-eslint/no-floating-promises': ON,
    '@typescript-eslint/prefer-for-of': ON,
    '@typescript-eslint/no-non-null-assertion': ON,

    // https://typescript-eslint.io/rules/#extension-rules
    '@typescript-eslint/no-use-before-define': OFF,

    'no-unused-vars': OFF,
    '@typescript-eslint/no-unused-vars': [
      ON,
      {
        // varsIgnorePattern: '^_',
        argsIgnorePattern: '^_',
      },
    ],

    '@typescript-eslint/no-unsafe-assignment': OFF,
    '@typescript-eslint/no-explicit-any': OFF,

    // Unicorn
    'unicorn/no-null': OFF,
    'unicorn/prefer-string-replace-all': OFF,
    'unicorn/switch-case-braces': OFF,
    'unicorn/prefer-ternary': OFF,
    'unicorn/prevent-abbreviations': OFF,
    'unicorn/numeric-separators-style': OFF,
    'unicorn/number-literal-case': OFF,
    'unicorn/text-encoding-identifier-case': OFF,
    'unicorn/no-static-only-class': OFF,
    'unicorn/no-array-for-each': OFF,
    'unicorn/no-process-exit': OFF,
    'unicorn/prefer-top-level-await': OFF,
    'unicorn/no-array-reduce': OFF,
    'unicorn/no-array-push-push': OFF,
    'unicorn/consistent-function-scoping': OFF,
    'unicorn/no-abusive-eslint-disable': OFF,
    'unicorn/no-await-expression-member': OFF,
    'unicorn/prefer-module': OFF,
    'unicorn/no-for-loop': OFF,
    'unicorn/new-for-builtins': OFF,
    'unicorn/no-useless-undefined': OFF,
    'unicorn/expiring-todo-comments': OFF,
    'sonarjs/no-empty-function': OFF,
    'sonarjs/no-unused-expressions': OFF,
    'sonarjs/new-cap': OFF,
    'sonarjs/no-clear-text-protocols': OFF,
    'sonarjs/sonar-no-fallthrough': OFF,
    'sonarjs/no-alphabetical-sort': OFF,


    'import/no-named-as-default': OFF,
    'import/no-named-as-default-member': OFF,
    'import/no-unresolved': OFF,
    'import/order': [
      ON,
      {
        groups: [
          'builtin', // Built-in imports (come from NodeJS native) go first
          'external', // <- External imports
          'internal', // <- Absolute imports
          ['sibling', 'parent'], // <- Relative imports, the sibling and parent types they can be mingled together
          'index', // <- index imports
          'unknown', // <- unknown
        ],
        'newlines-between': 'always',
        alphabetize: {
          /* sort in ascending order. Options: ["ignore", "asc", "desc"] */
          order: 'asc',
          /* ignore case. Options: [true, false] */
          caseInsensitive: true,
        },
      },
    ],


    '@typescript-eslint/unbound-method': ON,
    '@typescript-eslint/no-empty-function': ON,
    '@typescript-eslint/no-unsafe-argument': ON,
    '@typescript-eslint/no-var-requires': ON,
    '@typescript-eslint/no-unsafe-call': ON,
    '@typescript-eslint/no-unsafe-return': ON,
    '@typescript-eslint/no-unsafe-member-access': ON,
    'sonarjs/no-duplicate-string': OFF,
    'sonarjs/no-hardcoded-ip': ON,
    'sonarjs/no-empty-test-file': ON,
    'sonarjs/different-types-comparison': ON,
    'sonarjs/no-os-command-from-path': ON,
    'unicorn/no-anonymous-default-export': ON,
    'sonarjs/no-nested-functions':ON,

    'sonarjs/prefer-nullish-coalescing': OFF, // Temporary
  },
};

export default [
  {
    ...common,
    files: ['**/*.ts'],
    ignores: [
      'dist/**/*',
      'coverage/**/*',
      'node_modules/**/*',
      'prisma/generated/**/*',
      '**/*.spec.ts',
      '**/*.test.ts',
    ],
    rules: {
      ...common.rules,
    },
  },
  {
    ...common,
    files: ['**/*.spec.ts', '**/*.test.ts'],
    ignores: [
      'dist/**/*',
      'coverage/**/*',
      'node_modules/**/*',
    ],
    rules:{
      ...common.rules,
      // Overridden for tests
      'sonarjs/no-hardcoded-passwords': OFF,
      '@typescript-eslint/unbound-method': OFF,
      '@typescript-eslint/no-empty-function': OFF,
      '@typescript-eslint/no-unsafe-argument': OFF,
      '@typescript-eslint/no-var-requires': OFF,
      '@typescript-eslint/no-unsafe-call': OFF,
      '@typescript-eslint/no-unsafe-return': OFF,
      '@typescript-eslint/no-unsafe-member-access': OFF,
      'sonarjs/no-hardcoded-ip': OFF,
      'sonarjs/no-empty-test-file': OFF,
      'sonarjs/different-types-comparison': OFF,
      'sonarjs/no-os-command-from-path': OFF,
      'unicorn/no-anonymous-default-export': OFF,
      'sonarjs/no-nested-functions':OFF
    }
  },
];

function backCompatRules(plugin, key) {
  return { rules: fixupConfigRules(plugin)[0].configs[key].rules };
}

function flat(array) {
  let out = {};
  for (const entry of array) {
    out = {
      ...out,
      ...entry,
    };
  }
  return out;
}
