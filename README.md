# jupyterlab-r-conflicted

A JupyterLab extension that shows the conflicts of
[conflicted](https://conflicted.r-lib.org/), for R in the
[xeus-r](https://github.com/jupyter-xeus/xeus-r) kernel, and resolves them
with a click.

> [!NOTE]
> An experiment, not released, for xeus-r 1.0.0. Its design and open
> questions are in
> [r-jupyter/roadmap#19](https://github.com/r-jupyter/roadmap/issues/19).

You need both:

- **jupyterlab-r-conflicted**, this extension, where JupyterLab runs;
- [**jupyter.conflicted**](https://github.com/r-jupyter/jupyter.conflicted),
  the R package, where the kernel runs.

![The conflict explorer, with filter() and lag() from dplyr and stats, and
"2 conflicts" in the status bar](docs/explorer.png)

## What it shows

- **The conflict explorer**, in the left area: each function that several
  attached packages export, and its packages. It shows them as soon as
  `library(conflicted)` runs, before any error.
- **The number of conflicts** in the status bar, while there are some. A
  click opens the explorer.

Both follow the kernel of the current notebook or console, as it runs
cells, restarts, or changes.

## Choosing a package

- **Declare** writes the preference in the notebook, as
  `conflicted::conflicts_prefer(dplyr::filter)`, in a new cell above the
  active one, and runs that cell only. The notebook keeps the choice, and
  runs again from the top. Only in a notebook.
- **Session** asks the kernel to prefer it, until it restarts, without
  changing the notebook.

The extension has no rules of its own: the kernel says what the conflicts
are, and the code that declares a preference. It speaks the protocol of
jupyter.conflicted's
[PROTOCOL.md](https://github.com/r-jupyter/jupyter.conflicted/blob/main/PROTOCOL.md),
and announces it through
[jupyterlab-frontend-capabilities](https://github.com/r-jupyter/jupyterlab-frontend-capabilities),
when it is installed, so that pages opened later get the state too.

## Naming

As other r-jupyter extensions: the repository and PyPI package
`jupyterlab-r-conflicted`, and the npm package
`@r-jupyter/jupyterlab-conflicted`.

## License

BSD 3-Clause, see [LICENSE](LICENSE).
