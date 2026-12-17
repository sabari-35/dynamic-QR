import React, { useMemo, useId } from 'react';
import { generateStyledQrSvg } from '../lib/qrRenderer.js';

export const QrPreview = React.memo(function QrPreview({ value, design, size = 220, className = '' }) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9]/g, '');

  const svgMarkup = useMemo(() => {
    try {
      return generateStyledQrSvg(value, design, size, uid);
    } catch {
      return generateStyledQrSvg('https://dynamicqr.io', design, size, uid);
    }
  }, [value, design, size, uid]);

  return (
    <div
      className={`qr-svg-holder ${className}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 20,
        overflow: 'hidden',
        boxShadow: 'inset 3px 3px 8px rgba(0,0,0,0.06), -4px -4px 12px var(--shadow-light), 4px 4px 12px var(--shadow-dark)',
        background: design?.bgColor || '#ffffff',
        maxWidth: '100%'
      }}
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
});
