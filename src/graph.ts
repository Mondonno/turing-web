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
