import type {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';
import { Notification } from '@jupyterlab/apputils';
import type { ISessionContext } from '@jupyterlab/apputils';
import { IConsoleTracker } from '@jupyterlab/console';
import { INotebookTracker, NotebookActions } from '@jupyterlab/notebook';
import type { NotebookPanel } from '@jupyterlab/notebook';
import type { Cell } from '@jupyterlab/cells';
import { IRenderMimeRegistry } from '@jupyterlab/rendermime';
import type { Kernel } from '@jupyterlab/services';
import { IStatusBar } from '@jupyterlab/statusbar';
import { LabIcon } from '@jupyterlab/ui-components';

import { AmbiguityCard } from './ambiguity';
import type { IOutputPlace } from './ambiguity';
import { CapabilityAnnouncer } from './capabilities';
import { CurrentKernel } from './jupyterlab';
import { ConflictsModel } from './model';
import { ConflictsCount, ConflictsPanel } from './panel';
import type { IConflictActions } from './panel';
import {
  AMBIGUITY_MIME,
  COMM_TARGET,
  PROTOCOL_VERSIONS,
  parseMessage,
  parseOpen
} from './protocol';

/** The id of the explorer, in the left area. */
const PANEL_ID = 'r-jupyter-conflicts';

/** Two arrows that meet: two packages for one name. */
const conflictsIcon = new LabIcon({
  name: '@r-jupyter/jupyterlab-conflicted:conflicts',
  svgstr:
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" viewBox="0 0 24 24">' +
    '<path class="jp-icon3" fill="#616161" d="M4 4h6v2H7.4l4.6 4.6 4.6-4.6H14V4' +
    'h6v6h-2V7.4l-5 5V20h-2v-7.6l-5-5V10H4z"/></svg>'
});

/**
 * Kernel statuses after which the state of the kernel's previous process is
 * gone (PROTOCOL.md, "Lifecycle").
 */
const ENDED: Kernel.Status[] = ['restarting', 'autorestarting', 'dead'];

/**
 * Registers the comm target on a kernel connection, and forgets the
 * kernel's state when it restarts. JupyterLab keeps the targets of a
 * connection across restarts, so once is enough.
 */
function registerTarget(
  kernel: Kernel.IKernelConnection,
  model: ConflictsModel
): void {
  kernel.statusChanged.connect((_, status) => {
    if (ENDED.includes(status)) {
      model.removeKernel(kernel.id);
    }
  });
  kernel.disposed.connect(() => {
    model.removeKernel(kernel.id);
  });
  // The callback must not throw: JupyterLab would close the comm.
  kernel.registerCommTarget(COMM_TARGET, (comm, msg) => {
    const result = parseOpen(msg.content.data);
    if (!result.ok) {
      console.warn(
        `${COMM_TARGET}: ignored comm ${comm.commId}: ${result.reason}`
      );
      comm.close(
        result.reason === 'unsupported-version'
          ? { reason: result.reason, versions: PROTOCOL_VERSIONS }
          : { reason: result.reason }
      );
      return;
    }
    const kernelId = kernel.id;
    const commId = comm.commId;
    model.open(
      kernelId,
      commId,
      { send: data => void comm.send(data) },
      result.state
    );
    comm.onMsg = msg => {
      const message = parseMessage(msg.content.data);
      if (message?.method === 'update') {
        model.update(kernelId, commId, message.state);
      } else if (message?.method === 'preferred') {
        model.answered(kernelId, commId, message.name);
      } else if (message?.method === 'error') {
        model.answered(kernelId, commId, message.name);
        Notification.error(message.message, { autoClose: 5000 });
      }
    };
    comm.onClose = () => {
      model.close(kernelId, commId);
    };
  });
}

/**
 * Registers the comm target on each kernel the session connects to.
 */
function watch(
  sessionContext: ISessionContext,
  model: ConflictsModel,
  registered: WeakSet<Kernel.IKernelConnection>
): void {
  const connect = () => {
    const kernel = sessionContext.session?.kernel;
    // A connection that doesn't handle comms shares the state of the one
    // that does.
    if (kernel && kernel.handleComms && !registered.has(kernel)) {
      registered.add(kernel);
      registerTarget(kernel, model);
    }
  };
  sessionContext.kernelChanged.connect(connect);
  sessionContext.disposed.connect(() => {
    sessionContext.kernelChanged.disconnect(connect);
  });
  connect();
}

const plugin: JupyterFrontEndPlugin<void> = {
  id: '@r-jupyter/jupyterlab-conflicted:plugin',
  description:
    'Shows the conflicts of the R package conflicted, and resolves them',
  autoStart: true,
  optional: [
    INotebookTracker,
    IConsoleTracker,
    IStatusBar,
    IRenderMimeRegistry
  ],
  activate: (
    app: JupyterFrontEnd,
    notebooks: INotebookTracker | null,
    consoles: IConsoleTracker | null,
    statusBar: IStatusBar | null,
    rendermime: IRenderMimeRegistry | null
  ) => {
    const current = new CurrentKernel(app.shell);
    const model = new ConflictsModel();
    const registered = new WeakSet<Kernel.IKernelConnection>();

    // The current widget, if it is a notebook on the kernel.
    const notebookOf = (kernelId: string) => {
      const panel = notebooks?.currentWidget;
      return panel &&
        panel === app.shell.currentWidget &&
        panel.sessionContext.session?.kernel?.id === kernelId
        ? panel
        : null;
    };

    const actions: IConflictActions = {
      canDeclare: () => current.id !== null && notebookOf(current.id) !== null,
      // Only the new cell runs: the cells around it may have side effects.
      declare: (kernelId, code, after) => {
        const panel = notebookOf(kernelId);
        if (!panel) {
          return;
        }
        const notebook = panel.content;
        // Preferences go with the line that attaches conflicted, where the
        // notebook has it: the user stays on the same cell.
        const active = notebook.activeCell;
        const anchor =
          after === null
            ? -1
            : notebook.widgets.findIndex(
                cell =>
                  cell.model.type === 'code' &&
                  cell.model.sharedModel
                    .getSource()
                    .split('\n')
                    .some(line => line.trim() === after)
              );
        notebook.deselectAll();
        if (anchor >= 0) {
          notebook.activeCellIndex = anchor;
          NotebookActions.insertBelow(notebook);
        } else {
          NotebookActions.insertAbove(notebook);
        }
        const cell = notebook.activeCell;
        if (!cell || cell.model.type !== 'code') {
          return;
        }
        cell.model.sharedModel.setSource(code);
        void NotebookActions.run(notebook, panel.sessionContext);
        if (anchor >= 0 && active) {
          notebook.deselectAll();
          notebook.activeCellIndex = notebook.widgets.indexOf(active);
        }
      },
      prefer: (kernelId, name, pkg) => {
        try {
          model.prefer(kernelId, name, pkg);
        } catch (reason) {
          Notification.error(`Could not ask the kernel: ${reason}`);
        }
      }
    };

    const panel = new ConflictsPanel(model, current, actions);
    panel.id = PANEL_ID;
    panel.title.icon = conflictsIcon;
    panel.title.caption = 'Conflicts';
    app.shell.add(panel, 'left', { rank: 900 });
    // Whether the current widget is a notebook decides if a conflict can be
    // declared in it.
    app.shell.currentChanged?.connect(() => panel.render());

    if (statusBar) {
      const count = new ConflictsCount(model, current, () =>
        app.shell.activateById(PANEL_ID)
      );
      statusBar.registerStatusItem('@r-jupyter/jupyterlab-conflicted:count', {
        item: count,
        align: 'left',
        rank: 1000,
        isActive: () => count.count > 0,
        activeStateChanged: count.changed
      });
    }

    // The choice R displays in a cell's output when a function is
    // ambiguous: it finds its cell when it is clicked.
    const locate = (node: HTMLElement): IOutputPlace | null => {
      let found: { panel: NotebookPanel; cell: Cell } | null = null;
      notebooks?.forEach(panel => {
        const cell = panel.content.widgets.find(c => c.node.contains(node));
        if (!found && cell) {
          found = { panel, cell };
        }
      });
      if (found === null) {
        return null;
      }
      const { panel, cell } = found as { panel: NotebookPanel; cell: Cell };
      const notebook = panel.content;
      // Makes `cell` the only selected cell, so that running runs it alone.
      const select = () => {
        notebook.deselectAll();
        notebook.activeCellIndex = notebook.widgets.indexOf(cell);
      };
      return {
        kernelId: panel.sessionContext.session?.kernel?.id ?? null,
        declareAbove: code => {
          select();
          NotebookActions.insertAbove(notebook);
          const inserted = notebook.activeCell;
          if (!inserted || inserted.model.type !== 'code') {
            return;
          }
          inserted.model.sharedModel.setSource(code);
          void NotebookActions.run(notebook, panel.sessionContext);
        },
        rerun: () => {
          select();
          void NotebookActions.run(notebook, panel.sessionContext);
        }
      };
    };
    rendermime?.addFactory(
      {
        safe: true,
        mimeTypes: [AMBIGUITY_MIME],
        defaultRank: 50,
        createRenderer: () => new AmbiguityCard(model, locate)
      },
      50
    );

    // Kernels can tell that this frontend shows their conflicts.
    const announcer = new CapabilityAnnouncer({
      [COMM_TARGET]: { protocols: PROTOCOL_VERSIONS }
    });

    // A kernel shut down, from this page or elsewhere, takes its state.
    const kernels = app.serviceManager.kernels;
    kernels.runningChanged.connect((_, running) => {
      const alive = new Set(running.map(model => model.id));
      for (const kernelId of model.kernels()) {
        if (!alive.has(kernelId)) {
          model.removeKernel(kernelId);
        }
      }
    });

    // The comm target first: the kernel may open a comm as soon as it hears.
    const follow = (sessionContext: ISessionContext) => {
      watch(sessionContext, model, registered);
      announcer.watch(sessionContext);
    };
    for (const tracker of [notebooks, consoles]) {
      tracker?.forEach(widget => follow(widget.sessionContext));
      tracker?.widgetAdded.connect((_, widget) =>
        follow(widget.sessionContext)
      );
    }
  }
};

export default plugin;
