import { store } from "./utils.js";

/** Kan slås av for hele bygget med VITE_FEATURE_CONTROLS=false. */
export const FEATURE_CONTROLS =
  import.meta.env.VITE_FEATURE_CONTROLS !== "false";

/** Felles bryter for kontrollvisning, tips, kartlag og opplesing. */
export function controlsEnabled() {
  return FEATURE_CONTROLS && store.get("controls", true);
}
