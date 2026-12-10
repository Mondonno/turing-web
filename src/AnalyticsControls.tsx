import { useEffect, useState } from 'react';
import { applyAnalyticsChoice, loadAnalyticsChoice, saveAnalyticsChoice } from './analytics';
import type { AnalyticsChoice } from './analytics';
import { translate } from './localization';
import type { Language } from './localization';

export function AnalyticsControls({ language }: { language: Language }) {
  const t = translate(language);
  const [choice, setChoice] = useState(loadAnalyticsChoice);
  const [editing, setEditing] = useState(false);
  const showChoices = choice === null || editing;

  useEffect(() => applyAnalyticsChoice(choice), [choice]);

  function choose(next: AnalyticsChoice) {
    applyAnalyticsChoice(next);
    saveAnalyticsChoice(next);
    setChoice(next);
    setEditing(false);
  }

  return <footer className="analytics-controls" aria-label={t('Ustawienia analityki', 'Analytics settings')}>
    {showChoices ? <>
      <p className="hint">{t(
        'Czy zezwalasz na opcjonalny pomiar odwiedzin przez Google Analytics? Symulator działa także bez niego.',
        'Allow Google Analytics to measure visits? The simulator works without it.',
      )}</p>
      <div className="actions">
        <button type="button" onClick={() => choose('granted')}>{t('Zezwól', 'Allow analytics')}</button>
        <button type="button" onClick={() => choose('denied')}>{t('Odrzuć', 'Decline analytics')}</button>
      </div>
    </> : <button type="button" onClick={() => setEditing(true)}>{t('Ustawienia analityki', 'Analytics settings')}</button>}
  </footer>;
}
