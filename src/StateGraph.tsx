import { Fragment, useMemo } from 'react';
import { translate } from './localization';
import type { Language } from './localization';
import { graphBranches, graphDiagram } from './graph';
import type { Configuration, Machine } from './machine';

export function StateGraph({ language, machine, current, focus, onFocusChange }: {
  language: Language;
  machine: Machine;
  current: Configuration;
  focus: string;
  onFocusChange: (focus: string) => void;
}) {
  const t = translate(language);
  const filter = focus === '@current'
    ? current.q
    : focus.startsWith('state:') ? focus.slice(6) : '';
  const branches = useMemo(() => graphBranches(machine, filter), [machine, filter]);
  const diagram = useMemo(() => graphDiagram(machine, branches, Boolean(filter)), [machine, branches, filter]);

  const transitions = <div className={'scroll ' + (diagram ? 'graph-transitions' : 'graphpane')} tabIndex={0}
    role="region" aria-label={t("Lista przejść", "Transition list")}>
    {branches.map(({ state, edges }) => <ul className="branch" key={state}>
      <li className={'graph-node' + (state === current.q ? ' on-state' : '')} aria-current={state === current.q || undefined}>
        <span className="flags">{state === current.q ? '*' : ' '}{state === machine.start ? '>' : ' '}{machine.finals.includes(state) ? '!' : ' '}</span>[{state}]
      </li>
      {edges.length ? edges.map((edge, i) => <li key={edge.index}
        className={edge.index === current.used ? 'on-edge' : undefined} aria-current={edge.index === current.used ? 'step' : undefined}>
        {`${i === edges.length - 1 ? '\\--' : '|--'} ${edge.read}/${edge.write},${edge.direction} --> [${edge.target}]`}
      </li>) : <li className="none">{'\\-- ' + t('brak przejść', 'no transitions')}</li>}
    </ul>)}
  </div>;

  return <section className="pane" aria-labelledby="graphtitle">
    <div className="sectionbar">
      <h2 id="graphtitle"><span className="prefix" aria-hidden="true">[-&gt;]</span> {t("Graf stanów", "State graph")}</h2>
      <label className="graph-filter"><span className="sr">{t("Filtr stanów", "Filter states")}</span>
        <select value={focus} onChange={(event) => onFocusChange(event.currentTarget.value)}>
          <option value="">{t("Wszystkie stany", "All states")}</option><option value="@current">{t("Bieżący stan", "Current state")}</option>
          {machine.states.map((q) => <option key={q} value={'state:' + q}>{q}</option>)}
        </select>
      </label>
    </div>
    {diagram ? <>
      <div className="scroll graphpane" tabIndex={0} role="region" aria-label={t("Diagram stanów ASCII", "ASCII state diagram")}>
        <pre className="ascii-diagram" aria-hidden="true">
          {diagram.map((row, i) => <Fragment key={i}>
            {i > 0 ? '\n' : null}
            {row.map((part, j) => part.state !== undefined || part.edge !== undefined
              ? <span key={j} className={part.state === current.q ? 'on-state' : part.edge === current.used ? 'on-edge' : undefined}
                data-state={part.state} data-edge={part.edge}>{part.text}</span>
              : <Fragment key={j}>{part.text}</Fragment>)}
          </Fragment>)}
        </pre>
      </div>
      <p className="hint graph-hint"><code>--&gt;</code> {t('start', 'start')} · <code>(( ))</code> {t('koniec', 'final state')} · {t(
          'zielony: bieżący stan lub użyta reguła. Etykieta: odczyt/zapis,ruch.',
          'green: current state or rule used. Label: read/write,move.',
        )}</p>
      <details className="graph-index"><summary>{t("Lista przejść", "Transition list")}</summary>{transitions}</details>
    </> : <>
      <p className="hint graph-hint">{t("Duży graf. Użyj filtra, aby wyświetlić fragment diagramu.", "Large graph. Use the filter to view a smaller part of the diagram.")}</p>
      {transitions}
      <p className="hint graph-hint"><code>*</code> {t('aktualny', 'current')} · <code>&gt;</code> {t('start', 'start')} · <code>!</code> {t('koniec. Etykieta: odczyt/zapis,ruch.', 'final state. Label: read/write,move.')}</p>
    </>}
  </section>;
}
