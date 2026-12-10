import { describe, expect, it } from 'vitest';
import { graphBranches } from './graph';
import { defaultMachine, exportMt, makeRun, parseFile, serialize } from './machine';

// Test-only machine: change 0 to 1, move right, then stop on the blank.
const sampleMt = '# 0 1\n00 # 0 00 1 + 00 1 +\n';

describe('machine', () => {
  it('starts with the required alphabet and no sample rules', () => {
    expect(defaultMachine.states).toEqual(['0', '1', '2', '8']);
    expect(defaultMachine.alphabet).toBe('#,012');
    expect(defaultMachine.rules).toEqual([]);
  });

  it('round-trips an MT table and executes it', () => {
    const m = parseFile(sampleMt, 'machine.mt');
    expect(parseFile(exportMt(m)).rules).toEqual(m.rules);
    expect(parseFile(serialize(m), 'legacy.json').rules).toEqual(m.rules);
    const run = makeRun({ ...m, input: '0' });
    const moved = run.next(run.initial)!;
    expect([moved.head, moved.tape.get(0)]).toEqual([1, '1']);
    const stopped = run.next(moved)!;
    expect([stopped.q, stopped.step, stopped.head, stopped.done?.pl]).toEqual(['0', 2, 1, 'Reguła kazała się zatrzymać.']);
    expect(run.next(stopped)).toBeNull();
  });

  it('keeps target-only states and all incident edges when filtering', () => {
    const m = parseFile('# 0\n08 # - 00 0 +\n');
    expect(m.states).toEqual(['0', '8']);
    expect(graphBranches(m, '8').map((b) => [b.state, b.edges.length])).toEqual([['0', 1], ['8', 0]]);
    expect(parseFile(exportMt(m)).rules).toEqual(m.rules);
  });

  it('does not silently lose non-representable rules on export', () => {
    const m = parseFile(sampleMt);
    expect(() => exportMt({ ...m, rules: m.rules.slice(0, 1) })).toThrow(/pełnej tablicy/);
    const [q, read, write, , target] = m.rules[0];
    m.rules[0] = [q, read, write, 'S', target];
    expect(() => exportMt(m)).toThrow(/nie ma ruchu S/);
  });
});
