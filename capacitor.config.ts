
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.knowflow.app',
  appName: '知序',
  webDir: 'dist',

  android: {
    // 本地开发时允许 HTTPS 页面请求 HTTP 后端
    allowMixedContent: true,
  },

  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
  },
};

export default config;
