import { useMemo } from 'react';
import { graphBranches } from './graph';
import type { Configuration, Machine } from './machine';

export function StateGraph({ machine, current, focus, onFocusChange }: {
  machine: Machine;
  current: Configuration;
  focus: string;
  onFocusChange: (focus: string) => void;
}) {
  const filter = focus === '@current'
    ? current.q
    : focus.startsWith('state:') ? focus.slice(6) : '';
  const branches = useMemo(() => graphBranches(machine, filter), [machine, filter]);

  return <section className="pane" aria-labelledby="graphtitle">
    <div className="sectionbar">
      <h2 id="graphtitle"><span className="prefix" aria-hidden="true">[-&gt;]</span> Graf stanów</h2>
      <label className="graph-filter"><span className="sr">Filtr stanów</span>
        <select value={focus} onChange={(event) => onFocusChange(event.currentTarget.value)}>
          <option value="">Wszystkie stany</option><option value="@current">Bieżący stan</option>
          {machine.states.map((q) => <option key={q} value={'state:' + q}>{q}</option>)}
        </select>
      </label>
    </div>
    <div className="scroll graphpane" tabIndex={0} role="region" aria-label="Tekstowy graf przejść">
      {branches.map(({ state, edges }) => <ul className="branch" key={state}>
        <li className={'graph-node' + (state === current.q ? ' on-state' : '')} aria-current={state === current.q || undefined}>
          <span className="flags">{state === current.q ? '*' : ' '}{state === machine.start ? '>' : ' '}{machine.finals.includes(state) ? '!' : ' '}</span>[{state}]
        </li>
        {edges.length ? edges.map((edge, i) => <li key={edge.index}
          className={edge.index === current.used ? 'on-edge' : undefined} aria-current={edge.index === current.used ? 'step' : undefined}>
          {`${i === edges.length - 1 ? '\\--' : '|--'} ${edge.read}/${edge.write},${edge.direction} --> [${edge.target}]`}
        </li>) : <li className="none">{'\\-- brak przejść'}</li>}
      </ul>)}
    </div>
    <p className="hint graph-hint"><code>*</code> aktualny · <code>&gt;</code> start · <code>!</code> koniec. Etykieta: odczyt/zapis,ruch.</p>
  </section>;
}
