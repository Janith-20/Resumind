import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

let tsconfigPaths: any;
try {
  tsconfigPaths = (await import("vite-tsconfig-paths")).default;
} catch {
  // Loaded when vite-tsconfig-paths is installed
}

export default defineConfig({
  plugins: [
    tailwindcss(),
    reactRouter(),
    ...(tsconfigPaths ? [tsconfigPaths()] : []),
  ],
});
