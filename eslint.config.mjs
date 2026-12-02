import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["**/*.cjs"],
    rules: {
      // CommonJS scripts loaded via `node --require` must use require().
      "@typescript-eslint/no-require-imports": "off",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-*/**",
    "out/**",
    "build/**",
    "node_modules*/**",
    "portable-runtime/**",
    "temp/**",
    "next-env.d.ts",
    "**/._*",
    // Local backups / build artifacts / agent tooling, not app source:
    "个人ai网站-next-*/**",
    "_migration_backup/**",
    ".agents/**",
    ".tmp-skill-validator/**",
    "downloads/**",
    "logs/**",
    "tmp/**",
  ]),
]);

export default eslintConfig;
