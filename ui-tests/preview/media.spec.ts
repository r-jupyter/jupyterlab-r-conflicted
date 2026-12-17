import { expect, test } from '@jupyterlab/galata';
import type { IJupyterLabPageFixture } from '@jupyterlab/galata';
import * as fs from 'fs';
import * as path from 'path';

import {
  CALL,
  cell,
  cellIndex,
  conflict,
  count,
  openNotebook,
  resolved,
  run,
  showPanel,
  toast
} from './notebook';

/**
 * Screenshots of examples/conflicted.ipynb, in JupyterLab's light and dark
 * themes, for the README, in docs/: `pixi run media`, not run by
 * `pixi run preview-test`. Take them again when the notebook, or how
 * conflicts look, changes.
 *
 * The whole window: the explorer, on the left, the notebook, the toasts and
 * the status bar. At twice the pixel density, with the mouse away.
 */

const MEDIA_DIR = path.resolve(
  process.env.MEDIA_DIR ?? path.resolve(__dirname, '..', '..', 'docs')
);

const THEMES = {
  light: 'JupyterLab Light',
  dark: 'JupyterLab Dark'
};

test.use({
  autoGoto: false,
  viewport: { width: 1280, height: 760 },
  deviceScaleFactor: 2
});

/** No active cell: its toolbar hidden. */
const MEDIA_STYLE = `
  .jp-cell-toolbar { display: none !important; }
`;

/** Closes the toasts shown, so that a picture shows only its own. */
async function clearToasts(page: IJupyterLabPageFixture) {
  // Without an id, JupyterLab dismisses every notification.
  await page.evaluate(() =>
    (window as any).jupyterapp.commands.execute('apputils:dismiss-notification')
  );
  await expect(page.locator('.Toastify__toast')).toHaveCount(0, {
    timeout: 10000
  });
}

/** Switches JupyterLab's theme, and waits for it. */
async function setTheme(page: IJupyterLabPageFixture, theme: string) {
  await page.evaluate(
    name =>
      (window as any).jupyterapp.commands.execute('apputils:change-theme', {
        theme: name
      }),
    theme
  );
  // Playwright takes the body for hidden: it has no size of its own.
  await page.waitForSelector(`body[data-jp-theme-name="${theme}"]`, {
    state: 'attached'
  });
  await page.waitForTimeout(500);
}

for (const [mode, theme] of Object.entries(THEMES)) {
  test(`@media the example notebook, ${mode}`, async ({ page, tmpPath }) => {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });

    const screenshot = async (name: string) => {
      await page.mouse.move(0, 0);
      // Toasts slide in.
      await page.waitForTimeout(800);
      await page.screenshot({
        path: path.join(MEDIA_DIR, `${name}-${mode}.png`)
      });
    };

    await openNotebook(page, tmpPath);
    // The theme is a user setting: each test sets its own.
    await setTheme(page, theme);
    await page.addStyleTag({ content: MEDIA_STYLE });
    await showPanel(page);
    await run(page, 'jupyter::setup(');
    await clearToasts(page);

    // What masks what, before conflicted.
    await run(page, 'library(dplyr)');
    await expect(conflict(page, 'filter')).toBeVisible();
    await expect(toast(page, 'dplyr masks')).toBeVisible();
    await screenshot('masks');
    await clearToasts(page);

    // The conflicts, once conflicted is attached.
    await run(page, 'library(conflicted)');
    await expect(count(page)).toHaveText('2 conflicts');
    await screenshot('explorer');

    // The choice, in place of the error.
    await run(page, 'library(MASS)');
    await clearToasts(page);
    const call = await run(page, CALL);
    await expect(call.locator('.jp-r-AmbiguityCard')).toBeVisible();
    // The section's heading at the top, the choice below it.
    await cell(page, await cellIndex(page, '## The choice')).evaluate(node =>
      node.scrollIntoView({ block: 'start' })
    );
    await screenshot('choice');

    // What is resolved: filter() from the choice, lag() from the explorer.
    await call
      .locator('[data-package="dplyr"] .jp-r-AmbiguityCard-declare')
      .click();
    await expect(resolved(page, 'filter')).toBeVisible({ timeout: 30000 });
    await conflict(page, 'lag')
      .locator('[data-package="dplyr"] .jp-r-Conflict-declare')
      .click();
    await expect(resolved(page, 'lag')).toBeVisible({ timeout: 30000 });
    await clearToasts(page);
    await cell(page, await cellIndex(page, '## Conflicts')).evaluate(node =>
      node.scrollIntoView({ block: 'start' })
    );
    await screenshot('resolved');
  });
}
