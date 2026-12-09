import {
  chars,
  defaultMachine,
  exportMt,
  key,
  makeRun,
  normalize,
  parseFile,
  serialize,
} from "./machine.mjs";
import { graphBranches } from "./graph.mjs";

const $ = (id) => document.getElementById(id);
const escape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const tokens = (s) => s.trim().split(/[\s,]+/u).filter(Boolean);
const number = (id) => $(id).valueAsNumber;
const string = (id) => $(id).value;
const storage = "turing-machine";
const pageSize = 64;
let run,
  history = [],
  timer = null,
  olderEnd = null,
  dirty = false,
  gridStates = [],
  gridAlphabet = [],
  gridInputs = new Map(),
  cellValues = new Map(),
  focusKey = "";
let graphCache = null;
function notice(message = "") {
  $("notice").textContent = message;
  $("notice").hidden = !message;
}
function error(message = "") {
  $("error").textContent = message;
  $("error").hidden = !message;
}
function stop() {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
}
function fill(m) {
  for (const id of ["start", "blank", "length", "head", "input"]) {
    $(id).value = m[id];
  }
  $("states").value = m.states.join(" ");
  $("alphabet").value = [...m.alphabet].join(" ");
  $("finals").value = m.finals.join(" ");
  gridStates = [];
  gridAlphabet = [];
  cellValues = new Map(
    m.rules.map(([q, r, w, d, n]) => [key(q, r), [n, w, d].join(" ")]),
  );
  buildMatrix();
}
function buildMatrix() {
  const states = tokens(string("states")), alphabet = chars(string("alphabet"));
  if (
    !states.length || states.length > 100 ||
    states.some((x) => x.length > 14) ||
    new Set(states).size !== states.length || !alphabet.length ||
    alphabet.length > 64 || new Set(alphabet).size !== alphabet.length
  ) return;
  if (
    JSON.stringify([states, alphabet]) ===
      JSON.stringify([gridStates, gridAlphabet])
  ) return;
  gridStates = states;
  gridAlphabet = alphabet;
  const next = new Map(), old = gridInputs;
  $("matrix").innerHTML =
    '<table aria-label="Edytowalna tablica reguł"><thead><tr><th scope="col">Stan / znak</th>' +
    alphabet.map((s) => '<th scope="col">' + escape(s) + "</th>").join("") +
    "</tr></thead><tbody>" +
    states.map((q) =>
      '<tr><th scope="row">' + escape(q) + "</th>" + alphabet.map((s) =>
        '<td><input aria-label="' + escape("Reguła " + q + " / " + s) +
        '" placeholder="—" autocomplete="off" spellcheck="false"></td>'
      ).join("") + "</tr>"
    ).join("") + "</tbody></table>";
  const inputs = $("matrix").querySelectorAll("input");
  let i = 0;
  for (const q of states) {
    for (const s of alphabet) {
      const k = key(q, s), cell = inputs[i++];
      cell.value = cellValues.get(k) ?? "";
      next.set(k, cell);
      cell.addEventListener("input", () => {
        cellValues.set(k, cell.value);
        changed();
      });
    }
  }
  for (const [k, v] of cellValues) {
    if (!next.has(k) && !old.has(k)) cellValues.delete(k);
  }
  gridInputs = next;
}
function config() {
  const rules = [];
  for (const q of tokens(string("states"))) {
    for (const s of chars(string("alphabet"))) {
      const value = (cellValues.get(key(q, s)) ?? "").trim();
      if (!value) {
        continue;
      }
      const pieces = value.split(/\s+/u);
      if (pieces.length !== 3) {
        throw new Error(
          "Reguła " + q + " / " + s +
            ": wpisz nowy stan, zapisywany znak i ruch.",
        );
      }
      const [dest, write, raw] = pieces,
        dir = ({ "-": "L", "+": "R", "0": "Z" })[raw] ?? raw.toUpperCase();
      rules.push([q, s, write, dir, dest]);
    }
  }
  return normalize({
    states: tokens(string("states")),
    alphabet: string("alphabet"),
    start: string("start").trim(),
    finals: tokens(string("finals")),
    blank: string("blank").trim(),
    length: number("length"),
    head: number("head"),
    input: string("input"),
    rules,
  });
}
function changed() {
  if (!dirty) {
    dirty = true;
    stop();
    render();
  }
  error();
  notice();
}
function put(m, message = "Konfiguracja zastosowana.", persist = true) {
  run = makeRun(m);
  stop();
  focusKey = "";
  olderEnd = null;
  history = [run.initial];
  dirty = false;
  fill(run.machine);
  error();
  notice(message);
  if (persist) {
    try {
      localStorage.setItem(storage, serialize(run.machine));
    } catch {}
  }
  render();
}
function apply() {
  try {
    put(config());
    return true;
  } catch (e) {
    error(e.message);
    return false;
  }
}
function advance() {
  const next = run.next(history.at(-1));
  if (next) {
    history.push(next);
    olderEnd = null;
  }
  if (!next || next.done) stop();
  render(true);
}
function renderGraph(m, c) {
  const focus = focusKey === "@current"
    ? c.q
    : focusKey.startsWith("state:")
    ? m.states[Number(focusKey.slice(6))]
    : "";
  if (!graphCache || graphCache.machine !== m || graphCache.focus !== focus) {
    if (graphCache?.machine !== m) {
      $("focus").innerHTML =
        '<option value="">Wszystkie stany</option><option value="@current">Bieżący stan</option>' +
        m.states.map((q, i) =>
          '<option value="state:' + i + '">' + escape(q) + "</option>"
        ).join("");
    }
    $("focus").value = focusKey;
    const branches = graphBranches(m, focus);
    $("graph").innerHTML = branches.map((b) => {
      const node = m.states.indexOf(b.state),
        start = b.state === m.start,
        final = m.finals.includes(b.state);
      const suffix = (start ? "&gt;" : " ") + (final ? "!" : " ");
      const outgoing = b.edges.map(
        ({ index, read, write, direction, target }, n) => {
          const tail = n === b.edges.length - 1 ? "\\--" : "|--";
          return '<li data-edge="' + index + '">' + tail + " " +
            escape(read + "/" + write + "," + direction) + " --&gt; [" +
            escape(target) + "]</li>";
        },
      ).join("");
      return '<ul class="branch"><li class="graph-node" data-node="' + node +
        '"><span class="flags"><span class="flag-current"> </span>' + suffix +
        "</span>[" + escape(b.state) + "]</li>" +
        (outgoing || '<li class="none">\\-- brak przejść</li>') + "</ul>";
    }).join("");
    graphCache = { machine: m, focus, state: null, edge: null };
  }
  if (graphCache.state?.dataset.node !== String(m.states.indexOf(c.q))) {
    if (graphCache.state) {
      graphCache.state.classList.remove("on-state");
      graphCache.state.querySelector(".flag-current").textContent = " ";
      graphCache.state.removeAttribute("aria-current");
    }
    graphCache.state = $("graph").querySelector(
      '[data-node="' + m.states.indexOf(c.q) + '"]',
    );
    if (graphCache.state) {
      graphCache.state.classList.add("on-state");
      graphCache.state.querySelector(".flag-current").textContent = "*";
      graphCache.state.setAttribute("aria-current", "true");
    }
  }
  if (graphCache.edge?.dataset.edge !== String(c.used)) {
    if (graphCache.edge) {
      graphCache.edge.classList.remove("on-edge");
      graphCache.edge.removeAttribute("aria-current");
    }
    graphCache.edge = $("graph").querySelector('[data-edge="' + c.used + '"]');
    if (graphCache.edge) {
      graphCache.edge.classList.add("on-edge");
      graphCache.edge.setAttribute("aria-current", "step");
    }
  }
}
function tapeHtml(c, m, lo, hi, marker = false) {
  const tape = [];
  for (let i = lo; i <= hi; i++) {
    const head = i === c.head, ch = c.tape.get(i) ?? m.blank;
    tape.push(
      '<span><span class="cell' +
        (head ? " head" : ch === m.blank ? " empty" : "") + '" title="' +
        (head ? "Głowica, " : "") + "pozycja " + i + '">' +
        (head ? '<span class="sr">Głowica: </span>' : "") + escape(ch) +
        "</span>" + (marker
          ? '<span class="caret" aria-hidden="true">' +
            (head ? "^" : "&nbsp;") + "</span>"
          : "") +
        "</span>",
    );
  }
  return '<span class="tape">' + tape.join("") + "</span>";
}
function revealHead(center = false) {
  const pane = $("currenttape"), head = pane.querySelector(".head");
  if (!head) return;
  const a = head.getBoundingClientRect(), b = pane.getBoundingClientRect();
  if (center || a.left < b.left || a.right > b.right) {
    pane.scrollLeft += a.left - b.left - pane.clientWidth / 2 + a.width / 2;
  }
}
function render(scrollEnd = false) {
  const { machine: m } = run, c = history.at(-1);
  $("draft").hidden = !dirty;
  $("step").disabled = dirty || !!c.done || timer !== null;
  $("run").disabled = dirty || !!c.done;
  $("undo").disabled = dirty || history.length < 2;
  $("reset").disabled = dirty;
  $("run").textContent = timer !== null ? "Pauza" : "Uruchom";
  $("mode").textContent = dirty
    ? "[ edycja ]"
    : timer !== null
    ? "[ wykonuje ]"
    : c.done
    ? "[ stop ]"
    : "[ gotowa ]";
  $("mode").classList.toggle("dirty", dirty);
  const r = m.rules[c.used], k = r ? key(r[0], r[1]) : "";
  for (const [id, f] of gridInputs) {
    f.parentElement.classList.toggle("active", id === k);
    if (id === k) f.setAttribute("aria-current", "true");
    else f.removeAttribute("aria-current");
  }
  renderGraph(m, c);
  $("status").textContent =
    (dirty ? "Najpierw zastosuj zmiany. Ostatnia symulacja: " : "") + "Krok " +
    c.step + " · stan " + c.q + " · głowica " + c.head +
    (r
      ? " · " + r[0] + " czyta " + r[1] + ", zapisuje " + r[2] + ", ruch " +
        r[3]
      : "") +
    (c.done
      ? " · " +
        (m.rules.length
          ? "Stop: " + c.done
          : "Wczytaj własny plik lub wpisz reguły.")
      : "");
  $("currenttape").innerHTML = tapeHtml(c, m, m.min, m.max, true);
  const end = olderEnd ?? history.length, begin = Math.max(0, end - pageSize);
  const rows = history.slice(begin, end);
  const limits = rows.flatMap((h) => [h.head, ...h.tape.keys()]);
  const lo = Math.max(m.min, Math.min(...limits) - 1),
    hi = Math.min(m.max, Math.max(...limits) + 1);
  $("windowhint").textContent = "Pełna taśma: " + m.min + "…" + m.max +
    ". Historia: kroki " + begin + "–" + (end - 1) + " z " +
    (history.length - 1) + ", pola " + lo + "…" + hi + ".";
  $("older").disabled = begin === 0;
  $("latest").disabled = end === history.length;
  $("history").innerHTML = rows.map((h) =>
    '<tr class="' + (h === c ? "active" : "") + '"><td>' + h.step +
    "</td><td>" + escape(h.q) + "</td><td>" + h.head + "</td><td>" +
    tapeHtml(h, m, lo, hi) + "</td></tr>"
  ).join("");
  if (scrollEnd) $("trace").scrollTop = $("trace").scrollHeight;
  revealHead(c.step === 0);
}
for (
  const id of [
    "states",
    "start",
    "finals",
    "alphabet",
    "blank",
    "length",
    "input",
    "head",
  ]
) $("" + id).addEventListener("input", changed);
for (const id of ["states", "alphabet"]) {
  $(id).addEventListener("change", buildMatrix);
}
$("apply").addEventListener("click", apply);
$("focus").addEventListener("change", () => {
  focusKey = string("focus");
  render();
});
$("reset").addEventListener("click", () => {
  stop();
  olderEnd = null;
  history = [run.initial];
  render();
});
$("undo").addEventListener("click", () => {
  stop();
  if (history.length > 1) history.pop();
  olderEnd = null;
  render(true);
});
$("step").addEventListener("click", advance);
$("run").addEventListener("click", () => {
  if (timer !== null) {
    stop();
    render();
    return;
  }
  timer = setInterval(advance, number("speed"));
  advance();
});
$("speed").addEventListener("input", () => {
  $("delay").value = string("speed");
  if (timer !== null) {
    stop();
    timer = setInterval(advance, number("speed"));
  }
});
$("older").addEventListener("click", () => {
  olderEnd = Math.max(1, (olderEnd ?? history.length) - pageSize);
  render();
  $("trace").scrollTop = 0;
});
$("latest").addEventListener("click", () => {
  olderEnd = null;
  render(true);
});
$("open").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", async () => {
  const file = $("file").files[0];
  if (!file) return;
  try {
    if (file.size > 1_000_000) throw new Error("Plik ma ponad 1 MB.");
    const legacy = /\.mt$/iu.test(file.name);
    const imported = parseFile(await file.text(), file.name);

    put(
      imported,
      "Wczytano " + file.name + "." +
        (legacy
          ? " Format .mt zapisuje tylko reguły. Wpisz tekst na taśmie i ustaw głowicę."
          : ""),
    );
  } catch (e) {
    error("Nie wczytano pliku: " + e.message);
  } finally {
    $("file").value = "";
  }
});
$("save").addEventListener("click", () => {
  try {
    const m = dirty ? config() : run.machine,
      blob = new Blob([exportMt(m)], { type: "text/plain;charset=utf-8" });
    const u = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = u;
    a.download = "maszyna-turinga.mt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
    error();
    notice(
      "Pobrano tablicę .mt. Tekst taśmy i pozycja głowicy nie są zapisywane w tym formacie.",
    );
  } catch (e) {
    error(e.message);
  }
});
try {
  const raw = localStorage.getItem(storage);
  if (raw) {
    put(
      parseFile(raw, "maszyna.json"),
      "Przywrócono ostatnią konfigurację.",
      false,
    );
  } else put(defaultMachine, "", false);
} catch {
  put(defaultMachine, "", false);
}
