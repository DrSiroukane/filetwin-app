import { useEffect, useState } from 'react';
import type { Details, FileFacts } from '../shared/api';
import { explainClues } from '../shared/reasons';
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
  width && height ? `${width} × ${height}` : undefined;
const seconds = (ms?: number) => (ms ? `${(ms / 1000).toFixed(1)} s` : undefined);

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
  const rows: [string, string | undefined, string | undefined][] = [
    ['Size', formatBytes(phone.size), formatBytes(computer.size)],
    [
      'Taken',
      phone.capturedAt && formatDate(phone.capturedAt),
      computer.capturedAt && formatDate(computer.capturedAt),
    ],
    [
      'Recorded',
      phone.recordedAt && formatDate(phone.recordedAt),
      computer.recordedAt && formatDate(computer.recordedAt),
    ],
    ['Size in pixels', ratio(phone), ratio(computer)],
    ['Length', seconds(phone.durationMs), seconds(computer.durationMs)],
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

const BADGES = {
  identical: 'Identical',
  probable: 'Probably the same',
  'not-found': 'Not found',
  'not-checked': 'Not checked',
} as const;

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
  const name = details.path.split(/[\\/]/).at(-1);
  const { direction } = details;
  const side = direction.toUpperCase();
  const other = direction === 'a' ? 'B' : 'A';
  const labels: [string, string] =
    direction === 'phone' ? ['Phone', 'This file'] : [`Side ${side}`, `Side ${other}`];
  const probable = details.result === 'probable';
  const answer = (copy: number, decision: 'same' | 'different' | null) => () =>
    run(() => window.filetwin.decide(index, copy, decision));
  return (
    <section className="details" aria-label="File details" style={{ width }}>
      <div className="heading">
        <div>
          <h3>{name}</h3>
          <span className={`badge ${details.result}`}>{BADGES[details.result]}</span>
        </div>
        <button type="button" className="plain" onClick={onClose}>
          Close
        </button>
      </div>
      <dl>
        <dt>{direction === 'phone' ? 'On the phone' : `On side ${side}`}</dt>
        <dd>
          {details.path}
          {details.source && (
            <span className="buttons">
              <span className="muted">{details.source.drive}</span>
              {details.source.connected ? (
                <button
                  type="button"
                  className="plain"
                  aria-label="Show this file in Explorer"
                  onClick={() => run(() => window.filetwin.showCopy(index, null))}
                >
                  Show in Explorer
                </button>
              ) : (
                <span className="muted">The drive is not connected.</span>
              )}
            </span>
          )}
        </dd>
        <dt>Size</dt>
        <dd>{formatBytes(details.size)}</dd>
        {details.capturedAt && (
          <>
            <dt>Taken</dt>
            <dd>{formatDate(details.capturedAt)}</dd>
          </>
        )}
        {details.modifiedAt && (
          <>
            <dt>Modified</dt>
            <dd>{formatDate(details.modifiedAt)}</dd>
          </>
        )}
      </dl>
      {details.reason && <p className="notice">{details.reason}.</p>}
      {probable && (
        <p className="notice">
          These are not identical copies. Open them and compare before you rely on them.
        </p>
      )}
      {details.files.length > 0 && (
        <>
          <h4>
            {details.result === 'identical'
              ? 'Identical copies'
              : probable
                ? 'Probably other versions'
                : 'Possible copies'}
          </h4>
          <ul>
            {details.files.map((file, copy) => (
              <li key={file.path}>
                <p className="path">{file.path}</p>
                <p className="muted">
                  {file.drive}, seen {formatDate(file.seenAt)}
                </p>
                {file.probable && (
                  <>
                    <p>{explainClues(file.probable.clues)}</p>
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
                      Show in Explorer
                    </button>
                  ) : (
                    <p className="muted">The drive is not connected.</p>
                  )}
                </div>
                {file.probable &&
                  (file.probable.decision === 'same' ? (
                    <div className="buttons">
                      <p className="success">You said it is the same photo or video.</p>
                      <button type="button" className="plain" onClick={answer(copy, null)}>
                        Undo
                      </button>
                    </div>
                  ) : (
                    <div className="buttons">
                      <button type="button" className="secondary" onClick={answer(copy, 'same')}>
                        Same
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        onClick={answer(copy, 'different')}
                      >
                        Not the same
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
