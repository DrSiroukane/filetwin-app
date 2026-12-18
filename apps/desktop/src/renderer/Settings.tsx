import { LANGUAGE_NAMES, LANGUAGES, type Language } from '@filetwin/i18n';
import { useCallback, useEffect, useState } from 'react';
import {
  APPEARANCES,
  type Appearance,
  type AppInfo,
  type Clearing,
  type LanguageChoice,
  type State,
  type Storage,
} from '../shared/api';
import { rightToLeft, text } from './i18n';
import licences from './licences.json';
import { useToast } from './Toast';
import { formatBytes, formatCount } from './text';

type Run = (action: () => Promise<unknown>) => void;

/** Light or dark. Auto follows Windows (BR-UI-01). */
function AppearanceSwitch({ run }: { run: Run }) {
  const [appearance, setAppearance] = useState<Appearance | null>(null);
  useEffect(() => {
    window.filetwin.getAppearance().then(setAppearance);
  }, []);
  if (!appearance) return null;
  const t = text().common.appearance;
  return (
    <fieldset className="modes appearance" aria-label={t.title}>
      {APPEARANCES.map((choice) => (
        <button
          key={choice}
          type="button"
          aria-pressed={appearance === choice}
          onClick={() =>
            run(async () => {
              await window.filetwin.setAppearance(choice);
              setAppearance(choice);
            })
          }
        >
          {t[choice]}
        </button>
      ))}
    </fieldset>
  );
}

/** Automatic follows Windows. Each language is shown in its own name (BR-UI-05). */
function LanguageSwitch({ run, onLanguage }: { run: Run; onLanguage: (next: Language) => void }) {
  const [choice, setChoice] = useState<LanguageChoice | null>(null);
  useEffect(() => {
    window.filetwin.getLanguage().then(({ choice }) => setChoice(choice));
  }, []);
  if (!choice) return null;
  const t = text().common.language;
  const choices: LanguageChoice[] = ['auto', ...LANGUAGES];
  return (
    <fieldset className="modes languages" aria-label={t.title}>
      {choices.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={choice === option}
          lang={option === 'auto' ? undefined : option}
          onClick={() =>
            run(async () => {
              onLanguage(await window.filetwin.setLanguage(option));
            })
          }
        >
          {option === 'auto' ? t.auto : LANGUAGE_NAMES[option]}
        </button>
      ))}
    </fieldset>
  );
}

function SavedData({ state, run }: { state: State; run: Run }) {
  const toast = useToast();
  const [storage, setStorage] = useState<Storage | null>(null);
  const load = useCallback(() => window.filetwin.getStorage().then(setStorage), []);
  useEffect(() => {
    void state.summary?.revision;
    load();
  }, [load, state.summary?.revision]);
  if (!storage) return null;
  const busy = state.progress !== null;
  const t = text().desktop.settings.saved;
  const clear = (what: Clearing) => () =>
    run(async () => {
      if (await window.filetwin.clearData(what)) toast(t.done[what]);
      await load();
    });
  return (
    <section className="card" aria-label={t.title}>
      <h2>{t.title}</h2>
      <p className="muted">{t.intro}</p>
      <dl className="facts-list">
        <dt>{t.size}</dt>
        <dd>{formatBytes(storage.bytes)}</dd>
        <dt>{t.folders}</dt>
        <dd>{formatCount(storage.folders)}</dd>
        <dt>{t.files}</dt>
        <dd>{t.filesValue(storage.files, storage.hashed)}</dd>
        <dt>{t.answers}</dt>
        <dd>{formatCount(storage.answers)}</dd>
        <dt>{t.report}</dt>
        <dd>{storage.report ? t.reportSaved : t.none}</dd>
      </dl>
      <div className="buttons">
        <button type="button" className="secondary" disabled={busy} onClick={clear('hashes')}>
          {t.forgetFiles}
        </button>
        <button
          type="button"
          className="secondary"
          disabled={busy || storage.answers === 0}
          onClick={clear('answers')}
        >
          {t.forgetAnswers}
        </button>
        <button
          type="button"
          className="secondary"
          disabled={busy || !storage.report}
          onClick={clear('report')}
        >
          {t.removeReport}
        </button>
        <button
          type="button"
          className="secondary danger"
          disabled={busy}
          onClick={clear('everything')}
        >
          {t.forgetEverything}
        </button>
      </div>
      <p className="muted small">{t.note}</p>
    </section>
  );
}

function About({ info }: { info: AppInfo | null }) {
  const t = text().desktop.settings.about;
  return (
    <section className="card" aria-label={t.title}>
      <h2>{t.title}</h2>
      {info && <p className="name">{t.version(info.version)}</p>}
      <p>{t.text}</p>
      <ul className="promises">
        {t.promises.map((promise) => (
          <li key={promise}>{promise}</li>
        ))}
      </ul>
    </section>
  );
}

function Licences({ run }: { run: Run }) {
  const t = text().desktop.settings.licences;
  return (
    <section className="card" aria-label={t.title}>
      <h2>{t.title}</h2>
      <p className="muted">{t.intro}</p>
      <ul className="licences">
        {licences.map((entry) => (
          <li key={`${entry.name}@${entry.version}`}>
            <details>
              <summary>
                <bdi dir="ltr">
                  {entry.name} {entry.version} <span className="muted">· {entry.licence}</span>
                </bdi>
              </summary>
              <pre dir="ltr">{entry.text}</pre>
            </details>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="plain"
        onClick={() => run(() => window.filetwin.openChromiumLicences())}
      >
        {t.chromium}
      </button>
    </section>
  );
}

function Help({ info, run }: { info: AppInfo | null; run: Run }) {
  const toast = useToast();
  const t = text().desktop.settings.help;
  return (
    <section className="card" aria-label={t.title}>
      <h2>{t.title}</h2>
      <p className="muted">{t.intro}</p>
      {info && (
        <p className="muted small" dir="ltr">
          Electron {info.electron}, Chrome {info.chrome}. {info.system}
        </p>
      )}
      <div className="buttons">
        <button
          type="button"
          className="secondary"
          onClick={() =>
            run(async () => {
              await window.filetwin.copyTechnicalDetails();
              toast(t.copied);
            })
          }
        >
          {t.copy}
        </button>
      </div>
    </section>
  );
}

interface SettingsProps {
  state: State;
  run: Run;
  onBack: () => void;
  onLanguage: (language: Language) => void;
}

export function Settings({ state, run, onBack, onLanguage }: SettingsProps) {
  const [info, setInfo] = useState<AppInfo | null>(null);
  useEffect(() => {
    window.filetwin.getAppInfo().then(setInfo);
  }, []);
  const all = text();
  const t = all.desktop.settings;
  return (
    <div className="settings">
      <div className="heading">
        <button type="button" className="plain" onClick={onBack}>
          {/* The arrow points back, whichever way the language reads. */}
          {rightToLeft() ? '→' : '←'} {all.common.back}
        </button>
        <h2 className="title">{t.title}</h2>
      </div>
      <section className="card" aria-label={all.common.language.title}>
        <h2>{all.common.language.title}</h2>
        <p className="muted">{t.languageNote}</p>
        <LanguageSwitch run={run} onLanguage={onLanguage} />
      </section>
      <section className="card" aria-label={all.common.appearance.title}>
        <h2>{all.common.appearance.title}</h2>
        <p className="muted">{t.appearanceNote}</p>
        <AppearanceSwitch run={run} />
      </section>
      <SavedData state={state} run={run} />
      <About info={info} />
      <Licences run={run} />
      <Help info={info} run={run} />
    </div>
  );
}
