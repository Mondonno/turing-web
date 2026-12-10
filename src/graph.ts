import type { Direction, Machine } from './machine';

export interface Edge {
  index: number;
  read: string;
  write: string;
  direction: Direction;
  target: string;
}

export function graphBranches(machine: Machine, focus = '') {
  const selected = machine.states.includes(focus) ? focus : '';
  const branches = new Map(machine.states.map((state) => [state, { state, edges: [] as Edge[] }]));
  machine.rules.forEach(([source, read, write, direction, target], index) => {
    if (!selected || source === selected || target === selected) {
      branches.get(source)?.edges.push({ index, read, write, direction, target });
    }
  });
  return [...branches.values()].filter((b) => !selected || b.state === selected || b.edges.length > 0);
}

export interface DiagramPart {
  text: string;
  state?: string;
  edge?: number;
}

const ascii = (value: string) => value.replace(/[^\x21-\x7e]/gu, (ch) =>
  '\\u{' + ch.codePointAt(0)!.toString(16) + '}');
const label = (edge: Edge) =>
  '[' + ascii(edge.read) + '/' + ascii(edge.write) + ',' + edge.direction + ']';

class Diagram {
  private rows: Array<Array<DiagramPart & { column: number }>> = [];

  put(row: number, column: number, text: string, mark: Omit<DiagramPart, 'text'> = {}) {
    (this.rows[row] ??= []).push({ column, text, ...mark });
  }

  lines(): DiagramPart[][] {
    return Array.from(this.rows, (row) => {
      let column = 0;
      const parts: DiagramPart[] = [];
      for (const { column: at, ...part } of (row ?? []).sort((a, b) => a.column - b.column)) {
        if (at > column) parts.push({ text: ' '.repeat(at - column) });
        parts.push(part);
        column = at + part.text.length;
      }
      return parts;
    });
  }
}

function node(machine: Machine, state: string) {
  const name = ascii(state);
  return machine.finals.includes(state) ? '((' + name + '))' : '(' + name + ')';
}

function line(width: number, caption: string) {
  const left = Math.floor((width - caption.length) / 2);
  return '-'.repeat(left) + caption + '-'.repeat(width - left - caption.length);
}

type Branch = ReturnType<typeof graphBranches>[number];

// Prefer the lecture's layout when the transitions form the same motif.
// Recognition uses connectivity, not the state names or input symbols.
function triangle(machine: Machine, branches: Branch[]) {
  if (branches.length !== 4 || branches.some(({ state, edges }) =>
    node(machine, state).length > 8 || edges.some((e) => label(e).length > 13))) return null;

  const start = branches.find(({ state }) => state === machine.start);
  if (!start || start.edges.length !== 2) return null;
  const a = start.state;
  const byState = new Map(branches.map((b) => [b.state, b.edges]));
  for (const ab of start.edges) {
    const b = ab.target;
    const ac = start.edges.find((e) => e !== ab);
    if (!ac || b === a || ac.target === a || ac.target === b) continue;
    const c = ac.target;
    const cb = byState.get(c)?.find((e) => e.target === b);
    const cz = byState.get(c)?.find((e) => e.target !== a && e.target !== b && e.target !== c);
    const ba = byState.get(b)?.find((e) => e.target === a);
    const bb = byState.get(b)?.find((e) => e.target === b);
    if (!cb || !cz || !ba || !bb || byState.get(b)?.length !== 2 ||
      byState.get(c)?.length !== 2 || byState.get(cz.target)?.length !== 0) continue;

    const graph = new Diagram();
    const [ax, bx, cx, zx] = [11, 45, 28, 62];
    const placeNode = (row: number, x: number, state: string) => {
      const text = node(machine, state);
      graph.put(row, x - Math.floor(text.length / 2), text, { state });
    };
    const edge = (row: number, x: number, text: string, e: Edge) =>
      graph.put(row, x, text, { edge: e.index });
    const labelOn = (row: number, x: number, e: Edge) => edge(row, x, label(e), e);

    edge(0, ax + 1, '.' + line(bx - ax - 2, label(ba)) + '.', ba);
    edge(1, ax, 'v', ba);
    edge(1, bx, '|', ba);
    graph.put(2, 0, '-'.repeat(ax - Math.floor(node(machine, a).length / 2) - 1) + '>');
    placeNode(2, ax, a);
    placeNode(2, bx, b);
    const loopStart = bx + Math.ceil(node(machine, b).length / 2);
    edge(1, loopStart + 2, '.' + line(17, label(bb)) + '.', bb);
    edge(2, loopStart, '--+', bb);
    edge(2, loopStart + 20, '|', bb);
    edge(3, loopStart, '<' + '-'.repeat(19) + "'", bb);

    edge(3, ax + 3, '\\' + line(bx - ax - 7, label(ab)) + '>/', ab);
    edge(4, ax + 2, '\\', ac);
    edge(4, bx - 2, '^', cb);
    edge(5, ax + 5, '\\', ac);
    edge(5, bx - 5, '/', cb);
    edge(6, ax + 8, '\\', ac);
    labelOn(6, ax + 7 - label(ac).length, ac);
    edge(6, bx - 8, '/', cb);
    labelOn(6, bx - 6, cb);
    edge(7, ax + 11, '\\', ac);
    edge(7, bx - 11, '/', cb);
    edge(8, ax + 14, 'v', ac);
    edge(8, bx - 14, '/', cb);
    placeNode(9, cx, c);
    placeNode(9, zx, cz.target);
    const left = cx + Math.ceil(node(machine, c).length / 2);
    const right = zx - Math.floor(node(machine, cz.target).length / 2);
    edge(9, left, line(right - left - 1, label(cz)) + '>', cz);
    return graph.lines();
  }
  return null;
}

// Route other small graphs in separate lanes. Vertical guides are alignment
// aids, not junctions; only a marked endpoint connects to a state.
export function graphDiagram(machine: Machine, branches: Branch[], focused: boolean) {
  const transitions = branches.flatMap(({ state, edges }) => edges.map((e) => ({ state, e })));
  const visible = new Set([...branches.map((b) => b.state), ...transitions.map(({ e }) => e.target)]);
  const states = [machine.start, ...machine.states.filter((q) => q !== machine.start)].filter((q) => visible.has(q));
  if (states.length > 8 || transitions.length > 24) return null;
  const similar = focused ? null : triangle(machine, branches);
  if (similar) return similar;
  const graph = new Diagram();
  const slot = Math.max(14, ...states.map((q) => node(machine, q).length + 4),
    ...transitions.map(({ e }) => label(e).length + 5));
  const columns = new Map(states.map((q, i) => [q, 6 + Math.floor(slot / 2) + slot * i]));
  if (visible.has(machine.start)) graph.put(0, 0, '-->');
  for (const [q, x] of columns) {
    const text = node(machine, q);
    graph.put(0, x - Math.floor(text.length / 2), text, { state: q });
  }
  let row = 1;
  for (const { state, e } of transitions) {
    const from = columns.get(state)!;
    const to = columns.get(e.target)!;
    const left = Math.min(from, to), right = Math.max(from, to);
    for (const x of columns.values()) {
      if (x < left || x > right) graph.put(row, x, ':');
    }
    const caption = label(e);
    if (from === to) {
      graph.put(row++, from, '+' + caption + '-.', { edge: e.index });
      for (const x of columns.values()) {
        if (x !== from) graph.put(row, x, ':');
      }
      graph.put(row++, from, '^' + '-'.repeat(caption.length + 1) + '\'', { edge: e.index });
    } else {
      const connection = (from < to ? 'o' : '<') +
        line(right - left - 1, caption) + (from < to ? '>' : 'o');
      graph.put(row++, left, connection, { edge: e.index });
    }
  }
  return graph.lines();
}
