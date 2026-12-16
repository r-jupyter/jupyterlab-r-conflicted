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
  `library(conflicted)` runs, before any error. Before that, it shows what
  masks what, in place of `library()`'s text, and offers to attach
  conflicted.
- **The number of conflicts** in the status bar, while there are some. A
  click opens the explorer.
- **The choice, in place of the error**, when a cell fails on an ambiguous
  function: the packages, with the titles of their help pages, and how to
  choose. The error is still in the notebook, hidden until asked for. Once
  the function is no longer ambiguous, a button runs the cell again: it
  never runs on its own.

Both the explorer and the count follow the kernel of the current notebook or
console, as it runs cells, restarts, or changes.

![The choice in place of the error, for filter() from dplyr or
stats](docs/choice.png)

## Choosing a package

In the explorer and in the choice:

- **Declare**, or **Use dplyr**, writes the preference in the notebook, as
  `conflicted::conflicts_prefer(dplyr::filter)`, in a new cell above the
  active one, or above the cell that failed, and runs that cell only. The
  notebook keeps the choice, and runs again from the top. Only in a
  notebook.
- **Session**, or **Session only**, asks the kernel to prefer it, until it
  restarts, without changing the notebook.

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
