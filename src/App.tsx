import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { graphBranches } from './graph';
import { chars, defaultMachine, exportMt, key, legacyDirections, makeRun, normalize, parseFile, serialize } from './machine';
import type { Configuration, Direction, Machine, MachineInput, Rule, Run } from './machine';

const storage = 'turing-machine';
const pageSize = 64;
const tokens = (s: string) => s.trim().split(/[\s,]+/u).filter(Boolean);
const messageOf = (e: unknown) => e instanceof Error ? e.message : String(e);

function asDraft(machine: MachineInput) {
  return {
    states: machine.states.join(' '),
    alphabet: [...machine.alphabet].join(' '),
    blank: machine.blank,
    start: machine.start,
    finals: machine.finals.join(' '),
    length: String(machine.length),
    head: String(machine.head),
    input: machine.input,
  };
}
type Draft = ReturnType<typeof asDraft>;
type Cells = Record<string, string>;
const asCells = (machine: MachineInput): Cells => Object.fromEntries(
  machine.rules.map(([q, read, write, dir, dest]) => [key(q, read), [dest, write, dir].join(' ')]),
);
const numberField = (s: string) => s.trim() === '' ? NaN : Number(s);

function readDraft(draft: Draft, cells: Cells) {
  const states = tokens(draft.states);
  const rules: Rule[] = [];
  for (const q of states) {
    for (const s of chars(draft.alphabet)) {
      const value = cells[key(q, s)]?.trim();
      if (!value) continue;
      const pieces = value.split(/\s+/u);
      if (pieces.length !== 3) throw new Error('Reguła ' + q + ' / ' + s + ': wpisz nowy stan, zapisywany znak i ruch.');
      const [dest, write, raw] = pieces;
      const dir = legacyDirections[raw as keyof typeof legacyDirections] ?? raw.toUpperCase();
      rules.push([q, s, write, dir as Direction, dest]);
    }
  }
  return normalize({
    ...draft, states, rules, start: draft.start.trim(), finals: tokens(draft.finals),
    blank: draft.blank.trim(), length: numberField(draft.length), head: numberField(draft.head),
  });
}

function startMachine() {
  try {
    const raw = localStorage.getItem(storage);
    if (raw) return { run: makeRun(parseFile(raw, 'maszyna.json')), notice: 'Przywrócono ostatnią konfigurację.' };
  } catch {
    // Invalid saved config / storage blocked: a blank machine still works.
  }
  return { run: makeRun(defaultMachine), notice: '' };
}

interface Simulation {
  run: Run;
  history: Configuration[];
  running: boolean;
  olderEnd: number | null;
}

function advance(prev: Simulation): Simulation {
  const next = prev.run.next(prev.history.at(-1)!);
  return next
    ? { ...prev, history: [...prev.history, next], olderEnd: null, running: prev.running && !next.done }
    : { ...prev, running: false };
}

const Tape = memo(function Tape({ c, m, lo, hi, marker = false }: {
  c: Configuration; m: Machine; lo: number; hi: number; marker?: boolean;
}) {
  return <span className="tape">{Array.from({ length: hi - lo + 1 }, (_, index) => {
    const position = lo + index;
    const head = position === c.head;
    const ch = c.tape.get(position) ?? m.blank;
    return <span key={position}>
      <span className={'cell' + (head ? ' head' : ch === m.blank ? ' empty' : '')}
        title={`${head ? 'Głowica, ' : ''}pozycja ${position}`}>
        {head && <span className="sr">Głowica: </span>}{ch}
      </span>
      {marker && <span className="caret" aria-hidden="true">{head ? '^' : '\u00a0'}</span>}
    </span>;
  })}</span>;
});

const HistoryRow = memo(function HistoryRow({ c, m, active, lo, hi }: {
  c: Configuration; m: Machine; active: boolean; lo: number; hi: number;
}) {
  return <tr className={active ? 'active' : undefined}>
    <td>{c.step}</td><td>{c.q}</td><td>{c.head}</td><td><Tape c={c} m={m} lo={lo} hi={hi} /></td>
  </tr>;
});

function validGrid(draft: Draft) {
  const states = tokens(draft.states);
  const alphabet = chars(draft.alphabet);
  return states.length > 0 && states.length <= 100 && states.every((s) => [...s].length <= 14) &&
    new Set(states).size === states.length && alphabet.length > 0 && alphabet.length <= 64 &&
    new Set(alphabet).size === alphabet.length ? { states, alphabet } : null;
}

export function App() {
  const [bootstrap] = useState(startMachine);
  const [sim, setSim] = useState<Simulation>(() => ({
    run: bootstrap.run, history: [bootstrap.run.initial], running: false, olderEnd: null,
  }));
  const [draft, setDraft] = useState(() => asDraft(bootstrap.run.machine));
  const [cells, setCells] = useState(() => asCells(bootstrap.run.machine));
  const [dirty, setDirty] = useState(false);
  const [speed, setSpeed] = useState(450);
  const [focus, setFocus] = useState('');
  const [notice, setNotice] = useState(bootstrap.notice);
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const tapePane = useRef<HTMLDivElement>(null);
  const trace = useRef<HTMLDivElement>(null);
  const { machine } = sim.run;
  const c = sim.history.at(-1)!;
  const rule = machine.rules[c.used];
  const activeCell = rule ? key(rule[0], rule[1]) : '';
  const grid = validGrid(draft) ?? { states: machine.states, alphabet: [...machine.alphabet] };
  const filter = focus === '@current' ? c.q : focus.startsWith('state:') ? focus.slice(6) : '';
  const branches = useMemo(() => graphBranches(machine, filter), [machine, filter]);
  const end = sim.olderEnd ?? sim.history.length;
  const begin = Math.max(0, end - pageSize);
  const rows = sim.history.slice(begin, end);
  const indices = rows.flatMap((h) => [h.head, ...h.tape.keys()]);
  const lo = Math.max(machine.min, Math.min(...indices) - 1);
  const hi = Math.min(machine.max, Math.max(...indices) + 1);

  useEffect(() => {
    if (!sim.running) return;
    const timer = window.setInterval(() => setSim((prev) => prev.running ? advance(prev) : prev), speed);
    return () => window.clearInterval(timer);
  }, [sim.running, speed]);

  useLayoutEffect(() => {
    const pane = tapePane.current;
    const head = pane?.querySelector('.head');
    if (!pane || !head) return;
    const a = head.getBoundingClientRect();
    const b = pane.getBoundingClientRect();
    if (c.step === 0 || a.left < b.left || a.right > b.right) {
      pane.scrollLeft += a.left - b.left - pane.clientWidth / 2 + a.width / 2;
    }
  }, [c.head, c.step, machine]);

  useLayoutEffect(() => {
    if (trace.current) trace.current.scrollTop = sim.olderEnd === null ? trace.current.scrollHeight : 0;
  }, [c.step, sim.olderEnd]);

  function markDirty() {
    setDirty(true);
    setSim((prev) => prev.running ? { ...prev, running: false } : prev);
    setError('');
    setNotice('');
  }

  function field(id: keyof Draft) {
    return {
      id, value: draft[id],
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        const value = event.currentTarget.value;
        setDraft((prev) => ({ ...prev, [id]: value }));
        markDirty();
      },
    };
  }

  function apply(next: MachineInput, note: string) {
    const run = makeRun(next);
    setSim({ run, history: [run.initial], running: false, olderEnd: null });
    setDraft(asDraft(run.machine));
    setCells(asCells(run.machine));
    setFocus('');
    setDirty(false);
    setError('');
    setNotice(note);
    try { localStorage.setItem(storage, serialize(run.machine)); } catch { /* Optional. */ }
  }

  async function loadFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    try {
      if (file.size > 1_000_000) throw new Error('Plik ma ponad 1 MB.');
      const content = await file.text();
      apply(parseFile(content, file.name), 'Wczytano ' + file.name + '.' +
        (/\.mt$/iu.test(file.name)
          ? ' Format .mt zapisuje tylko reguły. Wpisz tekst na taśmie i ustaw głowicę.' : ''));
    } catch (e) {
      setNotice('');
      setError('Nie wczytano pliku: ' + messageOf(e));
    }
  }

  function save() {
    try {
      const content = exportMt(dirty ? readDraft(draft, cells) : machine);
      const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'maszyna-turinga.mt';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setError('');
      setNotice('Pobrano tablicę .mt. Tekst taśmy i pozycja głowicy nie są zapisywane w tym formacie.');
    } catch (e) {
      setNotice('');
      setError(messageOf(e));
    }
  }

  return <main className="terminal">
    <header className="titlebar">
      <h1><span className="prompt" aria-hidden="true">$</span> turing-machine</h1>
      <span className="subtitle">Symulator maszyny Turinga</span>
      <span className={'badge' + (dirty ? ' dirty' : '')} aria-hidden="true">
        {dirty ? '[ edycja ]' : sim.running ? '[ wykonuje ]' : c.done ? '[ stop ]' : '[ gotowa ]'}
      </span>
    </header>
    <nav className="files" aria-label="Pliki">
      <button type="button" onClick={() => fileInput.current?.click()}>Wczytaj plik</button>
      <input ref={fileInput} aria-label="Plik maszyny" type="file" accept=".mt,.json,text/plain,application/json" hidden onChange={loadFile} />
      <button type="button" onClick={save}>Zapisz .mt</button>
    </nav>
    <section className="trunk" aria-labelledby="tape-heading">
      <h2 id="tape-heading"><span className="prefix" aria-hidden="true">[=]</span> Taśma</h2>
      <div className="scroll currenttape" ref={tapePane} tabIndex={0} aria-label="Aktualna taśma">
        <Tape c={c} m={machine} lo={machine.min} hi={machine.max} marker />
      </div>
      <div className="status" role="status">
        {dirty ? 'Najpierw zastosuj zmiany. Ostatnia symulacja: ' : ''}
        Krok {c.step} · stan {c.q} · głowica {c.head}
        {rule && ` · ${rule[0]} czyta ${rule[1]}, zapisuje ${rule[2]}, ruch ${rule[3]}`}
        {c.done && (machine.rules.length ? ' · Stop: ' + c.done : ' · Wczytaj własny plik lub wpisz reguły.')}
      </div>
    </section>
    <div className="workbench">
      <section className="settings" aria-labelledby="configtitle">
        <h2 id="configtitle"><span className="prefix" aria-hidden="true">[~]</span> Ustawienia</h2>
        <label>Tekst na taśmie<input {...field('input')} spellCheck={false} maxLength={1000} placeholder="pusta taśma" /></label>
        <div className="pair">
          <label>Długość<input {...field('length')} type="number" min="1" max="250" step="1" /></label>
          <label>Głowica<input {...field('head')} type="number" step="1" /></label>
        </div>
        <label>Stany<input {...field('states')} spellCheck={false} placeholder="0 1 2 8" aria-describedby="statehint" /></label>
        <div className="pair">
          <label>Początkowy<input {...field('start')} spellCheck={false} placeholder="0" /></label>
          <label>Końcowe<input {...field('finals')} spellCheck={false} placeholder="opcjonalnie" /></label>
        </div>
        <div className="pair alphabet">
          <label>Alfabet<input {...field('alphabet')} spellCheck={false} placeholder="# , 0 1 2" /></label>
          <label>Puste<input {...field('blank')} spellCheck={false} placeholder="#" /></label>
        </div>
        <p className="hint" id="statehint">Nazwy stanów oddziel spacjami. Głowica 0 = początek tekstu.</p>
        <button type="button" className="primary" onClick={() => {
          try { apply(readDraft(draft, cells), 'Konfiguracja zastosowana.'); }
          catch (e) { setError(messageOf(e)); }
        }}>Zastosuj konfigurację</button>
        {dirty && <span className="warning">Niezastosowane zmiany</span>}
        {error && <p className="error" role="alert">{error}</p>}
        {notice && <p className="hint" role="status">{notice}</p>}
      </section>
      <section className="machine" aria-labelledby="ruletitle">
        <div className="sectionbar"><h2 id="ruletitle"><span className="prefix" aria-hidden="true">[#]</span> Tablica sterująca</h2><span className="hint">stan × znak</span></div>
        <div className="scroll matrix">
          <table aria-label="Edytowalna tablica reguł">
            <thead><tr><th scope="col">Stan / znak</th>{grid.alphabet.map((s) => <th key={s} scope="col">{s}</th>)}</tr></thead>
            <tbody>{grid.states.map((q) => <tr key={q}><th scope="row">{q}</th>
              {grid.alphabet.map((s) => {
                const k = key(q, s);
                return <td key={k} className={activeCell === k ? 'active' : undefined}>
                  <input aria-label={`Reguła ${q} / ${s}`} aria-current={activeCell === k || undefined}
                    placeholder="-" autoComplete="off" spellCheck={false}
                    value={cells[k] ?? ''} onChange={(event) => {
                      const value = event.currentTarget.value;
                      setCells((prev) => ({ ...prev, [k]: value }));
                      markDirty();
                    }} />
                </td>;
              })}
            </tr>)}</tbody>
          </table>
        </div>
        <details><summary>Format reguły</summary><p>
          <code>q1 0 R</code> = nowy stan, zapisywany znak, ruch. <code>L</code> lewo, <code>R</code> prawo,
          {' '}<code>S</code> bez ruchu, <code>Z</code> zatrzymaj. W plikach <code>.mt</code> odpowiednio
          {' '}<code>-</code>, <code>+</code> i <code>0</code> dla zatrzymania. Pusta komórka = brak reguły.
        </p></details>
        <div className="controls">
          <div className="actions">
            <button type="button" className="primary" disabled={dirty || !!c.done || sim.running} onClick={() => setSim(advance)}>Krok</button>
            <button type="button" disabled={dirty || !!c.done} onClick={() => setSim((prev) => prev.running
              ? { ...prev, running: false } : advance({ ...prev, running: true }))}>{sim.running ? 'Pauza' : 'Uruchom'}</button>
            <button type="button" disabled={dirty || sim.history.length < 2}
              onClick={() => setSim((prev) => ({ ...prev, history: prev.history.slice(0, -1), running: false, olderEnd: null }))}>Cofnij</button>
            <button type="button" disabled={dirty}
              onClick={() => setSim((prev) => ({ ...prev, history: [prev.run.initial], running: false, olderEnd: null }))}>Reset</button>
          </div>
          <label className="speed">Odstęp <input id="speed" type="range" min="100" max="1500" step="50"
            value={speed} onChange={(event) => setSpeed(event.currentTarget.valueAsNumber)} /><output htmlFor="speed">{speed}</output> ms</label>
        </div>
        <div className="outputs">
          <section className="pane" aria-labelledby="graphtitle">
            <div className="sectionbar">
              <h2 id="graphtitle"><span className="prefix" aria-hidden="true">[-&gt;]</span> Graf stanów</h2>
              <label className="graph-filter"><span className="sr">Filtr stanów</span>
                <select value={focus} onChange={(event) => setFocus(event.currentTarget.value)}>
                  <option value="">Wszystkie stany</option><option value="@current">Bieżący stan</option>
                  {machine.states.map((q) => <option key={q} value={'state:' + q}>{q}</option>)}
                </select>
              </label>
            </div>
            <div className="scroll graphpane" tabIndex={0} role="region" aria-label="Tekstowy graf przejść">
              {branches.map(({ state, edges }) => <ul className="branch" key={state}>
                <li className={'graph-node' + (state === c.q ? ' on-state' : '')} aria-current={state === c.q || undefined}>
                  <span className="flags">{state === c.q ? '*' : ' '}{state === machine.start ? '>' : ' '}{machine.finals.includes(state) ? '!' : ' '}</span>[{state}]
                </li>
                {edges.length ? edges.map((edge, i) => <li key={edge.index}
                  className={edge.index === c.used ? 'on-edge' : undefined} aria-current={edge.index === c.used ? 'step' : undefined}>
                  {`${i === edges.length - 1 ? '\\--' : '|--'} ${edge.read}/${edge.write},${edge.direction} --> [${edge.target}]`}
                </li>) : <li className="none">{'\\-- brak przejść'}</li>}
              </ul>)}
            </div>
            <p className="hint graph-hint"><code>*</code> aktualny · <code>&gt;</code> start · <code>!</code> koniec. Etykieta: odczyt/zapis,ruch.</p>
          </section>
          <section className="pane" aria-labelledby="historytitle">
            <div className="sectionbar"><h2 id="historytitle"><span className="prefix" aria-hidden="true">[...]</span> Przebieg obliczeń</h2></div>
            <div className="scroll trace" tabIndex={0} ref={trace}>
              <table aria-label="Historia konfiguracji">
                <thead><tr><th>Krok</th><th>Stan</th><th>Głowica</th><th>Taśma</th></tr></thead>
                <tbody>{rows.map((h) => <HistoryRow key={h.step} c={h} m={machine} lo={lo} hi={hi} active={h === c} />)}</tbody>
              </table>
            </div>
            <p className="hint" id="windowhint">Pełna taśma: {machine.min}…{machine.max}. Historia: kroki {begin}–{end - 1} z {sim.history.length - 1}, pola {lo}…{hi}.</p>
            <div className="actions history-actions">
              <button type="button" disabled={begin === 0}
                onClick={() => setSim((prev) => ({ ...prev, olderEnd: Math.max(1, (prev.olderEnd ?? prev.history.length) - pageSize) }))}>Wcześniejsze</button>
              <button type="button" disabled={end === sim.history.length}
                onClick={() => setSim((prev) => ({ ...prev, olderEnd: null }))}>Najnowsze</button>
            </div>
          </section>
        </div>
      </section>
    </div>
  </main>;
}
