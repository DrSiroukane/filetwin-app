import { useEffect, useState } from 'react';
import type { Details } from '../shared/api';
import { formatBytes, formatDate } from './text';

interface FileDetailsProps {
  index: number;
  run: (action: () => Promise<unknown>) => void;
  onClose: () => void;
}

export function FileDetails({ index, run, onClose }: FileDetailsProps) {
  const [details, setDetails] = useState<Details | null>(null);
  useEffect(() => {
    let current = true;
    window.filetwin.getDetails(index).then((result) => {
      if (current) setDetails(result);
    });
    return () => {
      current = false;
    };
  }, [index]);

  if (!details) return null;
  const name = details.path.split('/').at(-1);
  return (
    <section className="details" aria-label="File details">
      <div className="heading">
        <h3>{name}</h3>
        <button type="button" className="plain" onClick={onClose}>
          Close
        </button>
      </div>
      <dl>
        <dt>On the phone</dt>
        <dd>{details.path}</dd>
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
      {details.files.length > 0 && (
        <>
          <h4>{details.result === 'identical' ? 'Identical copies' : 'Possible copies'}</h4>
          <ul>
            {details.files.map((file, copy) => (
              <li key={file.path}>
                <p className="path">{file.path}</p>
                <p className="muted">
                  {file.drive}, seen {formatDate(file.seenAt)}
                </p>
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
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
