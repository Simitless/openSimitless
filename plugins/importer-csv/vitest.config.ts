import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // papaparse's browser-file path uses FileReader, which Node doesn't
    // implement even though it has File/Blob — this package's tests parse
    // real File objects, so they need a DOM.
    environment: "happy-dom",
  },
});
