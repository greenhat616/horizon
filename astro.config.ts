import { defineConfig } from "astro/config";
import horizonTheme from "@horizon/theme";
import horizonConfig from "./horizon.config.ts";

export default defineConfig({
  integrations: [horizonTheme(horizonConfig)],
});
