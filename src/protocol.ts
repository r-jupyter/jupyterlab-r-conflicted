/**
 * The conflicts protocol, documented in the R package's PROTOCOL.md
 * (https://github.com/r-jupyter/jupyter.conflicted). The kernel and this
 * extension are released separately: a change that an older side would
 * misunderstand gets a new version.
 */

/** The comm target the kernel opens a comm to, one at a time per kernel. */
export const COMM_TARGET = 'r-jupyter.conflicted';

/** The versions of the protocol this extension speaks. */
export const PROTOCOL_VERSIONS = [1];

/** A conflict: a name that several packages export. */
export interface IConflict {
  name: string;
  /** The packages that export it, in the kernel's order. */
  packages: string[];
  /**
   * For each package, the code that declares the preference in a notebook,
   * or null when the kernel didn't send it.
   */
  declarations: (string | null)[];
}

/** A conflict that a preference resolved. */
export interface IResolved {
  name: string;
  /** The package whose function R uses. */
  package: string;
  /** The other packages that have it. */
  others: string[];
}

/** What the kernel says of its conflicts. */
export interface IConflictsState {
  /**
   * Whether conflicted is in use. Until then, conflicts don't error: the
   * first package masks the others.
   */
  active: boolean;
  /** The code that attaches conflicted, or null when the kernel didn't say. */
  attach: string | null;
  conflicts: IConflict[];
  /** Empty when the kernel doesn't send them. */
  resolved: IResolved[];
}

/** The MIME type of the choice R displays when a function is ambiguous. */
export const AMBIGUITY_MIME =
  'application/vnd.r-jupyter.conflicted.ambiguity+json';

/** The choice R displays when a cell fails on an ambiguous function. */
export interface IAmbiguity extends IConflict {
  /** For each package, the title of the function's help page, or ''. */
  titles: string[];
}

/** What to do with the data of a comm_open. */
export type ParseResult =
  | { ok: true; state: IConflictsState }
  | { ok: false; reason: 'unsupported-version' | 'invalid' };

/** A message the kernel sends on the comm. */
export type CommMessage =
  | { method: 'update'; state: IConflictsState }
  | { method: 'preferred'; name: string; package: string }
  | { method: 'error'; name: string | null; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(x => typeof x === 'string');
}

function parseConflict(value: unknown): IConflict | null {
  if (!isRecord(value)) {
    return null;
  }
  const { name, packages, declarations } = value;
  if (typeof name !== 'string' || name === '' || !isStringArray(packages)) {
    return null;
  }
  return {
    name,
    packages,
    declarations: packages.map((_, i) => {
      const code = Array.isArray(declarations) ? declarations[i] : undefined;
      return typeof code === 'string' && code !== '' ? code : null;
    })
  };
}

/** Reads the resolved conflicts: optional, those that are invalid ignored. */
function parseResolved(value: unknown): IResolved[] {
  const resolved: IResolved[] = [];
  for (const item of Array.isArray(value) ? value : []) {
    if (
      isRecord(item) &&
      typeof item.name === 'string' &&
      typeof item.package === 'string'
    ) {
      resolved.push({
        name: item.name,
        package: item.package,
        others: isStringArray(item.others) ? item.others : []
      });
    }
  }
  return resolved;
}

/** Reads a state, or returns null if it isn't one. */
function parseState(data: Record<string, unknown>): IConflictsState | null {
  const { active, conflicts } = data;
  if (typeof active !== 'boolean' || !Array.isArray(conflicts)) {
    return null;
  }
  const parsed: IConflict[] = [];
  for (const conflict of conflicts) {
    const result = parseConflict(conflict);
    if (result === null) {
      return null;
    }
    parsed.push(result);
  }
  const attach =
    typeof data.attach === 'string' && data.attach !== '' ? data.attach : null;
  return {
    active,
    attach,
    conflicts: parsed,
    resolved: parseResolved(data.resolved)
  };
}

/**
 * Reads the data the kernel opens the comm with. Fields this extension
 * doesn't know are ignored.
 */
export function parseOpen(data: unknown): ParseResult {
  if (!isRecord(data)) {
    return { ok: false, reason: 'invalid' };
  }
  const { version } = data;
  if (typeof version !== 'number' || !PROTOCOL_VERSIONS.includes(version)) {
    return { ok: false, reason: 'unsupported-version' };
  }
  const state = parseState(data);
  return state === null
    ? { ok: false, reason: 'invalid' }
    : { ok: true, state };
}

/**
 * Reads a message the kernel sends on the comm, or returns null for a
 * message this extension doesn't know, or an invalid one, which it ignores.
 */
export function parseMessage(data: unknown): CommMessage | null {
  if (!isRecord(data)) {
    return null;
  }
  switch (data.method) {
    case 'update': {
      const state = parseState(data);
      return state === null ? null : { method: 'update', state };
    }
    case 'preferred':
      return typeof data.name === 'string' && typeof data.package === 'string'
        ? { method: 'preferred', name: data.name, package: data.package }
        : null;
    case 'error':
      return typeof data.message === 'string'
        ? {
            method: 'error',
            name: typeof data.name === 'string' ? data.name : null,
            message: data.message
          }
        : null;
    default:
      return null;
  }
}

/** Reads the choice R displays, or returns null if it can't be shown. */
export function parseAmbiguity(data: unknown): IAmbiguity | null {
  if (!isRecord(data) || !PROTOCOL_VERSIONS.includes(data.version as number)) {
    return null;
  }
  const conflict = parseConflict(data);
  if (conflict === null || conflict.packages.length < 2) {
    return null;
  }
  const titles = conflict.packages.map((_, i) => {
    const title = Array.isArray(data.titles) ? data.titles[i] : undefined;
    return typeof title === 'string' ? title : '';
  });
  return { ...conflict, titles };
}

/** The request to prefer `pkg`'s `name`, for the rest of the session. */
export function preferRequest(
  name: string,
  pkg: string
): Record<string, string> {
  return { method: 'prefer', name, package: pkg };
}
