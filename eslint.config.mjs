import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", ".next-preview/**", "node_modules/**", "coverage/**", "next-env.d.ts"]),
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "no-console": ["warn", { allow: ["warn", "error"] }],
      // Never render model or user HTML directly.
      "react/no-danger": "error",
    },
  },
  {
    // Command-line scripts print to the terminal by design.
    files: ["scripts/**"],
    rules: { "no-console": "off" },
  },
]);
