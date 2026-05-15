import { devvit } from '@devvit/start/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig(({ command }) => {
  const plugins = command === 'build' ? [react(), devvit()] : [react()];

  return {
    plugins,
    test: {
      environment: 'node',
      include: ['tests/**/*.test.ts'],
    },
  };
});
