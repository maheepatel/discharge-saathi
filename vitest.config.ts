import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      // The real package throws outside React Server Components.
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    coverage: {
      include: [
        "lib/triage/**",
        "lib/benefits/**",
        "lib/speech/router.ts",
        "lib/text/**",
        "lib/channels/whatsapp-signature.ts",
        "lib/http/**",
        "lib/auth/demo-session.ts",
        "lib/log.ts",
      ],
      thresholds: { lines: 90, functions: 90, branches: 85 },
    },
  },
});
