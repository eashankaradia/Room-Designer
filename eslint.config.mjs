import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Inputs keep a local draft that is re-synced when the stored value changes
      // (e.g. after undo). That intentional pattern trips this rule.
      "react-hooks/set-state-in-effect": "off",
    },
  },
  {
    // React Three Fiber is imperative by design: cameras and objects are mutated
    // inside useFrame and effects.
    files: ["src/components/viewport/**"],
    rules: { "react-hooks/immutability": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
