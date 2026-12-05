const { defineConfig, devices } = require('@playwright/test');

const baseURL = 'http://127.0.0.1:3841';

module.exports = defineConfig({
    testDir: './e2e',
    workers: 1,
    forbidOnly: !!process.env.CI,
    use: {
        baseURL,
        launchOptions: process.env.CHROMIUM_BIN ? { executablePath: process.env.CHROMIUM_BIN } : {},
    },
    projects: [
        { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
        { name: 'mobile', use: { ...devices['Pixel 7'], defaultBrowserType: 'chromium' } },
    ],
    webServer: {
        command: 'node dist/web/demo.js',
        env: { STUDIO_PORT: '3841' },
        url: baseURL,
        reuseExistingServer: false,
    },
});
