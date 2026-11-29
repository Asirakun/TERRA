import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/e2e', timeout: 120000, expect: { timeout: 10000 }, fullyParallel: false, workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  // Keep DOM/action traces without continuously capturing the animated WebGL surface.
  webServer: process.env.CI ? {command:'npm run preview',url:'http://127.0.0.1:3010',reuseExistingServer:false,timeout:60000} : undefined,
  use: { baseURL: process.env.TERRA_TEST_URL ?? 'http://127.0.0.1:3000', viewport: { width: 1440, height: 1000 }, screenshot: 'only-on-failure', trace: { mode:'retain-on-failure', screenshots:false }, launchOptions: { executablePath: process.env.CHROME_PATH ?? (process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':undefined), args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] } },
});
