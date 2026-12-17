import { useEffect, useId, useState } from 'react';
import { loadingMessageIndex, loadingMessages, LOADING_MESSAGE_INTERVAL_MS } from './loadingMessages';
import './loading.css';

/** Reusable loading screen. The caller controls when it mounts/unmounts. */
export default function LoadingPage() {
  const [messageIndex, setMessageIndex] = useState(0);
  const id = useId().replace(/:/g, '');
  const maskId = `takoyaki-body-${id}`;
  const steamRegions = [
    { x: 233, y: 86, width: 102, height: 98 },
    { x: 466, y: 81, width: 97, height: 92 },
    { x: 529, y: 140, width: 47, height: 49 },
  ];

  const steamPaths = [
    'M 292 90 C 274 106 276 123 289 138 C 303 155 297 170 285 181 C 309 168 312 151 299 134 C 287 117 279 104 292 90 Z',
    'M 392 80 C 411 98 410 115 397 132 C 384 149 384 162 391 172 C 369 158 374 140 386 123 C 398 106 404 94 392 80 Z',
    'M 501 97 C 484 111 485 127 497 142 C 509 158 504 172 493 182 C 515 169 518 154 507 138 C 495 122 489 109 501 97 Z',
  ];

  useEffect(() => {
    const startedAt = Date.now();
    const tick = () => setMessageIndex(loadingMessageIndex(Date.now() - startedAt));
    const interval = window.setInterval(tick, LOADING_MESSAGE_INTERVAL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  return (
    <main className="takoyaki-loading" aria-busy="true" aria-label="正在準備冒險">
      <div className="takoyaki-loading__stage">
        <svg className="takoyaki-loading__art" viewBox="0 0 778 540" width="778" height="540" aria-hidden="true" focusable="false">
          <defs>
            <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="778" height="540">
              <rect width="778" height="540" fill="white" />
              {steamRegions.map((region, index) => <rect key={index} {...region} fill="black" />)}
            </mask>
          </defs>
          <image href="/loading/takoyaki.png" width="778" height="540" mask={`url(#${maskId})`} />
          {steamPaths.map((d, index) => (
            <g key={index} className={`takoyaki-loading__steam takoyaki-loading__steam--${index + 1}`}>
              <path d={d} className="takoyaki-loading__steam-ribbon" />
            </g>
          ))}
        </svg>
        <p className="takoyaki-loading__caption" role="status" aria-live="polite" aria-atomic="true">
          <span>{loadingMessages[messageIndex]}</span>
          <span key={messageIndex} className="takoyaki-loading__dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span>
          <span className="takoyaki-loading__sr-only">…</span>
        </p>
      </div>
    </main>
  );
}
