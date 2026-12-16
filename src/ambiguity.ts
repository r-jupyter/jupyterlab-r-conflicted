import type { IRenderMime } from '@jupyterlab/rendermime-interfaces';
import { Signal } from '@lumino/signaling';
import { Widget } from '@lumino/widgets';

import type { ConflictsModel } from './model';
import { AMBIGUITY_MIME, parseAmbiguity } from './protocol';
import type { IAmbiguity } from './protocol';

/** Where an output is: its notebook cell, and the cell's kernel. */
export interface IOutputPlace {
  kernelId: string | null;
  /** Writes `code` in a new cell above the output's cell, and runs it. */
  declareAbove(code: string): void;
  /** Runs the output's cell again. */
  rerun(): void;
}

/** Finds where an output's node is, or null outside a notebook. */
export type OutputLocator = (node: HTMLElement) => IOutputPlace | null;

/** The class of an output area whose error the choice hides. */
const HIDES_ERROR = 'jp-r-mod-hidesError';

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
  const node = element('button', `jp-Button jp-mod-styled ${className}`, text);
  node.type = 'button';
  node.title = title;
  node.disabled = disabled;
  node.addEventListener('click', onClick);
  return node;
}

/**
 * The choice R displays when a cell fails on an ambiguous function, in place
 * of the error: the packages, and how to choose one. The error stays in the
 * notebook, hidden until the user asks for it.
 *
 * Choosing works only while the cell's kernel still reports the conflict: a
 * saved notebook, or a later session, shows the choice as a record.
 */
export class AmbiguityCard extends Widget implements IRenderMime.IRenderer {
  constructor(
    private readonly _model: ConflictsModel,
    private readonly _locate: OutputLocator
  ) {
    super();
    this.addClass('jp-r-AmbiguityCard');
    _model.changed.connect(this.render, this);
  }

  async renderModel(model: IRenderMime.IMimeModel): Promise<void> {
    this._ambiguity = parseAmbiguity(model.data[AMBIGUITY_MIME]);
    this.render();
  }

  dispose(): void {
    Signal.clearData(this);
    super.dispose();
  }

  protected onAfterAttach(): void {
    this._hideError(this._errorHidden);
    this.render();
  }

  /** Renders the choice again, for the current state of the kernel. */
  render(): void {
    const node = this.node;
    node.replaceChildren();
    const ambiguity = this._ambiguity;
    if (ambiguity === null) {
      return;
    }
    const place = this.isAttached ? this._locate(this.node) : null;
    const kernelId = place?.kernelId ?? null;
    const conflicts = this._model.get(kernelId);
    const unresolved =
      conflicts?.state.active === true &&
      conflicts.state.conflicts.some(c => c.name === ambiguity.name);
    const pending = conflicts?.pending.has(ambiguity.name) ?? false;

    const title = element('div', 'jp-r-AmbiguityCard-title');
    title.append('Ambiguous function: ');
    title.appendChild(
      element('code', 'jp-r-AmbiguityCard-name', `${ambiguity.name}()`)
    );
    node.appendChild(title);

    if (place !== null && conflicts !== null && !unresolved) {
      this._renderResolved(ambiguity, place);
      return;
    }
    node.appendChild(
      element(
        'p',
        'jp-r-AmbiguityCard-text',
        `${ambiguity.packages.length} attached packages export it. ` +
          'Which one do you mean?'
      )
    );
    const live = place !== null && kernelId !== null && unresolved;
    ambiguity.packages.forEach((pkg, i) => {
      node.appendChild(this._option(ambiguity, i, live && !pending, place));
    });
    if (!live) {
      node.appendChild(
        element(
          'p',
          'jp-r-AmbiguityCard-note',
          'Run the cell again to choose: this kernel no longer reports ' +
            'the conflict.'
        )
      );
    }
    this._renderErrorToggle();
  }

  private _option(
    ambiguity: IAmbiguity,
    i: number,
    enabled: boolean,
    place: IOutputPlace | null
  ): HTMLElement {
    const pkg = ambiguity.packages[i];
    const code = ambiguity.declarations[i];
    const row = element('div', 'jp-r-AmbiguityCard-option');
    row.dataset.package = pkg;
    const label = element('div', 'jp-r-AmbiguityCard-label');
    label.appendChild(
      element(
        'code',
        'jp-r-AmbiguityCard-qualified',
        `${pkg}::${ambiguity.name}()`
      )
    );
    if (ambiguity.titles[i]) {
      label.appendChild(
        element('div', 'jp-r-AmbiguityCard-description', ambiguity.titles[i])
      );
    }
    row.appendChild(label);

    const actions = element('div', 'jp-r-AmbiguityCard-actions');
    actions.appendChild(
      button(
        'jp-mod-accept jp-r-AmbiguityCard-declare',
        `Use ${pkg}`,
        code === null
          ? 'The kernel did not say how to declare it'
          : `Add ${code} above this cell, and run it`,
        !enabled || code === null,
        () => {
          if (code !== null && place !== null) {
            this._chosen = pkg;
            place.declareAbove(code);
          }
        }
      )
    );
    actions.appendChild(
      button(
        'jp-r-AmbiguityCard-prefer',
        'Session only',
        `Prefer ${pkg}::${ambiguity.name}() until the kernel restarts, ` +
          'without changing the notebook',
        !enabled,
        () => {
          const kernelId = place?.kernelId;
          if (kernelId) {
            this._chosen = pkg;
            this._model.prefer(kernelId, ambiguity.name, pkg);
          }
        }
      )
    );
    row.appendChild(actions);
    return row;
  }

  /** The conflict is gone: offer to run the cell again, never on its own. */
  private _renderResolved(ambiguity: IAmbiguity, place: IOutputPlace): void {
    const text =
      this._chosen === null
        ? `${ambiguity.name}() is no longer ambiguous.`
        : `${ambiguity.name}() now comes from ${this._chosen}.`;
    const row = element('div', 'jp-r-AmbiguityCard-resolved');
    row.appendChild(element('span', 'jp-r-AmbiguityCard-text', text));
    row.appendChild(
      button(
        'jp-mod-accept jp-r-AmbiguityCard-rerun',
        'Run the cell again',
        'Run this cell again, now that the function is no longer ambiguous',
        false,
        () => place.rerun()
      )
    );
    this.node.appendChild(row);
    this._renderErrorToggle();
  }

  private _renderErrorToggle(): void {
    const toggle = element(
      'button',
      'jp-r-AmbiguityCard-toggle',
      this._errorHidden ? 'Show the error' : 'Hide the error'
    );
    toggle.type = 'button';
    toggle.addEventListener('click', () => {
      this._errorHidden = !this._errorHidden;
      this._hideError(this._errorHidden);
      this.render();
    });
    this.node.appendChild(toggle);
  }

  /** Hides, or shows, the output after this one: the error R reports next. */
  private _hideError(hidden: boolean): void {
    this.node.closest('.jp-OutputArea')?.classList.toggle(HIDES_ERROR, hidden);
  }

  private _ambiguity: IAmbiguity | null = null;
  private _chosen: string | null = null;
  private _errorHidden = true;
}
