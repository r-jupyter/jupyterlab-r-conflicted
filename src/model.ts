import { Signal } from '@lumino/signaling';
import type { ISignal } from '@lumino/signaling';

import { preferRequest } from './protocol';
import type { IConflictsState } from './protocol';

/** What the model needs of a comm: sending to the kernel. */
export interface ISender {
  send(data: Record<string, string>): void;
}

/** A kernel's state, from its latest comm. */
export interface IKernelConflicts {
  commId: string;
  state: IConflictsState;
  /** The names whose preference was asked, and not answered yet. */
  pending: ReadonlySet<string>;
}

interface IEntry {
  commId: string;
  sender: ISender;
  state: IConflictsState;
  pending: Set<string>;
}

/**
 * The conflicts of each kernel, by kernel id. The latest comm of a kernel
 * replaces its state, and messages on earlier comms are ignored (PROTOCOL.md,
 * "Transport").
 */
export class ConflictsModel {
  /** Emitted with the id of a kernel whose state changed. */
  get changed(): ISignal<this, string> {
    return this._changed;
  }

  /** The kernel's state, or null if it has none. */
  get(kernelId: string | null): IKernelConflicts | null {
    const entry = kernelId === null ? undefined : this._kernels.get(kernelId);
    return entry
      ? { commId: entry.commId, state: entry.state, pending: entry.pending }
      : null;
  }

  /** The kernels with a state. */
  kernels(): string[] {
    return [...this._kernels.keys()];
  }

  /** A new comm: its state replaces the kernel's. */
  open(
    kernelId: string,
    commId: string,
    sender: ISender,
    state: IConflictsState
  ): void {
    this._kernels.set(kernelId, {
      commId,
      sender,
      state,
      pending: new Set()
    });
    this._changed.emit(kernelId);
  }

  /** An update on a comm, ignored unless it is the kernel's latest. */
  update(kernelId: string, commId: string, state: IConflictsState): void {
    const entry = this._latest(kernelId, commId);
    if (!entry) {
      return;
    }
    entry.state = state;
    // A name that is no longer a conflict needs no answer.
    const names = new Set(state.conflicts.map(c => c.name));
    for (const name of [...entry.pending]) {
      if (!names.has(name)) {
        entry.pending.delete(name);
      }
    }
    this._changed.emit(kernelId);
  }

  /** The kernel answered a request about `name`. */
  answered(kernelId: string, commId: string, name: string | null): void {
    const entry = this._latest(kernelId, commId);
    if (!entry) {
      return;
    }
    if (name === null) {
      entry.pending.clear();
    } else {
      entry.pending.delete(name);
    }
    this._changed.emit(kernelId);
  }

  /** The kernel's comm closed: its state is gone, if it was the latest. */
  close(kernelId: string, commId: string): void {
    if (this._latest(kernelId, commId)) {
      this.removeKernel(kernelId);
    }
  }

  /** The kernel restarted, died or shut down. */
  removeKernel(kernelId: string): void {
    if (this._kernels.delete(kernelId)) {
      this._changed.emit(kernelId);
    }
  }

  /**
   * Asks the kernel to prefer `pkg`'s `name`. Returns false if the kernel
   * has no state, or a request for `name` is already waiting.
   */
  prefer(kernelId: string, name: string, pkg: string): boolean {
    const entry = this._kernels.get(kernelId);
    if (!entry || entry.pending.has(name)) {
      return false;
    }
    entry.pending.add(name);
    this._changed.emit(kernelId);
    try {
      entry.sender.send(preferRequest(name, pkg));
    } catch (reason) {
      entry.pending.delete(name);
      this._changed.emit(kernelId);
      throw reason;
    }
    return true;
  }

  private _latest(kernelId: string, commId: string): IEntry | undefined {
    const entry = this._kernels.get(kernelId);
    return entry?.commId === commId ? entry : undefined;
  }

  private readonly _kernels = new Map<string, IEntry>();
  private readonly _changed = new Signal<this, string>(this);
}
