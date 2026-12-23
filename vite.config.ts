import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@electric-sql/pglite', 'onnxruntime-web'] },
  test: { include: ['src/**/*.test.ts', 'tests/**/*.test.ts'], env: { TZ: 'Asia/Kuala_Lumpur' } },
});
