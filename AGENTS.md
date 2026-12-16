# AGENTS.md

Instructions for coding agents and contributors.

## What this is

The JupyterLab extension `@r-jupyter/jupyterlab-conflicted` (Python package
`jupyterlab_r_conflicted`): the conflicts of the R package
[conflicted](https://conflicted.r-lib.org/) in a sidebar, the conflict
explorer, and their number in the status bar. The R package
[jupyter.conflicted](https://github.com/r-jupyter/jupyter.conflicted) sends
them over the comm protocol of its
[PROTOCOL.md](https://github.com/r-jupyter/jupyter.conflicted/blob/main/PROTOCOL.md).
Created from the JupyterLab extension template (`.copier-answers.yml`),
through jupyterlab-r-statusbar.

- `src/protocol.ts`: the comm target and the parsing of its messages.
- `src/model.ts`: the state of each kernel, from its latest comm, and the
  requests waiting for the kernel's answer.
- `src/panel.ts`: the explorer, and the count in the status bar.
- `src/ambiguity.ts`: the choice R displays in a cell's output when a
  function is ambiguous, which hides the error after it.
- `src/jupyterlab.ts`: the kernel of the current widget, whose conflicts
  show.
- `src/capabilities.ts`: tells kernels that the frontend shows conflicts,
  through jupyterlab-frontend-capabilities' command, when it is installed.
- `src/index.ts`: the plugin; registers the comm target on the kernels of
  notebooks and consoles, forgets a kernel's state when it restarts or shuts
  down, and writes declarations in notebooks.

## Build and check

With [pixi](https://pixi.sh): `pixi run build`, `pixi run test` (Jest),
`pixi run lint`, and `pixi run ui-test` (Playwright, `ui-tests/`), which runs
with the Python kernel playing the R package's part, or with R through
`CONFLICTED_KERNEL=xr` (see `CONTRIBUTING.md`). Releases: `RELEASE.md`.

## Invariants

- The protocol is jupyter.conflicted's PROTOCOL.md: the R package defines
  it, and this extension implements it. A change that an older side would
  misunderstand gets a new version (`PROTOCOL_VERSIONS` in
  `src/protocol.ts`), and PROTOCOL.md changes first.
- No conflict rules here. What a conflict is, and the code that declares a
  preference, come from the kernel. The extension doesn't parse or write R.
- Nothing changes in the kernel without a click. A declaration is written
  in the notebook, where it shows, and only that cell runs: never the cells
  around it, which may have side effects.
- The comm target callback must not throw: JupyterLab would close the comm.
