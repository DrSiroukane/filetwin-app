import { useEffect, useState } from 'react';
import type { Details, FileFacts } from '../shared/api';
import { explainClues } from '../shared/reasons';
import { text } from './i18n';
import { Path } from './Path';
import { formatBytes, formatDate } from './text';

interface FileDetailsProps {
  index: number;
  /** In pixels, set with the divider beside it. */
  width: number;
  /** Changes when the results changed. */
  revision: number;
  run: (action: () => Promise<unknown>) => void;
  onClose: () => void;
}

const ratio = ({ width, height }: FileFacts) =>
  // Written as cameras and editors write them: 4000 × 3000.
  width && height ? `${width} × ${height}` : undefined;
const seconds = (ms?: number) => (ms ? text().desktop.details.seconds(ms / 1000) : undefined);

/** The file and a probable match side by side. Differences are marked. */
function Comparison({
  phone,
  computer,
  labels,
}: {
  phone: FileFacts;
  computer: FileFacts;
  labels: [string, string];
}) {
  const t = text().desktop.details;
  const rows: [string, string | undefined, string | undefined][] = [
    [t.size, formatBytes(phone.size), formatBytes(computer.size)],
    [
      t.taken,
      phone.capturedAt && formatDate(phone.capturedAt),
      computer.capturedAt && formatDate(computer.capturedAt),
    ],
    [
      t.recorded,
      phone.recordedAt && formatDate(phone.recordedAt),
      computer.recordedAt && formatDate(computer.recordedAt),
    ],
    [t.pixels, ratio(phone), ratio(computer)],
    [t.length, seconds(phone.durationMs), seconds(computer.durationMs)],
  ];
  return (
    <table className="facts">
      <thead>
        <tr>
          <th scope="col" />
          <th scope="col">{labels[0]}</th>
          <th scope="col">{labels[1]}</th>
        </tr>
      </thead>
      <tbody>
        {rows
          .filter(([, a, b]) => a || b)
          .map(([label, a, b]) => (
            <tr key={label} className={a === b ? '' : 'different'}>
              <th scope="row">{label}</th>
              <td>{a ?? '–'}</td>
              <td>{b ?? '–'}</td>
            </tr>
          ))}
      </tbody>
    </table>
  );
}

export function FileDetails({ index, width, revision, run, onClose }: FileDetailsProps) {
  const [details, setDetails] = useState<Details | null>(null);
  useEffect(() => {
    let current = true;
    void revision; // Read again after an answer changed the results.
    window.filetwin.getDetails(index).then((result) => {
      if (current) setDetails(result);
    });
    return () => {
      current = false;
    };
  }, [index, revision]);

  if (!details) return null;
  const all = text();
  const t = all.desktop.details;
  const name = details.path.split(/[\\/]/).at(-1) ?? '';
  const { direction } = details;
  const side = all.common.sides[direction === 'b' ? 'b' : 'a'];
  const other = all.common.sides[direction === 'a' ? 'b' : 'a'];
  const labels: [string, string] =
    direction === 'phone' ? [t.phone, t.thisFile] : [t.side(side), t.side(other)];
  const probable = details.result === 'probable';
  const answer = (copy: number, decision: 'same' | 'different' | null) => () =>
    run(() => window.filetwin.decide(index, copy, decision));
  return (
    <section className="details" aria-label={t.region} style={{ width }}>
      <div className="heading">
        <div>
          <h3>
            <Path className="">{name}</Path>
          </h3>
          <span className={`badge ${details.result}`}>{all.common.results[details.result]}</span>
        </div>
        <button type="button" className="plain" onClick={onClose}>
          {all.common.close}
        </button>
      </div>
      <dl>
        <dt>{direction === 'phone' ? t.onPhone : t.onSide(side)}</dt>
        <dd>
          <Path>{details.path}</Path>
          {details.source && (
            <span className="buttons">
              <span className="muted">{details.source.drive}</span>
              {details.source.connected ? (
                <button
                  type="button"
                  className="plain"
                  aria-label={t.showThis}
                  onClick={() => run(() => window.filetwin.showCopy(index, null))}
                >
                  {t.show}
                </button>
              ) : (
                <span className="muted">{t.notConnected}</span>
              )}
            </span>
          )}
        </dd>
        <dt>{t.size}</dt>
        <dd>{formatBytes(details.size)}</dd>
        {details.capturedAt && (
          <>
            <dt>{t.taken}</dt>
            <dd>{formatDate(details.capturedAt)}</dd>
          </>
        )}
        {details.modifiedAt && (
          <>
            <dt>{t.modified}</dt>
            <dd>{formatDate(details.modifiedAt)}</dd>
          </>
        )}
      </dl>
      {details.reason && <p className="notice">{details.reason}.</p>}
      {probable && <p className="notice">{t.notIdentical}</p>}
      {details.files.length > 0 && (
        <>
          <h4>
            {details.result === 'identical'
              ? t.identicalCopies
              : probable
                ? t.otherVersions
                : t.possibleCopies}
          </h4>
          <ul>
            {details.files.map((file, copy) => (
              <li key={file.path}>
                <p>
                  <Path>{file.path}</Path>
                </p>
                <p className="muted">{t.seen(file.drive, formatDate(file.seenAt))}</p>
                {file.probable && (
                  <>
                    <p>{explainClues(file.probable.clues, all)}</p>
                    <Comparison
                      phone={details.facts}
                      computer={file.probable.facts}
                      labels={labels}
                    />
                  </>
                )}
                <div className="buttons">
                  {file.connected ? (
                    <button
                      type="button"
                      className="plain"
                      onClick={() => run(() => window.filetwin.showCopy(index, copy))}
                    >
                      {t.show}
                    </button>
                  ) : (
                    <p className="muted">{t.notConnected}</p>
                  )}
                </div>
                {file.probable &&
                  (file.probable.decision === 'same' ? (
                    <div className="buttons">
                      <p className="success">{t.saidSame}</p>
                      <button type="button" className="plain" onClick={answer(copy, null)}>
                        {t.undo}
                      </button>
                    </div>
                  ) : (
                    <div className="buttons">
                      <button type="button" className="secondary" onClick={answer(copy, 'same')}>
                        {t.same}
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        onClick={answer(copy, 'different')}
                      >
                        {t.notSame}
                      </button>
                    </div>
                  ))}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
