import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "^/(speech|admin|health|schemes|predict|reports|quiz-data|scores|uploads)(/|\\?|$)": "http://127.0.0.1:8000",
    },
  },
});
