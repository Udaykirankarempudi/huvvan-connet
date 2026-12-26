import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'path';

export default defineConfig({
  root: resolve(__dirname, 'frontend'),
  envDir: __dirname,
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'frontend/src'),
    },
  },
  build: {
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'frontend/index.html'),
        login: resolve(__dirname, 'frontend/login.html'),
        signup: resolve(__dirname, 'frontend/signup.html'),
        student: resolve(__dirname, 'frontend/student.html'),
        admin: resolve(__dirname, 'frontend/admin.html'),
        host: resolve(__dirname, 'frontend/host.html'),
        studentLogin: resolve(__dirname, 'frontend/student/login/index.html'),
        studentSignup: resolve(__dirname, 'frontend/student/signup/index.html'),
        hostLogin: resolve(__dirname, 'frontend/host/login/index.html'),
        hostSignup: resolve(__dirname, 'frontend/host/signup/index.html'),
        adminLogin: resolve(__dirname, 'frontend/admin/login/index.html'),
        adminSignup: resolve(__dirname, 'frontend/admin/signup/index.html'),
      },
    },
  },
  server: {
    port: 5173,
    headers: {
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    },
  },
});
