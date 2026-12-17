import { ConflictsModel } from '../model';
import type { IConflictsState } from '../protocol';

const filter = {
  name: 'filter',
  packages: ['dplyr', 'stats'],
  declarations: [null, null]
};
const lag = { ...filter, name: 'lag' };

function state(...conflicts: (typeof filter)[]): IConflictsState {
  return { active: true, attach: null, conflicts, resolved: [] };
}

function sender() {
  const sent: Record<string, string>[] = [];
  return { sent, send: (data: Record<string, string>) => sent.push(data) };
}

describe('ConflictsModel', () => {
  it('keeps the state of each kernel', () => {
    const model = new ConflictsModel();
    model.open('k1', 'c1', sender(), state(filter));
    model.open('k2', 'c2', sender(), state());
    expect(model.get('k1')?.state.conflicts).toEqual([filter]);
    expect(model.get('k2')?.state.conflicts).toEqual([]);
    expect(model.get('k3')).toBeNull();
    expect(model.get(null)).toBeNull();
  });

  it('follows updates of the latest comm only', () => {
    const model = new ConflictsModel();
    model.open('k1', 'old', sender(), state(filter));
    model.open('k1', 'new', sender(), state(filter, lag));
    model.update('k1', 'old', state());
    expect(model.get('k1')?.state.conflicts).toHaveLength(2);
    model.update('k1', 'new', state(lag));
    expect(model.get('k1')?.state.conflicts).toEqual([lag]);
  });

  it('forgets a kernel when its latest comm closes', () => {
    const model = new ConflictsModel();
    model.open('k1', 'old', sender(), state(filter));
    model.open('k1', 'new', sender(), state(filter));
    model.close('k1', 'old');
    expect(model.get('k1')).not.toBeNull();
    model.close('k1', 'new');
    expect(model.get('k1')).toBeNull();
  });

  it('emits the kernel whose state changed', () => {
    const model = new ConflictsModel();
    const changed: string[] = [];
    model.changed.connect((_, kernelId) => changed.push(kernelId));
    model.open('k1', 'c1', sender(), state(filter));
    model.update('k1', 'c1', state());
    model.removeKernel('k1');
    model.removeKernel('k1');
    expect(changed).toEqual(['k1', 'k1', 'k1']);
  });

  it('asks the kernel once per name until it answers', () => {
    const model = new ConflictsModel();
    const comm = sender();
    model.open('k1', 'c1', comm, state(filter, lag));

    expect(model.prefer('k1', 'filter', 'dplyr')).toBe(true);
    expect(model.prefer('k1', 'filter', 'stats')).toBe(false);
    expect(model.prefer('k2', 'filter', 'dplyr')).toBe(false);
    expect(comm.sent).toEqual([
      { method: 'prefer', name: 'filter', package: 'dplyr' }
    ]);
    expect([...model.get('k1')!.pending]).toEqual(['filter']);

    model.answered('k1', 'c1', 'filter');
    expect(model.get('k1')!.pending.size).toBe(0);
  });

  it('stops waiting for names that are no longer conflicts', () => {
    const model = new ConflictsModel();
    model.open('k1', 'c1', sender(), state(filter, lag));
    model.prefer('k1', 'filter', 'dplyr');
    model.prefer('k1', 'lag', 'dplyr');
    model.update('k1', 'c1', state(lag));
    expect([...model.get('k1')!.pending]).toEqual(['lag']);
  });

  it('does not wait when the request could not be sent', () => {
    const model = new ConflictsModel();
    const broken = {
      send: () => {
        throw new Error('closed');
      }
    };
    model.open('k1', 'c1', broken, state(filter));
    expect(() => model.prefer('k1', 'filter', 'dplyr')).toThrow('closed');
    expect(model.get('k1')!.pending.size).toBe(0);
  });
});
