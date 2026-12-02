import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  base: './', // static files that work from any folder or bucket
  server: { fs: { allow: ['..'] } }, // the design system lives in ../design (#17)
});
