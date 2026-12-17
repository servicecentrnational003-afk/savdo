import { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n';

/** Camera barcode reader. The ZXing library is loaded only when the camera is opened. */
export function Scanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const { t } = useT();
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const [manual, setManual] = useState('');
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;

  useEffect(() => {
    let stop: (() => void) | undefined;
    let cancelled = false;
    let last = '';
    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        if (cancelled || !video.current) return;
        const reader = new BrowserMultiFormatReader();
        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: 'environment' } }, video.current,
          result => {
            const code = result?.getText();
            // The same code is read many times a second; act once per code.
            if (code && code !== last) { last = code; onCodeRef.current(code); }
          },
        );
        stop = () => controls.stop();
        if (cancelled) stop();
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => { cancelled = true; stop?.(); };
  }, []);

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={t.scanTitle} onKeyDown={e => e.key === 'Escape' && onClose()}>
      <div className="sheet scanner">
        <h2>{t.scanTitle}</h2>
        {failed ? <p className="error">{t.noCamera}</p> : (
          <div className="viewfinder"><video ref={video} muted playsInline /><span className="laser" /></div>
        )}
        <form className="manual" onSubmit={e => { e.preventDefault(); if (manual.trim()) onCode(manual.trim()); }}>
          <input value={manual} onChange={e => setManual(e.target.value)} inputMode="numeric" placeholder="4780000000000" aria-label={t.barcode} />
          <button className="btn solid">OK</button>
        </form>
        <button className="btn ghost" onClick={onClose}>{t.close}</button>
      </div>
    </div>
  );
}
