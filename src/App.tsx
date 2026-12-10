import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ChangeEvent, KeyboardEvent } from 'react';
import { Help } from './Help';
import { AnalyticsControls } from './AnalyticsControls';
import { loadLanguage, LocalizedError, message, saveLanguage, translate } from './localization';
import type { Language, Message } from './localization';
import { StateGraph } from './StateGraph';
import { HistoryRow, Tape } from './Tape';
import { chars, defaultMachine, exportMt, key, legacyDirections, makeRun, normalize, parseFile, serialize } from './machine';
import type { Configuration, Direction, MachineInput, Rule, Run } from './machine';

const storage = 'turing-machine';
const pageSize = 64;
const tokens = (s: string) => s.trim().split(/[\s,]+/u).filter(Boolean);
const messageOf = (e: unknown) => e instanceof LocalizedError
  ? e.translation
  : message('Wystąpił nieoczekiwany błąd.', 'An unexpected error occurred.');
const tabs = ['simulator', 'help'] as const;
type Tab = typeof tabs[number];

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
      if (pieces.length !== 3) throw new LocalizedError(message(
        `Reguła ${q} / ${s}: wpisz nowy stan, zapisywany znak i ruch.`,
        `Rule ${q} / ${s}: enter the next state, symbol to write and move.`,
      ));
      const [dest, write, raw] = pieces;
      const dir = Object.hasOwn(legacyDirections, raw)
        ? legacyDirections[raw as keyof typeof legacyDirections]
        : raw.toUpperCase();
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
    if (raw) return { run: makeRun(parseFile(raw, 'maszyna.json')), notice: message('Przywrócono ostatnią konfigurację.', 'Restored the last configuration.') };
  } catch {
    // Invalid saved config / storage blocked: a blank machine still works.
  }
  return { run: makeRun(defaultMachine), notice: null };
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

function validGrid(draft: Draft) {
  const states = tokens(draft.states);
  const alphabet = chars(draft.alphabet);
  return states.length > 0 && states.length <= 100 && states.every((s) => [...s].length <= 14) &&
    new Set(states).size === states.length && alphabet.length > 0 && alphabet.length <= 64 &&
    new Set(alphabet).size === alphabet.length ? { states, alphabet } : null;
}

export function App() {
  const [language, setLanguage] = useState<Language>(loadLanguage);
  const t = translate(language);
  const [tab, setTab] = useState<Tab>('simulator');
  const helpButton = useRef<HTMLButtonElement>(null);
  const simulatorButton = useRef<HTMLButtonElement>(null);

  function switchTab(event: KeyboardEvent<HTMLButtonElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 'simulator' : event.key === 'End' ? 'help'
      : tab === 'simulator' ? 'help' : 'simulator';
    setTab(next);
    (next === 'help' ? helpButton : simulatorButton).current?.focus();
  }

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = t('Symulator maszyny Turinga', 'Turing machine simulator');
    document.querySelector('meta[name="description"]')?.setAttribute('content', t(
      'Edytowalna maszyna Turinga: taśma, tablica sterująca i graf przejść ASCII.',
      'An editable Turing machine with a tape, transition table and ASCII state graph.',
    ));
    saveLanguage(language);
  }, [language]);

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
  const [error, setError] = useState<Message | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const tapePane = useRef<HTMLDivElement>(null);
  const trace = useRef<HTMLDivElement>(null);
  const { machine } = sim.run;
  const c = sim.history.at(-1)!;
  const rule = machine.rules[c.used];
  const activeCell = rule ? key(rule[0], rule[1]) : '';
  const grid = validGrid(draft) ?? { states: machine.states, alphabet: [...machine.alphabet] };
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
  }, [c.head, c.step, machine, tab]);

  useLayoutEffect(() => {
    if (trace.current) trace.current.scrollTop = sim.olderEnd === null ? trace.current.scrollHeight : 0;
  }, [c.step, sim.olderEnd, tab]);

  function markDirty() {
    setDirty(true);
    setSim((prev) => prev.running ? { ...prev, running: false } : prev);
    setError(null);
    setNotice(null);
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

  function apply(next: MachineInput, note: Message) {
    const run = makeRun(next);
    setSim({ run, history: [run.initial], running: false, olderEnd: null });
    setDraft(asDraft(run.machine));
    setCells(asCells(run.machine));
    setFocus('');
    setDirty(false);
    setError(null);
    setNotice(note);
    try { localStorage.setItem(storage, serialize(run.machine)); } catch { /* Optional. */ }
  }

  async function loadFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    try {
      if (file.size > 1_000_000) {
        throw new LocalizedError(message('Plik ma ponad 1 MB.', 'The file is larger than 1 MB.'));
      }
      const content = await file.text();
      apply(parseFile(content, file.name), message(`Wczytano ${file.name}.`, `Loaded ${file.name}.`));
    } catch (e) {
      setNotice(null);
      const issue = messageOf(e);
      setError(message('Nie wczytano pliku: ' + issue.pl, 'Could not load the file: ' + issue.en));
    }
  }

  function save() {
    try {
      const content = exportMt(dirty ? readDraft(draft, cells) : machine);
      const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = t('maszyna-turinga.mt', 'turing-machine.mt');
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setError(null);
      setNotice(message('Pobrano tablicę .mt.', 'Downloaded the .mt table.'));
    } catch (e) {
      setNotice(null);
      setError(messageOf(e));
    }
  }

  return <main className="terminal">
    <header className="titlebar">
      <h1><span className="prompt" aria-hidden="true">$</span> turing-machine</h1>
      <span className="subtitle">{t('Symulator maszyny Turinga', 'Turing machine simulator')}</span>
      <span className={'badge' + (dirty ? ' dirty' : '')} aria-hidden="true">
        {dirty ? t('[ edycja ]', '[ editing ]') : sim.running ? t('[ wykonuje ]', '[ running ]') : c.done ? '[ stop ]' : t('[ gotowa ]', '[ ready ]')}
      </span>
    </header>
    <div className="toolbar">
      <div className="view-tabs" role="tablist" aria-label={t('Widok', 'View')}>
        {tabs.map((view) => <button key={view} type="button" role="tab" id={view + '-tab'}
          ref={view === 'help' ? helpButton : simulatorButton}
          aria-controls={view + '-panel'} aria-selected={tab === view} tabIndex={tab === view ? 0 : -1}
          onClick={() => setTab(view)} onKeyDown={switchTab}>
          {view === 'help' ? t('Pomoc', 'Help') : t('Symulator', 'Simulator')}
        </button>)}
      </div>
      <div className="language-switch" role="group" aria-label={t('Język', 'Language')}>
        <button type="button" lang="pl" aria-label="Polski" title="Polski" aria-pressed={language === 'pl'}
          onClick={() => setLanguage('pl')}>🇵🇱</button>
        <button type="button" lang="en" aria-label="English" title="English" aria-pressed={language === 'en'}
          onClick={() => setLanguage('en')}>🇬🇧</button>
      </div>
    </div>
    <section id="simulator-panel" role="tabpanel" aria-labelledby="simulator-tab" hidden={tab !== 'simulator'}>
      <nav className="files" aria-label={t("Pliki", "Files")}>
        <button type="button" onClick={() => fileInput.current?.click()}>{t("Wczytaj plik", "Load file")}</button>
        <input ref={fileInput} aria-label={t("Plik maszyny", "Machine file")} type="file" accept=".mt,.json,text/plain,application/json" hidden onChange={loadFile} />
        <button type="button" onClick={save}>{t("Zapisz .mt", "Save .mt")}</button>
      </nav>
      <section className="trunk" aria-labelledby="tape-heading">
        <h2 id="tape-heading"><span className="prefix" aria-hidden="true">[=]</span> {t("Taśma", "Tape")}</h2>
        <div className="scroll currenttape" ref={tapePane} tabIndex={0} aria-label={t("Aktualna taśma", "Current tape")}>
          <Tape language={language} c={c} m={machine} lo={machine.min} hi={machine.max} marker />
        </div>
        <div className="status" role="status">
          {dirty ? t('Najpierw zastosuj zmiany. Ostatnia symulacja: ', 'Apply changes first. Last run: ') : ''}
          {t(`Krok ${c.step} · stan ${c.q} · głowica ${c.head}`, `Step ${c.step} · state ${c.q} · head ${c.head}`)}
          {rule && t(` · ${rule[0]} czyta ${rule[1]}, zapisuje ${rule[2]}, ruch ${rule[3]}`, ` · ${rule[0]} reads ${rule[1]}, writes ${rule[2]}, move ${rule[3]}`)}
          {c.done && (machine.rules.length ? ' · Stop: ' + c.done[language] : t(' · Wczytaj własny plik lub wpisz reguły.', ' · Load your own file or enter rules.'))}
        </div>
      </section>
      <div className="workbench">
        <section className="settings" aria-labelledby="configtitle">
          <h2 id="configtitle"><span className="prefix" aria-hidden="true">[~]</span> {t("Ustawienia", "Settings")}</h2>
          <label>{t("Tekst na taśmie", "Tape input")}<input {...field('input')} spellCheck={false} maxLength={1000} placeholder={t("pusta taśma", "empty tape")} /></label>
          <div className="pair">
            <label>{t("Długość", "Length")}<input {...field('length')} type="number" min="1" max="250" step="1" /></label>
            <label>{t("Głowica", "Head")}<input {...field('head')} type="number" step="1" /></label>
          </div>
          <label>{t("Stany", "States")}<input {...field('states')} spellCheck={false} placeholder="0 1 2 8" /></label>
          <div className="pair">
            <label>{t("Początkowy", "Start state")}<input {...field('start')} spellCheck={false} placeholder="0" /></label>
            <label>{t("Końcowe", "Final states")}<input {...field('finals')} spellCheck={false} placeholder={t("opcjonalnie", "optional")} /></label>
          </div>
          <div className="pair alphabet">
            <label>{t("Alfabet", "Alphabet")}<input {...field('alphabet')} spellCheck={false} placeholder="# , 0 1 2" /></label>
            <label>{t("Puste", "Blank symbol")}<input {...field('blank')} spellCheck={false} placeholder="#" /></label>
          </div>
          <button type="button" className="primary" onClick={() => {
            try { apply(readDraft(draft, cells), message('Konfiguracja zastosowana.', 'Configuration applied.')); }
            catch (e) { setError(messageOf(e)); }
          }}>{t("Zastosuj konfigurację", "Apply configuration")}</button>
          {dirty && <span className="warning">{t("Niezastosowane zmiany", "Unapplied changes")}</span>}
          {error && <p className="error" role="alert">{error[language]}</p>}
          {notice && <p className="hint" role="status">{notice[language]}</p>}
        </section>
        <section className="machine" aria-labelledby="ruletitle">
          <div className="sectionbar"><h2 id="ruletitle"><span className="prefix" aria-hidden="true">[#]</span> {t("Tablica sterująca", "Transition table")}</h2><span className="hint">{t("stan × znak", "state × symbol")}</span></div>
          <div className="scroll matrix">
            <table aria-label={t("Edytowalna tablica reguł", "Editable transition table")}>
              <thead><tr><th scope="col">{t("Stan / znak", "State / symbol")}</th>{grid.alphabet.map((s) => <th key={s} scope="col">{s}</th>)}</tr></thead>
              <tbody>{grid.states.map((q) => <tr key={q}><th scope="row">{q}</th>
                {grid.alphabet.map((s) => {
                  const k = key(q, s);
                  return <td key={k} className={activeCell === k ? 'active' : undefined}>
                    <input aria-label={t(`Reguła ${q} / ${s}`, `Rule ${q} / ${s}`)} aria-current={activeCell === k || undefined}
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
          <div className="controls">
            <div className="actions">
              <button type="button" className="primary" disabled={dirty || !!c.done || sim.running} onClick={() => setSim(advance)}>{t("Krok", "Step")}</button>
              <button type="button" disabled={dirty || !!c.done} onClick={() => setSim((prev) => prev.running
                ? { ...prev, running: false } : advance({ ...prev, running: true }))}>{sim.running ? t('Pauza', 'Pause') : t('Uruchom', 'Run')}</button>
              <button type="button" disabled={dirty || sim.history.length < 2}
                onClick={() => setSim((prev) => ({ ...prev, history: prev.history.slice(0, -1), running: false, olderEnd: null }))}>{t("Cofnij", "Undo")}</button>
              <button type="button" disabled={dirty}
                onClick={() => setSim((prev) => ({ ...prev, history: [prev.run.initial], running: false, olderEnd: null }))}>Reset</button>
            </div>
            <label className="speed">{t("Odstęp", "Delay")} <input id="speed" type="range" min="100" max="1500" step="50"
              value={speed} onChange={(event) => setSpeed(event.currentTarget.valueAsNumber)} /><output htmlFor="speed">{speed}</output> ms</label>
          </div>
          <div className="outputs">
            <StateGraph language={language} machine={machine} current={c} focus={focus} onFocusChange={setFocus} />
            <section className="pane" aria-labelledby="historytitle">
              <div className="sectionbar"><h2 id="historytitle"><span className="prefix" aria-hidden="true">[...]</span> {t("Przebieg obliczeń", "Computation history")}</h2></div>
              <div className="scroll trace" tabIndex={0} ref={trace}>
                <table aria-label={t("Historia konfiguracji", "Configuration history")}>
                  <thead><tr><th>{t("Krok", "Step")}</th><th>{t("Stan", "State")}</th><th>{t("Głowica", "Head")}</th><th>{t("Taśma", "Tape")}</th></tr></thead>
                  <tbody>{rows.map((h) => <HistoryRow language={language} key={h.step} c={h} m={machine} lo={lo} hi={hi} active={h === c} />)}</tbody>
                </table>
              </div>
              <p className="hint" id="windowhint">{t(
                `Pełna taśma: ${machine.min}…${machine.max}. Historia: kroki ${begin}–${end - 1} z ${sim.history.length - 1}, pola ${lo}…${hi}.`,
                `Full tape: ${machine.min}…${machine.max}. History: steps ${begin}–${end - 1} of ${sim.history.length - 1}, cells ${lo}…${hi}.`,
              )}</p>
              <div className="actions history-actions">
                <button type="button" disabled={begin === 0}
                  onClick={() => setSim((prev) => ({ ...prev, olderEnd: Math.max(1, (prev.olderEnd ?? prev.history.length) - pageSize) }))}>{t("Wcześniejsze", "Earlier")}</button>
                <button type="button" disabled={end === sim.history.length}
                  onClick={() => setSim((prev) => ({ ...prev, olderEnd: null }))}>{t("Najnowsze", "Latest")}</button>
              </div>
            </section>
          </div>
        </section>
      </div>
    </section>
    <section id="help-panel" role="tabpanel" aria-labelledby="help-tab" tabIndex={0} hidden={tab !== 'help'}>
      <Help language={language} />
    </section>
    <AnalyticsControls language={language} />
  </main>;
}
