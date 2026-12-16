# jupyterlab-r-conflicted

A JupyterLab extension that shows the conflicts of
[conflicted](https://conflicted.r-lib.org/), for R in the
[xeus-r](https://github.com/jupyter-xeus/xeus-r) kernel, and resolves them
with a click.

> [!NOTE]
> This repository holds the anticipated design. There is no code yet. The
> design and its open questions are in
> [r-jupyter/roadmap#19](https://github.com/r-jupyter/roadmap/issues/19).

You need both:

- **jupyterlab-r-conflicted**, this extension, where JupyterLab runs;
- [**jupyter.conflicted**](https://github.com/r-jupyter/jupyter.conflicted),
  the R package, where the kernel runs.

## Anticipated design

- **A conflict explorer** in the sidebar: each ambiguous function, its
  candidate packages, and a way to choose one. It shows conflicts before
  you hit them as errors.
- **A count in the status bar,** which opens the explorer.
- **State per kernel,** kept up to date as cells run, and reset when the
  kernel restarts or the notebook switches kernels.
- **No rules of its own.** What is a conflict, and what a choice does, is
  decided in R, by conflicted.

Later: resolving a conflict from the error itself, by qualifying the call in
the cell or by declaring `conflicts_prefer()` in the notebook, with the error
panels of
[jupyterlab-r-errors](https://github.com/r-jupyter/jupyterlab-r-errors).

## Naming

As other r-jupyter extensions: the repository and PyPI package
`jupyterlab-r-conflicted`, and the npm package
`@r-jupyter/jupyterlab-conflicted`.

## License

BSD 3-Clause, see [LICENSE](LICENSE).
