import { translate } from './localization';
import type { Language } from './localization';

export function Help({ language }: { language: Language }) {
  const t = translate(language);

  return <article className="help-content">
    <h2><span className="prefix" aria-hidden="true">[?]</span> {t('Jak używać symulatora', 'How to use the simulator')}</h2>
    <ol>
      <li>
        <h3>{t('Wczytaj albo ustaw maszynę', 'Load or configure a machine')}</h3>
        <p>{t(
          'Użyj „Wczytaj plik”, żeby otworzyć własny plik .mt. Możesz też wpisać stany, alfabet i symbol pusty ręcznie. Nazwy stanów oddziel spacjami. Wskaż stan początkowy i, jeśli chcesz, stany końcowe.',
          'Use “Load file” to open your own .mt file. You can also enter the states, alphabet and blank symbol yourself. Separate state names with spaces. Set the start state and, optionally, the final states.',
        )}</p>
      </li>
      <li>
        <h3>{t('Uzupełnij tablicę sterującą', 'Fill in the transition table')}</h3>
        <p>{t(
          'Wiersz to aktualny stan, kolumna to odczytany symbol. W komórce wpisz kolejno nowy stan, zapisywany symbol i ruch. Pusta komórka oznacza brak reguły.',
          'A row is the current state; a column is the symbol being read. In each cell, enter the next state, the symbol to write, then the move. An empty cell means no rule.',
        )}</p>
        <p><code>q1 0 R</code> {t('→ przejdź do q1, zapisz 0 i przesuń głowicę w prawo.', '→ go to q1, write 0 and move the head right.')}</p>
        <p><code>L</code> {t('lewo', 'left')} · <code>R</code> {t('prawo', 'right')} · <code>S</code> {t('bez ruchu', 'stay')} · <code>Z</code> {t('zapisz i zatrzymaj', 'write and halt')}.</p>
      </li>
      <li>
        <h3>{t('Ustaw taśmę i uruchom', 'Set the tape and run')}</h3>
        <p>{t(
          'Wpisz tekst z alfabetu maszyny. Głowica 0 = początek tekstu. Kliknij „Zastosuj konfigurację”, potem „Krok” dla jednego przejścia lub „Uruchom” dla pracy automatycznej. „Cofnij” wraca o krok, a „Reset” przywraca początkową taśmę.',
          'Enter input using the machine’s alphabet. Head position 0 is the start of the input. Click “Apply configuration”, then “Step” for one transition or “Run” to run automatically. “Undo” goes back one step; “Reset” restores the initial tape.',
        )}</p>
      </li>
      <li>
        <h3>{t('Odczytaj graf i historię', 'Read the graph and history')}</h3>
        <p>{t(
          'Graf ASCII powstaje z tablicy. Etykieta krawędzi to odczyt/zapis,ruch. Strzałka bez etykiety wskazuje start, podwójne nawiasy oznaczają stan końcowy, a zielony kolor wyróżnia aktualny stan i użytą regułę. Każdy wiersz historii pokazuje stan, pozycję głowicy i taśmę po danym kroku.',
          'The ASCII graph is generated from the table. Each edge label is read/write,move. The unlabeled arrow points to the start, double parentheses mark a final state, and green highlights the current state and the rule used. Each history row shows the state, head position and tape after that step.',
        )}</p>
      </li>
      <li>
        <h3>{t('Zapisz tablicę do pliku', 'Save the table to a file')}</h3>
        <p>{t(
          '„Zapisz .mt” pobiera tablicę, ale nie zapisuje tekstu taśmy, pozycji głowicy ani osobnej listy stanów końcowych. Do zapisu użyj numerów stanów 0–99, startu 0, symbolu pustego # i pełnych wierszy reguł. Stan bez reguł może być celem przejścia.',
          '“Save .mt” downloads the table, but does not store the tape input, head position or a separate list of final states. To export, use state numbers 0–99, start state 0, # as the blank, and complete rows of rules. A state without rules can still be a transition target.',
        )}</p>
        <p>{t('W pliku .mt ruchy to', 'In an .mt file, the moves are')} <code>-</code> ({t('lewo', 'left')}), <code>+</code> ({t('prawo', 'right')}) {t('i', 'and')} <code>0</code> ({t('stop; nie to samo co S', 'halt; not the same as S')}).</p>
      </li>
    </ol>
  </article>;
}
