export type Direction = 'L' | 'R' | 'S' | 'Z';
export type Rule = [state: string, read: string, write: string, direction: Direction, destination: string];
export interface MachineInput {
  name?: string;
  states: string[];
  alphabet: string;
  blank: string;
  start: string;
  finals: string[];
  length: number;
  head: number;
  input: string;
  rules: Rule[];
}
export type Machine = MachineInput & { min: number; max: number };
export interface Configuration {
  q: string;
  head: number;
  tape: Map<number, string>;
  used: number;
  step: number;
  done: string;
}
export interface Run {
  machine: Machine;
  initial: Configuration;
  next(configuration: Configuration): Configuration | null;
}

export const LIMIT = 1500;
export const key = (q: string, s: string) => JSON.stringify([q, s]);
export const chars = (s: string) => [...s].filter((c) => !/\s/u.test(c));
const unique = <T,>(xs: Iterable<T>) => [...new Set(xs)];
function error(s: string): never {
  throw new Error(s);
}
const isToken = (s: unknown) => typeof s === "string" && /^[^\s,]{1,14}$/u.test(s);
const symbol = (s: unknown) =>
  typeof s === "string" && chars(s).length === 1 && [...s].length === 1;
export const legacyDirections = { "-": "L", "+": "R", "0": "Z" } as const;
export const directions = { L: -1, R: 1, S: 0, Z: 0 };
export const defaultMachine = Object.freeze<MachineInput>({
  states: ["0", "1", "2", "8"],
  alphabet: "#,012",
  blank: "#",
  start: "0",
  finals: [],
  length: 101,
  head: 0,
  input: "",
  rules: [],
});
export function normalize(raw: MachineInput): Machine {
  if (
    !raw || !Array.isArray(raw.states) || raw.states.length < 1 ||
    raw.states.length > 100 || raw.states.some((s) => !isToken(s)) ||
    unique(raw.states).length !== raw.states.length
  ) {
    error(
      "Podaj od 1 do 100 różnych stanów (nazwy bez spacji i przecinków, do 14 znaków).",
    );
  }
  const states = [...raw.states], qs = new Set(states);
  if (typeof raw.alphabet !== "string" || typeof raw.input !== "string") {
    error("Podaj alfabet i tekst taśmy.");
  }
  const alphabet = chars(raw.alphabet),
    allowed = new Set(alphabet),
    tape = chars(raw.input);
  if (
    !alphabet.length || alphabet.length > 64 || allowed.size !== alphabet.length
  ) error("Podaj od 1 do 64 różnych znaków alfabetu.");
  if (!symbol(raw.blank) || !allowed.has(raw.blank)) {
    error("Pusty symbol musi być jednym znakiem z alfabetu.");
  }
  if (!qs.has(raw.start)) error("Stan początkowy musi być na liście stanów.");
  if (!Array.isArray(raw.finals) || raw.finals.some((q) => !qs.has(q))) {
    error("Stany końcowe muszą być na liście stanów.");
  }
  if (!Number.isInteger(raw.length) || raw.length < 1 || raw.length > 250) {
    error("Długość taśmy musi być liczbą od 1 do 250.");
  }
  if (tape.length > raw.length) {
    error("Tekst wejściowy jest dłuższy niż taśma.");
  }
  const min = -Math.floor((raw.length - tape.length) / 2),
    max = min + raw.length - 1;
  if (!Number.isInteger(raw.head) || raw.head < min || raw.head > max) {
    error("Pozycja głowicy musi być liczbą od " + min + " do " + max + ".");
  }
  const invalid = tape.find((c) => !allowed.has(c));
  if (invalid !== undefined) {
    error("Na taśmie jest znak spoza alfabetu: " + invalid + ".");
  }
  if (
    !Array.isArray(raw.rules) ||
    raw.rules.length > states.length * alphabet.length
  ) error("Nieprawidłowa lista reguł.");
  const seen = new Set<string>(),
    rules = raw.rules.map((r): Rule => {
      if (!Array.isArray(r) || r.length !== 5) {
        error("Każda reguła potrzebuje dokładnie 5 wartości.");
      }
      const [q, read, write, dir, dest] = r,
        label = "Reguła " + q + " / " + read + ": ";
      if (!qs.has(q) || !qs.has(dest)) error(label + "nieznany stan.");
      if (!allowed.has(read) || !symbol(write)) {
        error(label + "nieprawidłowy symbol.");
      }
      if (!Object.hasOwn(directions, dir)) {
        error(label + "ruch to L, R, S lub Z.");
      }
      const k = key(q, read);
      if (seen.has(k)) error(label + "więcej niż jedno przejście.");
      seen.add(k);
      return [...r];
    });
  return {
    name: typeof raw.name === "string" ? raw.name.slice(0, 100) : "",
    states,
    alphabet: alphabet.join(""),
    blank: raw.blank,
    start: raw.start,
    finals: unique(raw.finals),
    length: raw.length,
    head: raw.head,
    input: tape.join(""),
    rules,
    min,
    max,
  };
}
export function serialize(m: Machine): string {
  const { min, max, ...config } = m;
  return JSON.stringify({ format: "symulator-mt-v2", ...config }, null, 2);
}
export function parseLegacy(source: string): Machine {
  const [header, ...rows] = source.replace(/^\uFEFF/u, "").trim().split(
    /\r?\n/u,
  );
  const alphabet = chars(header);
  if (
    !alphabet.length || new Set(alphabet).size !== alphabet.length ||
    alphabet.length > 64 || !rows.length || rows.length > 100
  ) error("Plik .mt: oczekuję nagłówka z alfabetem i od 1 do 100 wierszy.");
  const states = rows.map((_, i) => String(i)),
    targets = new Set(states),
    rules: Rule[] = [];
  rows.forEach((line, i) => {
    const values = line.trim().split(/\s+/u);
    if (values.length !== 3 * alphabet.length) {
      error("Plik .mt: wiersz " + (i + 2) + " ma niewłaściwą liczbę pól.");
    }
    alphabet.forEach((ch, j) => {
      const [d, w, v] = values.slice(j * 3, j * 3 + 3);
      if (!/^\d{1,2}$/u.test(d) || !symbol(w) || !["-", "+", "0"].includes(v)) {
        error("Plik .mt: błędna reguła w wierszu " + (i + 2) + ".");
      }
      const dest = String(Number(d));
      targets.add(dest);
      rules.push([String(i), ch, w, legacyDirections[v as keyof typeof legacyDirections], dest]);
    });
  });
  return normalize({
    states: [...targets].sort((a, b) => Number(a) - Number(b)),
    alphabet: unique([...alphabet, "#"]).join(""),
    blank: "#",
    start: "0",
    finals: [],
    length: 101,
    head: 0,
    input: "",
    rules,
  });
}
export function parseFile(source: string, name = ""): Machine {
  if (source.length > 1_000_000) error("Plik ma ponad 1 MB.");
  if (/\.json$/i.test(name) || source.trimStart().startsWith("{")) {
    const value = JSON.parse(source.replace(/^\uFEFF/u, "")) as (MachineInput & { format?: string }) | null;
    if (value?.format !== "symulator-mt-v2") {
      error("To nie jest plik JSON tego symulatora.");
    }
    return normalize(value);
  }
  return parseLegacy(source);
}
export function makeRun(raw: MachineInput): Run {
  const machine = normalize(raw);
  const lookup = new Map(machine.rules.map((r, i) => [key(r[0], r[1]), i]));
  const finals = new Set(machine.finals);
  const initial: Configuration = {
    q: machine.start,
    head: machine.head,
    tape: new Map(
      [...machine.input].map((s, i) => [i, s] as const).filter(([, s]) =>
        s !== machine.blank
      ),
    ),
    used: -1,
    step: 0,
    done: "",
  };
  const check = (c: Configuration) => {
    if (finals.has(c.q)) return "Stan końcowy: " + c.q + ".";
    if (!lookup.has(key(c.q, c.tape.get(c.head) ?? machine.blank))) {
      return "Brak reguły dla " + c.q + " / " +
        (c.tape.get(c.head) ?? machine.blank) + ".";
    }
    if (c.step >= LIMIT) return "Osiągnięto limit " + LIMIT + " kroków.";
    return "";
  };
  initial.done = check(initial);
  return {
    machine,
    initial,
    next(c) {
      if (c.done) return null;
      const used = lookup.get(key(c.q, c.tape.get(c.head) ?? machine.blank));
      if (used === undefined) return null;
      const [, , write, dir, dest] = machine.rules[used],
        tape = new Map(c.tape);
      if (write === machine.blank) tape.delete(c.head);
      else tape.set(c.head, write);
      const target = c.head + directions[dir],
        out = target < machine.min || target > machine.max;
      const n: Configuration = {
        q: dest,
        head: out ? c.head : target,
        tape,
        used,
        step: c.step + 1,
        done: "",
      };
      n.done = dir === "Z"
        ? "Reguła kazała się zatrzymać."
        : out
        ? "Głowica nie może wyjść poza taśmę."
        : check(n);
      return n;
    },
  };
}

/** Encode only tables the reference .mt reader can round-trip without changing rules. */
export function exportMt(raw: MachineInput): string {
  const m = normalize(raw);
  if (m.blank !== "#" || m.start !== "0") {
    error("Zapis .mt wymaga symbolu pustego # i stanu początkowego 0.");
  }
  if (m.states.some((q) => !/^(0|[1-9][0-9]?)$/u.test(q))) {
    error("Zapis .mt wymaga numerów stanów od 0 do 99, bez zer na początku.");
  }
  if (!m.rules.length) {
    error(
      "Tablica jest pusta. Wczytaj plik .mt lub uzupełnij reguły przed zapisem.",
    );
  }
  const alphabet = [...m.alphabet],
    transitions = new Map(m.rules.map((r) => [key(r[0], r[1]), r]));
  const hasRules = new Set(m.rules.map((r) => r[0]));
  const hasIncoming = new Set(m.rules.map((r) => r[4]));
  if (m.finals.some((q) => hasRules.has(q))) {
    error(
      "Format .mt nie zapisuje osobnej listy stanów końcowych. Użyj ruchu Z albo stanu bez reguł.",
    );
  }
  if (m.states.some((q) => !hasRules.has(q) && !hasIncoming.has(q))) {
    error(
      "Format .mt nie zapisuje stanu bez reguł i bez przejść do niego. Usuń taki stan lub dodaj reguły.",
    );
  }
  const count = 1 + Math.max(...Array.from(hasRules, Number));
  const legacyMove = { L: "-", R: "+", Z: "0" };
  const rows = Array.from({ length: count }, (_, i) =>
    alphabet.map((read) => {
      const r = transitions.get(key(String(i), read));
      if (!r) {
        error(
          "Zapis .mt wymaga pełnej tablicy. Brakuje reguły " + i + " / " +
            read + ".",
        );
      }
      if (r[3] === "S") {
        error(
          "Format .mt nie ma ruchu S (bez przesunięcia). Użyj L, R albo Z.",
        );
      }
      return r[4].padStart(2, "0") + " " + r[2] + " " + legacyMove[r[3]];
    }).join("    "));
  return "  " + alphabet.join("         ") + "\n" + rows.join("\n") + "\n";
}
