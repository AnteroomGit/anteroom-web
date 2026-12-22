'use client';

import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

// Runs before the browser paints, so the box is the right height the moment
// text appears in it. On the server there is nothing to measure.
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

// A text box that is always tall enough for what is in it, so nothing hides
// behind a small scrollbar. `rows` is the least it will ever show.
//
// Use it like a plain <textarea> with value and onChange. It follows the text
// as it is typed, and fits again when the box changes width (a phone turned
// sideways, a window dragged) and once the fonts have loaded, because both
// change where the lines wrap.
export default function AutoTextarea({ rows = 3, value, className = '', ...rest }) {
  const ref = useRef(null);

  const fit = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    // Back to the natural height first, so the box can shrink as well as grow.
    el.style.height = 'auto';
    // A box that is not on screen yet (inside something closed) measures as
    // zero. Leave it to `rows` until it is shown.
    if (!el.clientWidth) return;
    // scrollHeight leaves the border out, and the box is sized with it in.
    const border = el.offsetHeight - el.clientHeight;
    el.style.height = `${el.scrollHeight + border}px`;
  }, []);

  useBeforePaint(fit, [fit, value]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    let lastWidth = el.clientWidth;
    const watcher = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => {
          // Only a change of width matters. Our own height changes come back
          // through here too, and must not set off another fit.
          if (el.clientWidth !== lastWidth) {
            lastWidth = el.clientWidth;
            fit();
          }
        });
    if (watcher) watcher.observe(el);
    else window.addEventListener('resize', fit);

    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    if (fonts) {
      fonts.ready.then(fit);
      fonts.addEventListener?.('loadingdone', fit);
    }

    return () => {
      if (watcher) watcher.disconnect();
      else window.removeEventListener('resize', fit);
      fonts?.removeEventListener?.('loadingdone', fit);
    };
  }, [fit]);

  return (
    <textarea
      ref={ref} rows={rows} value={value}
      className={`ar-textarea ar-textarea-auto${className ? ` ${className}` : ''}`}
      {...rest}
    />
  );
}
