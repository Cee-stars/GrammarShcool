import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // GitHub Pages のようにサブディレクトリへ置かれても読めるよう、相対で出す。
  base: './',
});
