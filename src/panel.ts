import { Signal } from '@lumino/signaling';
import type { ISignal } from '@lumino/signaling';
import { Widget } from '@lumino/widgets';

import type { CurrentKernel } from './jupyterlab';
import type { ConflictsModel } from './model';
import type { IConflict, IResolved } from './protocol';

/** What the explorer does when the user chooses a package. */
export interface IConflictActions {
  /**
   * Whether the conflict can be declared in a document: the current widget
   * is a notebook.
   */
  canDeclare(): boolean;
  /**
   * Writes the code in the document, and runs it: after the cell that has
   * the line `after`, or above the active cell.
   */
  declare(kernelId: string, code: string, after: string | null): void;
  /** Asks the kernel to prefer the package, for this session only. */
  prefer(kernelId: string, name: string, pkg: string): void;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function button(
  className: string,
  text: string,
  title: string,
  disabled: boolean,
  onClick: () => void
): HTMLButtonElement {
  const node = element('button', `jp-Button ${className}`, text);
  node.type = 'button';
  node.title = title;
  node.disabled = disabled;
  node.addEventListener('click', onClick);
  return node;
}

/** The text that tells how many conflicts there are. */
export function countText(count: number): string {
  return count === 1 ? '1 conflict' : `${count} conflicts`;
}

/**
 * The conflict explorer: the conflicts of the current widget's kernel, and
 * for each, its packages and how to choose one.
 */
export class ConflictsPanel extends Widget {
  constructor(
    private readonly _model: ConflictsModel,
    private readonly _current: CurrentKernel,
    private readonly _actions: IConflictActions
  ) {
    super();
    this.addClass('jp-r-ConflictsPanel');
    _model.changed.connect(this._onModelChanged, this);
    _current.changed.connect(this.render, this);
    this.render();
  }

  dispose(): void {
    Signal.clearData(this);
    super.dispose();
  }

  private _onModelChanged(_: ConflictsModel, kernelId: string): void {
    if (kernelId === this._current.id) {
      this.render();
    }
  }

  /** Renders the current kernel's state again. */
  render(): void {
    const node = this.node;
    node.replaceChildren();
    node.appendChild(element('h2', 'jp-r-ConflictsPanel-title', 'Conflicts'));

    const kernelId = this._current.id;
    const conflicts = this._model.get(kernelId);
    if (kernelId === null || conflicts === null) {
      node.appendChild(
        this._message(
          'No conflicts to show for this kernel. In an R notebook, load ' +
            'jupyter.conflicted to explore the conflicts of conflicted.'
        )
      );
      return;
    }
    const { state, pending } = conflicts;
    if (!state.active) {
      this._renderMasks(kernelId, state.conflicts, state.attach);
      return;
    }
    if (state.conflicts.length === 0) {
      node.appendChild(
        this._message(
          state.resolved.length === 0 ? 'No conflicts.' : 'No conflicts left.'
        )
      );
    } else {
      node.appendChild(
        this._message(
          `${countText(state.conflicts.length)}: functions that several ` +
            'attached packages export. Choose the one you mean.'
        )
      );
      const list = element('ul', 'jp-r-ConflictsPanel-list');
      for (const conflict of state.conflicts) {
        list.appendChild(
          this._conflict(
            kernelId,
            conflict,
            state.attach,
            pending.has(conflict.name)
          )
        );
      }
      node.appendChild(list);
    }
    if (state.resolved.length > 0) {
      this._renderResolved(state.resolved);
    }
  }

  /** The conflicts that a preference resolved, and the package it chose. */
  private _renderResolved(resolved: IResolved[]): void {
    this.node.appendChild(
      element('h3', 'jp-r-ConflictsPanel-subtitle', 'Resolved')
    );
    const list = element('ul', 'jp-r-ConflictsPanel-list');
    for (const { name, package: pkg, others } of resolved) {
      const item = element('li', 'jp-r-Resolved');
      item.dataset.name = name;
      const label = element('code', 'jp-r-Resolved-name');
      label.append(
        element('span', 'jp-r-Resolved-pkg', `${pkg}::`),
        element('span', 'jp-r-Conflict-name', name)
      );
      item.appendChild(label);
      if (others.length > 0) {
        item.appendChild(
          element('span', 'jp-r-Resolved-others', `not ${others.join(', ')}`)
        );
      }
      list.appendChild(item);
    }
    this.node.appendChild(list);
  }

  /**
   * Before conflicted is attached: what masks what, and how to make
   * conflicts errors.
   */
  private _renderMasks(
    kernelId: string,
    conflicts: IConflict[],
    attach: string | null
  ): void {
    const node = this.node;
    node.appendChild(
      this._message(
        conflicts.length === 0
          ? 'conflicted is not attached. Once it is, ambiguous functions ' +
              'are errors, and you choose here.'
          : 'conflicted is not attached: R uses the first package, which ' +
              'masks the others. Once it is, these are errors, and you ' +
              'choose here.'
      )
    );
    if (attach !== null) {
      const row = element('div', 'jp-r-ConflictsPanel-attach');
      row.appendChild(
        button(
          'jp-mod-styled jp-mod-accept jp-r-ConflictsPanel-attachButton',
          'Use conflicted',
          `Add ${attach} to the notebook, above the active cell, and run it`,
          !this._actions.canDeclare(),
          () => this._actions.declare(kernelId, attach, null)
        )
      );
      node.appendChild(row);
    }
    const list = element('ul', 'jp-r-ConflictsPanel-list');
    for (const conflict of conflicts) {
      const item = element('li', 'jp-r-Conflict jp-mod-masked');
      item.dataset.name = conflict.name;
      item.appendChild(element('code', 'jp-r-Conflict-name', conflict.name));
      const [winner, ...masked] = conflict.packages;
      item.appendChild(
        element(
          'div',
          'jp-r-Conflict-mask',
          `${winner} masks ${masked.join(', ')}`
        )
      );
      list.appendChild(item);
    }
    node.appendChild(list);
  }

  private _message(text: string): HTMLElement {
    return element('p', 'jp-r-ConflictsPanel-message', text);
  }

  private _conflict(
    kernelId: string,
    conflict: IConflict,
    attach: string | null,
    pending: boolean
  ): HTMLElement {
    const item = element('li', 'jp-r-Conflict');
    item.dataset.name = conflict.name;
    item.appendChild(element('code', 'jp-r-Conflict-name', conflict.name));

    const canDeclare = this._actions.canDeclare();
    conflict.packages.forEach((pkg, i) => {
      const row = element('div', 'jp-r-Conflict-package');
      row.dataset.package = pkg;
      // The package is what differs between rows: the name is the
      // conflict's heading.
      const label = element('span', 'jp-r-Conflict-pkg', pkg);
      label.title = `${pkg}::${conflict.name}`;
      row.appendChild(label);
      const code = conflict.declarations[i];
      const actions = element('span', 'jp-r-Conflict-actions');
      actions.appendChild(
        button(
          'jp-mod-styled jp-mod-accept jp-r-Conflict-declare',
          'Declare',
          code === null
            ? 'The kernel did not say how to declare it'
            : `Add ${code} to the notebook, and run it`,
          pending || code === null || !canDeclare,
          () => {
            if (code !== null) {
              this._actions.declare(kernelId, code, attach);
            }
          }
        )
      );
      actions.appendChild(
        button(
          'jp-mod-styled jp-r-Conflict-prefer',
          'Session',
          `Prefer ${pkg}::${conflict.name} until the kernel restarts, ` +
            'without changing the notebook',
          pending,
          () => this._actions.prefer(kernelId, conflict.name, pkg)
        )
      );
      row.appendChild(actions);
      item.appendChild(row);
    });
    return item;
  }
}

/**
 * The number of conflicts of the current kernel, for the status bar. Shown
 * only when there are some; a click opens the explorer.
 */
export class ConflictsCount extends Widget {
  constructor(
    private readonly _model: ConflictsModel,
    private readonly _current: CurrentKernel,
    onClick: () => void
  ) {
    super();
    this.addClass('jp-r-ConflictsCount');
    this._text = element('span', 'jp-StatusBar-TextItem');
    this.node.appendChild(this._text);
    this.node.title = 'Show the conflicts';
    this.node.addEventListener('click', onClick);
    _model.changed.connect(this.render, this);
    _current.changed.connect(this.render, this);
    this.render();
  }

  dispose(): void {
    Signal.clearData(this);
    super.dispose();
  }

  /** The number of conflicts of the current kernel. */
  get count(): number {
    const state = this._model.get(this._current.id)?.state;
    return state?.active ? state.conflicts.length : 0;
  }

  /** Emitted when the count may have changed, and with it whether it shows. */
  get changed(): ISignal<this, void> {
    return this._changed;
  }

  render(): void {
    this._text.textContent = countText(this.count);
    this._changed.emit();
  }

  private readonly _text: HTMLSpanElement;
  private readonly _changed = new Signal<this, void>(this);
}
