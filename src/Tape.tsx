import { memo } from 'react';
import type { Configuration, Machine } from './machine';

export const Tape = memo(function Tape({ c, m, lo, hi, marker = false }: {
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

export const HistoryRow = memo(function HistoryRow({ c, m, active, lo, hi }: {
  c: Configuration; m: Machine; active: boolean; lo: number; hi: number;
}) {
  return <tr className={active ? 'active' : undefined}>
    <td>{c.step}</td><td>{c.q}</td><td>{c.head}</td><td><Tape c={c} m={m} lo={lo} hi={hi} /></td>
  </tr>;
});
