import * as esbuild from "esbuild";
import { mkdirSync } from "node:fs";

mkdirSync("dist/cli", { recursive: true });

await esbuild.build({
  entryPoints: ["src/cli/main.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  outfile: "dist/cli/bundle.js",
  banner: {
    js: "import { createRequire as __psbCreateRequire } from 'node:module'; const require = __psbCreateRequire(import.meta.url);",
  },
  logLevel: "info",
});
