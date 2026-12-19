import { defineConfig } from '@playwright/test';
const PORT = 3156;
export default defineConfig({
    testDir: './tests',
    testMatch: 'oohdash-170-st4.spec.js',
    timeout: 90_000,
    expect: { timeout: 10_000 },
    fullyParallel: false,
    workers: 1,
    retries: 0,
    reporter: [['list']],
    use: {
        baseURL: `http://localhost:${PORT}`,
        screenshot: 'only-on-failure'
    }
});
