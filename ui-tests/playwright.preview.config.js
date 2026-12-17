/**
 * The preview's tests: examples/conflicted.ipynb on the xeus-r kernel,
 * in the preview environment (`pixi run preview-test`, `pixi run media`).
 */
const config = require('./playwright.config');

module.exports = {
  ...config,
  testDir: './preview',
  timeout: 240 * 1000
};
