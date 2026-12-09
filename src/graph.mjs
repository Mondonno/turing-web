/** Stable adjacency projection: no geometry, no dropped states or edges. */
export function graphBranches(machine, focus = "") {
  const selected = machine.states.includes(focus) ? focus : "";
  const branches = new Map(
    machine.states.map((state) => [state, { state, edges: [] }]),
  );
  machine.rules.forEach(([source, read, write, direction, target], index) => {
    if (!selected || source === selected || target === selected) {
      branches.get(source).edges.push({
        index,
        read,
        write,
        direction,
        target,
      });
    }
  });
  return [...branches.values()].filter((b) =>
    !selected || b.state === selected || b.edges.length > 0
  );
}
