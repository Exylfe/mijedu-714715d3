import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    componentTagger(),
  ],
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    extensions: [".mjs", ".js", ".mts", ".ts", ".jsx", ".tsx", ".json"],
  },
  build: {
    rollupOptions: {
      output: {
        // Split stable vendor code into long-cacheable chunks so app changes
        // don't invalidate them, and the initial download stays small.
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (
            id.includes('/react-router') || id.includes('/react-router-dom') ||
            id.includes('/react-dom') || id.includes('/react/') ||
            id.includes('/scheduler/') || id.includes('/@tanstack/')
          ) return 'react-vendor';
          if (id.includes('/@supabase/')) return 'supabase';
          if (id.includes('/framer-motion/')) return 'motion';
          if (id.includes('/recharts/') || id.includes('/d3-') || id.includes('/victory-vendor/')) return 'charts';
          if (id.includes('/xlsx/')) return 'xlsx';
          if (id.includes('/papaparse/')) return 'csv';
          if (
            id.includes('/@radix-ui/') || id.includes('/sonner/') ||
            id.includes('/vaul/') || id.includes('/cmdk/') ||
            id.includes('/embla-') || id.includes('/react-day-picker/') ||
            id.includes('/react-resizable-panels/') || id.includes('/input-otp/') ||
            id.includes('/react-hook-form/') || id.includes('/zod/')
          ) return 'ui-vendor';
        },
      },
    },
  },
});
