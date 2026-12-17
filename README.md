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

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/explorer-dark.png">
  <img alt="The conflict explorer, with filter() and lag() from dplyr and stats, and 2 conflicts in the status bar" src="docs/explorer-light.png">
</picture>

## What it shows

- **The conflict explorer**, in the left area: each function that several
  attached packages export, and its packages. It shows them as soon as
  `library(conflicted)` runs, before any error. Before that, it shows what
  masks what, in place of `library()`'s text, and offers to attach
  conflicted. Below, it lists the conflicts that are resolved, and the
  package chosen for each.
- **The number of conflicts** in the status bar, while there are some. A
  click opens the explorer.
- **The choice, in place of the error**, when a cell fails on an ambiguous
  function: the packages, with the titles of their help pages, and how to
  choose. The error is still in the notebook, hidden until asked for. Once
  the function is no longer ambiguous, a button runs the cell again: it
  never runs on its own.

Both the explorer and the count follow the kernel of the current notebook or
console, as it runs cells, restarts, or changes.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/choice-dark.png">
  <img alt="The choice in place of the error, for filter() from dplyr or stats" src="docs/choice-light.png">
</picture>

## Choosing a package

In the explorer and in the choice:

- **Declare**, or **Use dplyr**, writes the preference in the notebook, as
  `conflicted::conflicts_prefer(dplyr::filter)`, and runs that cell only.
  **Declare** writes it after `library(conflicted)`, or above the active
  cell when the notebook doesn't have that line, and **Use dplyr** above the
  cell that failed. The notebook keeps the choice, and runs again from the
  top. Only in a notebook.
- **Session**, or **Session only**, asks the kernel to prefer it, until it
  restarts, without changing the notebook.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/resolved-dark.png">
  <img alt="The explorer with select() left to resolve, and filter() and lag() resolved, from dplyr. The notebook declares lag() after library(conflicted)" src="docs/resolved-light.png">
</picture>

The extension has no rules of its own: the kernel says what the conflicts
are, and the code that declares a preference. It speaks the protocol of
jupyter.conflicted's
[PROTOCOL.md](https://github.com/r-jupyter/jupyter.conflicted/blob/main/PROTOCOL.md),
and announces it through
[jupyterlab-frontend-capabilities](https://github.com/r-jupyter/jupyterlab-frontend-capabilities),
when it is installed, so that pages opened later get the state too.

## Try it: the preview

[examples/conflicted.ipynb](examples/conflicted.ipynb) is a tour of
conflicts in a notebook. The preview runs it on your computer, with what is
on this branch: the xeus-r kernel, built from source, the r-jupyter packages
that `jupyter::setup()` attaches and their extensions, jupyter.conflicted,
and this extension, all installed inside this folder. It works on macOS
(Apple silicon or Intel) and Linux (x86-64).

The notebook starts as yours would, with
[jupyter](https://github.com/r-jupyter/jupyter), which attaches its core
packages, and jupyter.conflicted:

```r
jupyter::setup("conflicted")
```

To try every r-jupyter package together, see
[r-jupyter/preview](https://github.com/r-jupyter/preview).

### 1. Install pixi

[pixi](https://pixi.sh) installs everything the preview needs: R,
JupyterLab, compilers and Node.js. If `pixi --version` doesn't print a
version:

```bash
curl -fsSL https://pixi.sh/install.sh | sh
```

or, with Homebrew, `brew install pixi`. Then open a new terminal, so that
`pixi` is on your `PATH`.

### 2. Get the extension

```bash
git clone https://github.com/r-jupyter/jupyterlab-r-conflicted
cd jupyterlab-r-conflicted
```

### 3. Run it

```bash
pixi run preview
```

The first time, this takes a few minutes, mostly building xeus-r. It:

1. installs R, JupyterLab and the build tools into `.pixi/`;
2. builds xeus-r, and installs the R packages and the JupyterLab extensions
   at the commits of [preview/pins.txt](preview/pins.txt);
3. builds the extension from this folder, and installs it;
4. starts JupyterLab, and opens the notebook in your browser.

The next times, only the extension is built again, so that the preview
shows your changes to it.

Run the cells one by one (<kbd>Shift</kbd>+<kbd>Enter</kbd>). Before
conflicted is attached, the explorer shows what masks what, and a
notification says so:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/masks-dark.png">
  <img alt="The explorer before conflicted is attached: dplyr masks filter() and lag() from stats, with a button to use conflicted, and a notification that says so" src="docs/masks-light.png">
</picture>

### 4. Stop it

Press <kbd>Ctrl</kbd>+<kbd>C</kbd> twice in the terminal, or use **File >
Shut Down** in JupyterLab.

### Keep it apart

The preview uses its own Jupyter settings and kernels, in `.preview/`, and
its own R library, in `.pixi/`: it doesn't change your own R or Jupyter
setup. Delete both folders to start again from scratch.

### More

```bash
pixi run preview-test   # run the notebook with Playwright, as CI does
pixi run media          # take the screenshots above, in docs/
```

## Naming

As other r-jupyter extensions: the repository and PyPI package
`jupyterlab-r-conflicted`, and the npm package
`@r-jupyter/jupyterlab-conflicted`.

## License

BSD 3-Clause, see [LICENSE](LICENSE).
