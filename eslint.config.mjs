import { fixupPluginRules } from "@eslint/compat";
import js from "@eslint/js";
import vitest from "@vitest/eslint-plugin";
import jsxA11y from "eslint-plugin-jsx-a11y";
import jestDom from "eslint-plugin-jest-dom";
import reactHooks from "eslint-plugin-react-hooks";
import testingLibrary from "eslint-plugin-testing-library";
import tseslint from "typescript-eslint";

const sourceFiles = [
  "src/**/*.{ts,tsx}",
  "apps/**/*.ts",
  "packages/**/*.ts",
  "tests/**/*.{ts,tsx}",
  "*.config.ts"
];
const testFiles = ["tests/**/*.{ts,tsx}"];
const compatibleJestDom = fixupPluginRules(jestDom);
const compatibleJsxA11y = fixupPluginRules(jsxA11y);

export default tseslint.config(
  {
    ignores: [
      ".dependency-cruiser.cjs",
      ".pnpm-store/**",
      ".stryker-tmp/**",
      ".tools/**",
      "coverage/**",
      "dist/**",
      "playwright-report/**",
      "test-results/**",
      "node_modules/**"
    ]
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      "no-undef": "off"
    }
  },
  {
    files: sourceFiles,
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname
      }
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          varsIgnorePattern: "^_"
        }
      ]
    }
  },
  {
    files: ["src/**/*.{ts,tsx}", "apps/**/*.ts", "packages/**/*.ts"],
    rules: {
      "@typescript-eslint/no-empty-object-type": "off"
    }
  },
  {
    files: ["src/**/*.tsx", "tests/**/*.tsx"],
    ...reactHooks.configs.flat.recommended,
    plugins: {
      ...reactHooks.configs.flat.recommended.plugins,
      "jsx-a11y": compatibleJsxA11y
    },
    rules: {
      ...reactHooks.configs.flat.recommended.rules,
      ...jsxA11y.configs.recommended.rules
    },
    settings: {
      react: {
        version: "detect"
      }
    }
  },
  {
    files: testFiles,
    ...testingLibrary.configs["flat/react"],
    rules: {
      ...testingLibrary.configs["flat/react"].rules,
      "testing-library/no-node-access": "off",
      "testing-library/prefer-find-by": "warn"
    }
  },
  {
    files: testFiles,
    plugins: {
      "jest-dom": compatibleJestDom
    },
    rules: {
      ...jestDom.configs["flat/recommended"].rules
    }
  },
  {
    files: testFiles,
    ...vitest.configs.recommended,
    languageOptions: {
      globals: {
        ...vitest.environments.env.globals
      }
    },
    settings: {
      vitest: {
        typecheck: true
      }
    },
    rules: {
      ...vitest.configs.recommended.rules,
      "vitest/prefer-called-exactly-once-with": "off"
    }
  },
  {
    files: ["tests/e2e/**/*.{ts,tsx}"],
    rules: {
      "testing-library/prefer-screen-queries": "off",
      "vitest/expect-expect": "off"
    }
  }
);
