import { expect } from '@jupyterlab/galata';
import type { IJupyterLabPageFixture } from '@jupyterlab/galata';
import * as path from 'path';

/**
 * examples/conflicted.ipynb, run as a user would, cell by cell. Cells
 * are found by how their source starts: keep those starts when editing the
 * notebook.
 */
export const NOTEBOOK = 'conflicted.ipynb';

/** Opens a copy of the example notebook, on the xeus-r kernel. */
export async function openNotebook(
  page: IJupyterLabPageFixture,
  tmpPath: string
): Promise<void> {
  await page.goto();
  await page.contents.uploadFile(
    path.resolve(__dirname, '..', '..', 'examples', NOTEBOOK),
    `${tmpPath}/${NOTEBOOK}`
  );
  await page.notebook.openByPath(`${tmpPath}/${NOTEBOOK}`);
  await page.notebook.activate(NOTEBOOK);
  await idle(page);
}

/** Waits until the notebook's kernel is idle. */
export async function idle(page: IJupyterLabPageFixture): Promise<void> {
  await page
    .locator('#jp-main-statusbar')
    .getByText('Idle')
    .waitFor({ timeout: 60000 });
}

/** The index of the first cell whose source starts with this text. */
export async function cellIndex(
  page: IJupyterLabPageFixture,
  start: string
): Promise<number> {
  const sources: string[] = await page.evaluate(() =>
    (window as any).jupyterapp.shell.currentWidget.content.widgets.map(
      (cell: any) => cell.model.sharedModel.getSource()
    )
  );
  const index = sources.findIndex(source => source.startsWith(start));
  if (index < 0) {
    throw new Error(`No cell starts with ${start}`);
  }
  return index;
}

export const cell = (page: IJupyterLabPageFixture, index: number) =>
  page.locator('.jp-NotebookPanel:not(.lm-mod-hidden) .jp-Cell').nth(index);

/** Starts running the cell that starts with this text, and returns it. */
export async function start(page: IJupyterLabPageFixture, text: string) {
  const index = await cellIndex(page, text);
  await page.notebook.selectCells(index);
  await page.keyboard.press('Control+Enter');
  return cell(page, index);
}

/** Runs the cell that starts with this text, waits for it, and returns it. */
export async function run(page: IJupyterLabPageFixture, text: string) {
  const running = await start(page, text);
  await expect(running.locator('.jp-InputPrompt')).toHaveText(/^\[\d+\]:$/, {
    timeout: 60000
  });
  return running;
}

/** The toast of a notification, by its text. */
export const toast = (page: IJupyterLabPageFixture, text: string | RegExp) =>
  page.locator('.Toastify__toast').filter({ hasText: text });

/** The conflict explorer, in the left area. */
export const panel = (page: IJupyterLabPageFixture) =>
  page.locator('#r-jupyter-conflicts');

/** Opens the conflict explorer. */
export async function showPanel(page: IJupyterLabPageFixture): Promise<void> {
  await page.evaluate(() => {
    (window as any).jupyterapp.shell.activateById('r-jupyter-conflicts');
  });
  await expect(panel(page)).toBeVisible();
}

/** A conflict, or a mask, in the explorer. */
export const conflict = (page: IJupyterLabPageFixture, name: string) =>
  panel(page).locator(`.jp-r-Conflict[data-name="${name}"]`);

/** A resolved conflict, in the explorer. */
export const resolved = (page: IJupyterLabPageFixture, name: string) =>
  panel(page).locator(`.jp-r-Resolved[data-name="${name}"]`);

/** The number of conflicts, in the status bar. */
export const count = (page: IJupyterLabPageFixture) =>
  page.locator('.jp-StatusBar-Widget .jp-r-ConflictsCount');

/** The cell that calls the ambiguous function. */
export const CALL = 'nrow(filter(';
