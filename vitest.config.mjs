import process from 'node:process';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // With TEST_MYSQL_URL set, all test files share that one database.
    fileParallelism: false,
    // These win over .env, so the tests never touch your real database.
    env: { MYSQL_URL: process.env.TEST_MYSQL_URL ?? '', ZUPE_DEMO: '', NODE_ENV: 'test' },
  },
});
