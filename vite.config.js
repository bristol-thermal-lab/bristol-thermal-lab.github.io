// Bundles the three.js scenes in 3d/ into assets/3d/ (run by the build-site workflow before Jekyll).
// Add a new scene: create 3d/<name>.js, add it to `input` below, then load it on a page with
// <script type="module" src="{{ '/assets/3d/<name>.js' | relative_url }}"></script>
import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  base: "./",
  publicDir: false,
  build: {
    outDir: "assets/3d",
    emptyOutDir: true,
    target: "es2020",
    chunkSizeWarningLimit: 800, // three.js on its own is ~600 kB before gzip (~150 kB over the wire)
    rolldownOptions: {
      input: {
        coldplate: resolve(import.meta.dirname, "3d/coldplate.js"),
        fuelcell: resolve(import.meta.dirname, "3d/fuelcell.js"),
        "fuelcell-network": resolve(import.meta.dirname, "3d/fuelcell-network.js"),
        vaporchamber: resolve(import.meta.dirname, "3d/vaporchamber.js"),
        heatpipe: resolve(import.meta.dirname, "3d/heatpipe.js"),
        aivc: resolve(import.meta.dirname, "3d/aivc.js"),
        "reformate-htpem": resolve(import.meta.dirname, "3d/reformate-htpem.js"),
        "reformer-transient": resolve(import.meta.dirname, "3d/reformer-transient.js"),
      },
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/shared-[hash].js", // three.js and other code shared by the scenes
        assetFileNames: "chunks/[name]-[hash][extname]",
      },
      preserveEntrySignatures: false,
    },
  },
});
