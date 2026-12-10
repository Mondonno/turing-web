import { describe, expect, it } from 'vitest';
import { graphBranches, graphDiagram } from './graph';
import { defaultMachine, normalize } from './machine';

const triangle = normalize({
  ...defaultMachine,
  states: ['H', 'B', 'C', 'A'],
  finals: ['H'],
  start: 'A',
  rules: [
    ['A', '1', '1', 'L', 'C'],
    ['A', '0', '1', 'R', 'B'],
    ['B', '1', '1', 'R', 'B'],
    ['B', '0', '1', 'L', 'A'],
    ['C', '0', '1', 'L', 'B'],
    ['C', '1', '1', 'R', 'H'],
  ],
});

describe('ASCII state diagram', () => {
  it('places the lecture topology by connectivity, not state names or input order', () => {
    const diagram = graphDiagram(triangle, graphBranches(triangle), false)!;
    const rows = diagram.map((row) => row.map(({ text }) => text).join(''));
    expect(rows[2]).toMatch(/^--+>\(A\) +\(B\)/u);
    expect(rows[9]).toMatch(/\(C\)-+\[1\/1,R\]-+>\(\(H\)\)/u);
    expect(diagram[0].some((part) => part.edge === 3 && part.text.includes('[0/1,L]'))).toBe(true);
    expect(diagram[3].some((part) => part.edge === 1 && part.text.includes('[0/1,R]'))).toBe(true);
    expect(diagram[1].some((part) => part.edge === 2 && part.text.includes('[1/1,R]'))).toBe(true);
    expect([...new Set(diagram.flatMap((row) => row.flatMap((part) => part.edge ?? [])))].sort())
      .toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('keeps focus and both directions, including terminal destinations with no rules', () => {
    const focused = graphDiagram(triangle, graphBranches(triangle, 'B'), true)!;
    const parts = focused.flat();
    expect(parts.filter(({ state }) => state).map(({ state }) => state)).toEqual(['A', 'B', 'C']);
    expect(parts.some(({ edge, text }) => edge === 3 && text.startsWith('<'))).toBe(true);
    expect(parts.some(({ edge, text }) => edge === 1 && text.endsWith('>'))).toBe(true);
    expect(parts.some(({ edge, text }) => edge === 2 && text.startsWith('^'))).toBe(true);
    expect(graphDiagram(triangle, graphBranches(triangle, 'H'), true)!.flat())
      .toContainEqual({ state: 'H', text: '((H))' });
  });

  it('escapes wide characters and falls back to the list for very wide graphs', () => {
    const unicode = normalize({ ...defaultMachine, states: ['Ż', '終'], start: 'Ż', finals: ['終'],
      alphabet: '#☆', rules: [['Ż', '#', '☆', 'S', '終']] });
    const text = graphDiagram(unicode, graphBranches(unicode), false)!.flat().map((p) => p.text).join('');
    expect(text).toContain('\\u{17b}');
    expect(text).toContain('[#/\\u{2606},S]');
    expect(text).toMatch(/^[ -~]*$/u);
    const large = normalize({ ...defaultMachine, states: Array.from({ length: 10 }, (_, i) => String(i)) });
    expect(graphDiagram(large, graphBranches(large), false)).toBeNull();
    expect(graphDiagram(large, graphBranches(large, '0'), true)).not.toBeNull();
  });
});
