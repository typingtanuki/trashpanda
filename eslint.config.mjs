import {fixupConfigRules, fixupPluginRules} from '@eslint/compat';
import sortImport from 'eslint-plugin-import';
import sonarjs from 'eslint-plugin-sonarjs';
import eslintPluginUnicorn from 'eslint-plugin-unicorn';
import globals from 'globals';
import tsEsLint from 'typescript-eslint';

function jsRules() {
    return {
        ...eslintPluginUnicorn.configs.recommended.rules,
        ...sonarjs.configs.recommended.rules,

        'block-scoped-var': 'error',
        'consistent-return': 'error',
        curly: 'error',
        eqeqeq: ['error', 'always'],
        'no-alert': 'error',
        'no-bitwise': 'error',
        'no-caller': 'error',
        'no-case-declarations': 'error',
        'no-console': 'off',
        'no-eq-null': 'error',
        'no-eval': 'error',
        'no-extra-bind': 'error',
        'no-extra-label': 'error',
        'no-floating-decimal': 'error',
        'no-implicit-coercion': 'error',
        'no-implicit-globals': 'error',
        'no-implied-eval': 'error',
        'no-invalid-this': 'error',
        'no-iterator': 'error',
        'no-labels': 'error',
        'no-lone-blocks': 'error',
        'no-new-func': 'error',
        'no-new-wrappers': 'error',
        'no-param-reassign': 'error',
        'no-proto': 'error',
        'no-return-assign': 'error',
        'no-return-await': 'error',
        'no-throw-literal': 'error',
        'spaced-comment': 'error',
        'array-callback-return': 'error',
        'lines-between-class-members': [
            'error',
            'always',
            {exceptAfterSingleLine: true},
        ],
        // https://eslint.org/docs/rules/#layout-formatting
        'function-call-argument-newline': ['error', 'consistent'],
        'new-parens': 'error',
        'no-trailing-spaces': 'error',
        'padding-line-between-statements': [
            'error',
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
            'error',
            {
                anonymous: 'always',
                asyncArrow: 'always',
                named: 'never',
            },
        ],

        // https://eslint.org/docs/rules/#possible-problems
        'no-duplicate-imports': 'error',
        'no-promise-executor-return': 'error',
        'no-self-compare': 'error',
        'no-unreachable-loop': 'error',
        'no-undef': 'off',

        ...esLintRules('unicorn', {
            'no-null': 'off',
            'prefer-string-replace-all': 'off',
            'switch-case-braces': 'off',
            'prefer-ternary': 'off',
            'prevent-abbreviations': 'off',
            'numeric-separators-style': 'off',
            'number-literal-case': 'off',
            'text-encoding-identifier-case': 'off',
            'no-static-only-class': 'off',
            'no-array-for-each': 'off',
            'no-process-exit': 'off',
            'prefer-top-level-await': 'off',
            'no-array-reduce': 'off',
            'no-array-push-push': 'off',
            'consistent-function-scoping': 'off',
            'no-abusive-eslint-disable': 'off',
            'no-await-expression-member': 'off',
            'prefer-module': 'off',
            'no-for-loop': 'off',
            'new-for-builtins': 'off',
            'no-useless-undefined': 'off',
            'expiring-todo-comments': 'off',
            'no-anonymous-default-export': 'error',
            'prefer-global-this': 'off',
        }),

        ...esLintRules('import', {
            'no-named-as-default': 'off',
            'no-named-as-default-member': 'off',
            'no-unresolved': 'off',
            order: [
                'error',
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
        }),

        ...esLintRules('sonarjs', {
            'no-empty-function': 'off',
            'no-unused-expressions': 'off',
            'new-cap': 'off',
            'no-clear-text-protocols': 'off',
            'sonar-no-fallthrough': 'off',
            'no-alphabetical-sort': 'off',
            'no-duplicate-string': 'off',
            'no-hardcoded-ip': 'error',
            'no-empty-test-file': 'error',
            'different-types-comparison': 'error',
            'no-os-command-from-path': 'error',
            'slow-regex': 'off',
            'no-selector-parameter': 'off',
            'function-return-type': 'off',
            'no-nested-functions': 'error',
            'cognitive-complexity': 'warn',
            'prefer-nullish-coalescing': 'off',
            'void-use': 'off',
        }),
    };
}

function jsConfig() {
    return {
        plugins: {
            unicorn: eslintPluginUnicorn,
            ...sonarjs.configs.recommended.plugins,
            import: fixupPluginRules(sortImport)
        },

        settings: {
            ...sonarjs.configs.recommended.settings,
        },

        // Override or add rules here
        rules: jsRules(),
    };
}

function tsRules() {
    return {
        ...backCompatRules(sortImport, 'typescript').rules,
        ...flat(tsEsLint.configs.recommended).rules,

        ...jsRules(),

        // https://typescript-eslint.io/rules/#supported-rules
        ...esLintRules('@typescript-eslint', {
            'consistent-type-definitions': ['error', 'interface'],
            'explicit-module-boundary-types': 'error',
            'member-ordering': [
                'error',
                {
                    default: [
                        'public-static-field',
                        'protected-static-field',
                        'private-static-field',
                    ],
                },
            ],
            'no-empty-interface': 'error',
            'prefer-for-of': 'error',
            'no-non-null-assertion': 'error',

            // https://typescript-eslint.io/rules/#extension-rules
            'no-use-before-define': 'off',

            'no-unused-vars': [
                'error',
                {
                    varsIgnorePattern: '^(_|Lh)',
                    argsIgnorePattern: '^(_|Lh)',
                },
            ],

            'no-unsafe-assignment': 'off',
            'no-explicit-any': 'off',
            'no-empty-function': 'error',
            'no-var-requires': 'error',

            'no-unsafe-call': 'error',
            'no-unsafe-return': 'error',
            'no-unsafe-member-access': 'error',
            'unbound-method': 'error',
            'no-unsafe-argument': 'error',
            'no-floating-promises': 'error',
        }),
    };
}

function tsConfig() {
    const base = jsConfig();
    return {
        ...base,
        languageOptions: {
            globals: globals.node,
            parser: tsEsLint.parser,
            parserOptions: {
                project: ['./tsconfig.json'],
                sourceType: 'module',
            },
        },
        plugins: {
            ...base.plugins,
            ...flat(tsEsLint.configs.recommended).plugins,
        },
        rules: tsRules(),
    };
}

function makeBaseConfig() {
    return [
        {
            ignores: ['**/dist/**/*', '**/*.d.ts'],
        },
        {
            files: extensions('js', 'mjs', 'jsx'),
            ...jsConfig(),
        },
        {
            files: extensions('ts', 'mts', 'tsx'),
            ...tsConfig(),
        },
    ];
}

function extensions(...extensions) {
    return extensions.flatMap((ext) => ['**/ *.' + ext, ' *.' + ext]);
}

function backCompatRules(plugin, key) {
    return {rules: fixupConfigRules(plugin)[0].configs[key].rules};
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

function esLintRules(type, rules) {
    const out = {};
    for (const [key, value] of Object.entries(rules)) {
        out[type + '/' + key] = value;
    }
    return out;
}

export default makeBaseConfig();
