import {
  parseAmbiguity,
  parseMessage,
  parseOpen,
  preferRequest
} from '../protocol';

const filter = {
  name: 'filter',
  packages: ['dplyr', 'stats'],
  declarations: [
    'conflicted::conflicts_prefer(dplyr::filter)',
    'conflicted::conflicts_prefer(stats::filter)'
  ]
};

describe('parseOpen', () => {
  it('reads a state', () => {
    expect(
      parseOpen({ version: 1, active: true, conflicts: [filter] })
    ).toEqual({
      ok: true,
      state: { active: true, attach: null, conflicts: [filter], resolved: [] }
    });
  });

  it('reads conflicts before conflicted is attached, and how to attach it', () => {
    expect(
      parseOpen({
        version: 1,
        active: false,
        attach: 'library(conflicted)',
        conflicts: [filter]
      })
    ).toEqual({
      ok: true,
      state: {
        active: false,
        attach: 'library(conflicted)',
        conflicts: [filter],
        resolved: []
      }
    });
  });

  it('reads resolved conflicts, and ignores invalid ones', () => {
    const lag = { name: 'lag', package: 'dplyr', others: ['stats'] };
    const result = parseOpen({
      version: 1,
      active: true,
      conflicts: [],
      resolved: [lag, { name: 'select' }, 'filter']
    });
    expect(result).toEqual({
      ok: true,
      state: { active: true, attach: null, conflicts: [], resolved: [lag] }
    });
  });

  it('ignores fields it does not know', () => {
    const result = parseOpen({
      version: 1,
      active: true,
      conflicts: [{ ...filter, title: 'Keep rows' }],
      kernel: 'xr'
    });
    expect(result).toEqual({
      ok: true,
      state: { active: true, attach: null, conflicts: [filter], resolved: [] }
    });
  });

  it('accepts conflicts without declarations', () => {
    const result = parseOpen({
      version: 1,
      active: true,
      conflicts: [{ name: 'filter', packages: ['dplyr', 'stats'] }]
    });
    expect(result.ok && result.state.conflicts[0].declarations).toEqual([
      null,
      null
    ]);
  });

  it('refuses versions it does not speak', () => {
    for (const version of [undefined, 0, 2, '1']) {
      expect(parseOpen({ version, active: true, conflicts: [] })).toEqual({
        ok: false,
        reason: 'unsupported-version'
      });
    }
  });

  it('refuses invalid states', () => {
    for (const data of [
      null,
      'state',
      [],
      { version: 1 },
      { version: 1, active: 'yes', conflicts: [] },
      { version: 1, active: true, conflicts: {} },
      { version: 1, active: true, conflicts: [{ name: '', packages: [] }] },
      { version: 1, active: true, conflicts: [{ name: 'f', packages: [1] }] }
    ]) {
      expect(parseOpen(data)).toEqual({ ok: false, reason: 'invalid' });
    }
  });
});

describe('parseMessage', () => {
  it('reads updates', () => {
    expect(
      parseMessage({ method: 'update', active: true, conflicts: [] })
    ).toEqual({
      method: 'update',
      state: { active: true, attach: null, conflicts: [], resolved: [] }
    });
  });

  it('reads answers', () => {
    expect(
      parseMessage({ method: 'preferred', name: 'filter', package: 'dplyr' })
    ).toEqual({ method: 'preferred', name: 'filter', package: 'dplyr' });
    expect(
      parseMessage({ method: 'error', name: 'filter', message: 'No.' })
    ).toEqual({ method: 'error', name: 'filter', message: 'No.' });
    expect(parseMessage({ method: 'error', message: 'No.' })).toEqual({
      method: 'error',
      name: null,
      message: 'No.'
    });
  });

  it('ignores messages it does not know, or invalid ones', () => {
    for (const data of [
      null,
      { method: 'remove' },
      { method: 'update', active: true },
      { method: 'preferred', name: 'filter' },
      { method: 'error' }
    ]) {
      expect(parseMessage(data)).toBeNull();
    }
  });
});

describe('preferRequest', () => {
  it('names the function and the package', () => {
    expect(preferRequest('filter', 'dplyr')).toEqual({
      method: 'prefer',
      name: 'filter',
      package: 'dplyr'
    });
  });
});

describe('parseAmbiguity', () => {
  it('reads the choice, with the titles of the help pages', () => {
    expect(
      parseAmbiguity({ version: 1, ...filter, titles: ['Keep rows', ''] })
    ).toEqual({ ...filter, titles: ['Keep rows', ''] });
  });

  it('accepts a choice without titles', () => {
    expect(parseAmbiguity({ version: 1, ...filter })?.titles).toEqual(['', '']);
  });

  it('refuses what it cannot show', () => {
    for (const data of [
      null,
      { ...filter },
      { version: 2, ...filter },
      { version: 1, name: 'filter', packages: ['dplyr'] }
    ]) {
      expect(parseAmbiguity(data)).toBeNull();
    }
  });
});
