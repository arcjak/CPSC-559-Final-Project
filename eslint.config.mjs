import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "legacy/**",
      "node_modules/**",
      "artifacts/**",
      "cache/**",
      "build/**",
      "dist/**",
      "frontend/dist/**",
    ],
  },
  ...tseslint.configs.recommended,
);
