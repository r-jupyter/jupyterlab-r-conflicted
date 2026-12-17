import { expect, test } from '@jupyterlab/galata';

import {
  CALL,
  cell,
  cellIndex,
  conflict,
  count,
  openNotebook,
  panel,
  resolved,
  run,
  showPanel,
  toast
} from './notebook';

/**
 * examples/conflicted.ipynb on the xeus-r kernel, with the r-jupyter packages
 * that jupyter::setup() attaches, their extensions, and jupyter.conflicted:
 * what a user sees, from end to end.
 */

test.use({ autoGoto: false });

test('the example notebook', async ({ page, tmpPath }) => {
  await openNotebook(page, tmpPath);
  await showPanel(page);

  // Loaded, but conflicted isn't attached: nothing to resolve yet.
  const setup = await run(page, 'jupyter::setup(');
  await expect(setup.locator('.r-jupyter-report')).toContainText(
    'jupyter.conflicted'
  );
  await expect(panel(page)).toContainText('conflicted is not attached');
  await expect(count(page)).toBeHidden();

  // What dplyr masks, in the explorer and in a notification, in place of
  // library()'s text.
  const dplyr = await run(page, 'library(dplyr)');
  await expect(conflict(page, 'filter')).toBeVisible();
  await expect(conflict(page, 'lag')).toBeVisible();
  await expect(toast(page, 'dplyr masks')).toBeVisible();
  await expect(dplyr.locator('.jp-OutputArea')).not.toContainText('masked');
  await expect(count(page)).toBeHidden();

  // Attached: the conflicts show before any error.
  await run(page, 'library(conflicted)');
  await expect(panel(page)).toContainText('2 conflicts');
  await expect(count(page)).toHaveText('2 conflicts');

  // A package attached later: its conflict is announced.
  await run(page, 'library(MASS)');
  await expect(conflict(page, 'select')).toBeVisible();
  await expect(toast(page, 'select()')).toBeVisible();
  await expect(count(page)).toHaveText('3 conflicts');

  // The ambiguous call: the choice in place of the error. Use dplyr writes
  // the declaration above the cell, and runs it only.
  const call = await run(page, CALL);
  const card = call.locator('.jp-r-AmbiguityCard');
  await expect(card).toBeVisible();
  await card
    .locator('[data-package="dplyr"] .jp-r-AmbiguityCard-declare')
    .click();
  await expect(conflict(page, 'filter')).toHaveCount(0, { timeout: 30000 });
  await expect(count(page)).toHaveText('2 conflicts');
  const index = await cellIndex(page, CALL);
  expect(await cellIndex(page, 'conflicted::conflicts_prefer(')).toBe(
    index - 1
  );

  // Then the cell runs again, on a click.
  const rerun = cell(page, index);
  await rerun.locator('.jp-r-AmbiguityCard-rerun').click();
  await expect(rerun.locator('.jp-OutputArea')).toContainText('11', {
    timeout: 30000
  });
  await expect(rerun.locator('.jp-r-AmbiguityCard')).toHaveCount(0);

  // Session, in the explorer: the kernel prefers it, the notebook stays.
  await conflict(page, 'select')
    .locator('[data-package="MASS"] .jp-r-Conflict-prefer')
    .click();
  await expect(conflict(page, 'select')).toHaveCount(0, { timeout: 30000 });
  await expect(count(page)).toHaveText('1 conflict');
  await expect(resolved(page, 'filter')).toHaveText('dplyr::filternot stats');
  await expect(resolved(page, 'select')).toHaveText('MASS::selectnot dplyr');

  // Declare, in the explorer: after library(conflicted).
  await conflict(page, 'lag')
    .locator('[data-package="dplyr"] .jp-r-Conflict-declare')
    .click();
  await expect(resolved(page, 'lag')).toBeVisible({ timeout: 30000 });
  await expect(panel(page)).toContainText('No conflicts left.');
  await expect(count(page)).toBeHidden();
  expect(
    await cellIndex(page, 'conflicted::conflicts_prefer(dplyr::lag)')
  ).toBe((await cellIndex(page, 'library(conflicted)')) + 1);
});
