import { defineConfig } from "vite";
import { readFileSync } from "node:fs";
import Ajv from "ajv/dist/2020.js";
import standalone from "ajv/dist/standalone/index.js";

// Precompile the shared schema at build time. CSP disallows dynamic Function in the client.
const schema = JSON.parse(
  readFileSync(
    new URL("../../packages/contracts/record.json", import.meta.url),
  ),
);
const ajv = new Ajv({ strict: false, code: { source: true, esm: true } });
const code = standalone(ajv, ajv.compile(schema));
export default defineConfig({
  plugins: [
    {
      name: "standalone-record-schema",
      enforce: "pre",
      resolveId(id) {
        if (id === "virtual:record-validator") return "\0" + id;
      },
      load(id) {
        if (id === "\0virtual:record-validator") return code;
      },
      transform(source, id) {
        if (!id.replaceAll("\\", "/").endsWith("/packages/domain/index.ts"))
          return;
        const output = source
          .replace(
            'import Ajv from "ajv/dist/2020";',
            'import validateRecord from "virtual:record-validator";',
          )
          .replace(
            "new Ajv({ strict: false }).compile<Doc>(schema)",
            "validateRecord",
          );
        if (
          output.includes("new Ajv") ||
          !output.includes("valid = validateRecord")
        )
          throw Error("Check standalone validator binding");
        return output;
      },
    },
  ],
});
