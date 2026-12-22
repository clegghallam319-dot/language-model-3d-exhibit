import { build } from 'vite'

// 单独构建，确保交互场景不依赖个人调试页或全局样式。
await build({
  build: {
    outDir: 'node_modules/.vite/host-check',
    rollupOptions: { input: 'tests/host.html' },
  },
})
