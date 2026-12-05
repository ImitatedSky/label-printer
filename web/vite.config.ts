/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// 打包成單一 HTML：跟舊版一樣雙擊就能開，藍牙與序列埠在 file:// 也能用
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  test: { environment: 'node' },
})
