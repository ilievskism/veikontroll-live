import globals from "globals";

export default [
  { ignores: ["public/**", "dist/**", ".work/**"] },
  {
    files: ["src/**/*.js", "tests/**/*.js", "*.js"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...globals.browser,
        ...globals.node,
        maplibregl: "readonly",
        Capacitor: "readonly",
        Hls: "readonly",
      },
    },
    rules: {
      "no-undef": "error",
      "no-import-assign": "error",
      "no-unreachable": "error",
      "no-dupe-keys": "error",
    },
  },
];
