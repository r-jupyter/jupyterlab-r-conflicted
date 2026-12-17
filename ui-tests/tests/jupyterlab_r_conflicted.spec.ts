import { expect, test } from '@jupyterlab/galata';
import type { IJupyterLabPageFixture } from '@jupyterlab/galata';

/**
 * The extension follows the protocol, not R. These tests run with R and
 * jupyter.conflicted, in the xeus-r kernel:
 *
 *   CONFLICTED_KERNEL=xr jlpm playwright test
 *
 * and, by default, with the Python kernel, which JupyterLab installs, and
 * plays the R package's part with a few lines over `comm`.
 */
const KERNEL = process.env.CONFLICTED_KERNEL ?? 'python3';

/** The same steps, in each language. */
const CODE: Record<string, Record<Step, string>> = {
  python3: {
    setup: [
      'from comm import create_comm',
      'conflicts = {"filter": ["dplyr", "stats"], "lag": ["dplyr", "stats"]}',
      'active = False',
      'resolved = []',
      'def state():',
      '    shown = conflicts if active else {}',
      '    return {"active": active, "attach": "active = True",',
      '            "resolved": resolved, "conflicts": [',
      '        {"name": n, "packages": p,',
      '         "declarations": [f"prefer({n!r}, {q!r})" for q in p]}',
      '        for n, p in sorted(shown.items())]}',
      'def prefer(name, package):',
      '    others = [p for p in conflicts.pop(name, []) if p != package]',
      '    resolved.append({"name": name, "package": package, "others": others})',
      '    comm.send({"method": "update", **state()})',
      'def on_msg(msg):',
      '    data = msg["content"]["data"]',
      '    if data.get("method") == "prefer":',
      '        prefer(data["name"], data["package"])',
      '        comm.send({"method": "preferred", "name": data["name"],',
      '                   "package": data["package"]})',
      'comm = create_comm(target_name="r-jupyter.conflicted",',
      '                   data={"version": 1, **state()})',
      'comm.on_msg(on_msg)'
    ].join('\n'),
    attach: [
      'active = True',
      'comm.send({"method": "update", **state()})'
    ].join('\n'),
    call: [
      'if "filter" in conflicts:',
      '    from IPython.display import display',
      '    display({"text/plain": "filter() is ambiguous",',
      '        "application/vnd.r-jupyter.conflicted.ambiguity+json": {',
      '            "version": 1, "name": "filter", "packages": ["dplyr", "stats"],',
      '            "titles": ["Keep rows", "Linear filtering"],',
      '            "declarations": ["prefer(\'filter\', \'dplyr\')",',
      "                             \"prefer('filter', 'stats')\"]}},",
      '        raw=True)',
      '    raise NameError("filter is ambiguous")',
      'print(11)'
    ].join('\n')
  },
  xr: {
    setup: [
      'library(jupyter.conflicted)',
      'library(dplyr, warn.conflicts = FALSE)'
    ].join('\n'),
    attach: 'library(conflicted)',
    call: 'nrow(filter(mtcars, cyl == 4))'
  }
};

type Step = 'setup' | 'attach' | 'call';
const STEPS: Step[] = ['setup', 'attach', 'call'];

const code = CODE[KERNEL];

const panel = (page: IJupyterLabPageFixture) =>
  page.locator('#r-jupyter-conflicts');
const conflict = (page: IJupyterLabPageFixture, name: string) =>
  panel(page).locator(`.jp-r-Conflict[data-name="${name}"]`);
const choice = (
  page: IJupyterLabPageFixture,
  name: string,
  pkg: string,
  action: 'declare' | 'prefer'
) =>
  conflict(page, name).locator(
    `.jp-r-Conflict-package[data-package="${pkg}"] .jp-r-Conflict-${action}`
  );
const count = (page: IJupyterLabPageFixture) =>
  page.locator('.jp-StatusBar-Widget .jp-r-ConflictsCount');

/** The cells of the current notebook. */
const cells = (page: IJupyterLabPageFixture) =>
  page.locator('.jp-NotebookPanel:not(.lm-mod-hidden) .jp-Cell');

/** Opens a notebook with a cell for each step, on a new kernel. */
async function openNotebook(page: IJupyterLabPageFixture, tmpPath: string) {
  const notebook = {
    cells: STEPS.map(step => ({
      cell_type: 'code',
      execution_count: null,
      metadata: {},
      outputs: [],
      source: code[step]
    })),
    metadata: { kernelspec: { name: KERNEL, display_name: KERNEL } },
    nbformat: 4,
    nbformat_minor: 5
  };
  const name = 'conflicts.ipynb';
  await page.contents.uploadContent(
    JSON.stringify(notebook),
    'text',
    `${tmpPath}/${name}`
  );
  await page.notebook.openByPath(`${tmpPath}/${name}`);
  await page.notebook.activate(name);
}

/** Runs the cell whose source starts as the step's, and waits for it. */
async function run(page: IJupyterLabPageFixture, step: Step) {
  const index = await cellIndex(page, code[step]);
  await page.notebook.selectCells(index);
  await page.keyboard.press('Control+Enter');
  await expect(cells(page).nth(index).locator('.jp-InputPrompt')).toHaveText(
    /^\[\d+\]:$/,
    { timeout: 60000 }
  );
  return index;
}

/** The sources of the current notebook's cells, from its model. */
function sources(page: IJupyterLabPageFixture): Promise<string[]> {
  return page.evaluate(() => {
    const panel = (window as any).jupyterapp.shell.currentWidget;
    return panel.content.model.sharedModel.cells.map((cell: any) =>
      cell.getSource()
    );
  });
}

/** The index of the first cell whose source starts as this one. */
async function cellIndex(page: IJupyterLabPageFixture, source: string) {
  const start = source.split('\n')[0];
  const index = (await sources(page)).findIndex(text => text.startsWith(start));
  if (index < 0) {
    throw new Error(`No cell starts with ${start}`);
  }
  return index;
}

/** Waits until the current kernel is idle. */
async function idle(page: IJupyterLabPageFixture) {
  await page
    .locator('#jp-main-statusbar')
    .getByText('Idle')
    .waitFor({ timeout: 60000 });
}

async function restart(page: IJupyterLabPageFixture) {
  // The declared cell may still be running.
  await idle(page);
  await page.evaluate(() => {
    void (window as any).jupyterapp.commands.execute('kernelmenu:restart');
  });
  await page
    .locator('.jp-Dialog .jp-mod-accept')
    .click({ timeout: 10000 })
    .catch(() => {
      // No dialog to confirm.
    });
}

test.use({ autoGoto: true });

test('explore conflicts, resolve them, and start again after a restart', async ({
  page,
  tmpPath
}) => {
  test.setTimeout(240000);
  await openNotebook(page, tmpPath);
  await page.evaluate(() => {
    (window as any).jupyterapp.shell.activateById('r-jupyter-conflicts');
  });
  await expect(panel(page)).toContainText('No conflicts to show');

  // Loaded, but conflicted isn't attached: nothing to resolve yet.
  await run(page, 'setup');
  await expect(panel(page)).toContainText('conflicted is not attached');
  await expect(count(page)).toBeHidden();

  // Attached: the conflicts show before any error.
  const attach = await run(page, 'attach');
  await expect(conflict(page, 'filter')).toBeVisible();
  await expect(conflict(page, 'lag')).toBeVisible();
  await expect(count(page)).toHaveText('2 conflicts');

  // The ambiguous call: the choice in place of the error, for the session
  // here, then the cell runs again, on a click.
  const call = await run(page, 'call');
  const card = cells(page).nth(call).locator('.jp-r-AmbiguityCard');
  await expect(card).toBeVisible();
  await card
    .locator('[data-package="dplyr"] .jp-r-AmbiguityCard-prefer')
    .click();
  await expect(conflict(page, 'filter')).toHaveCount(0);
  await expect(count(page)).toHaveText('1 conflict');
  await card.locator('.jp-r-AmbiguityCard-rerun').click();
  await expect(cells(page).nth(call).locator('.jp-OutputArea')).toContainText(
    '11',
    { timeout: 30000 }
  );
  await expect(card).toHaveCount(0);

  const resolved = panel(page).locator('.jp-r-Resolved');
  await expect(resolved).toHaveText(['dplyr::filternot stats']);

  // Declared in the notebook: a cell after the one that attaches
  // conflicted, which runs. The active cell stays the same.
  const before = (await sources(page)).length;
  await choice(page, 'lag', 'stats', 'declare').click();
  await expect(cells(page)).toHaveCount(before + 1);
  await expect(conflict(page, 'lag')).toHaveCount(0, { timeout: 30000 });
  await expect(panel(page)).toContainText('No conflicts left.');
  await expect(resolved).toHaveCount(2);
  await expect(
    panel(page).locator('.jp-r-Resolved[data-name="lag"]')
  ).toHaveText('stats::lagnot dplyr');
  await expect(count(page)).toBeHidden();
  const declared = (await sources(page))[attach + 1];
  expect(declared).toMatch(/lag/);
  expect(declared).toMatch(/stats/);

  // A restart forgets the kernel's state, here "No conflicts left.": the new
  // process sends its own once it loads jupyter.conflicted, as at the
  // start. Cells aren't run after the restart: in JupyterLab 4.7, the
  // connection of a restarted kernel sometimes stays "starting" in these
  // tests, with or without this extension.
  await restart(page);
  await expect(panel(page)).toContainText('No conflicts to show', {
    timeout: 30000
  });
});
