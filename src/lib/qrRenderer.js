import QRCode from 'qrcode';

export function buildPayloadString(type, meta = {}, fallbackUrl = '') {
  switch (type) {
    case 'wifi': {
      const ssid = (meta.ssid || '').replace(/([\\;,:"])/g, '\\$1');
      const pass = (meta.password || '').replace(/([\\;,:"])/g, '\\$1');
      const enc = meta.encryption || 'WPA';
      const hidden = meta.hidden ? 'H:true;' : '';
      return `WIFI:T:${enc};S:${ssid};P:${pass};${hidden};`;
    }
    case 'upi': {
      const pa = encodeURIComponent(meta.upiId || 'merchant@upi');
      const pn = encodeURIComponent(meta.payeeName || 'DynamicQR');
      const am = meta.amount ? `&am=${encodeURIComponent(meta.amount)}` : '';
      const tn = meta.note ? `&tn=${encodeURIComponent(meta.note)}` : '';
      return `upi://pay?pa=${pa}&pn=${pn}${am}&cu=INR${tn}`;
    }
    case 'vcard': {
      const fullName = meta.fullName || 'Contact';
      const org = meta.org || '';
      const title = meta.jobTitle || '';
      const phone = meta.phone || '';
      const email = meta.email || '';
      const web = meta.website || '';
      return [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${fullName}`,
        org ? `ORG:${org}` : '',
        title ? `TITLE:${title}` : '',
        phone ? `TEL;TYPE=CELL:${phone}` : '',
        email ? `EMAIL:${email}` : '',
        web ? `URL:${web}` : '',
        'END:VCARD'
      ]
        .filter(Boolean)
        .join('\n');
    }
    case 'whatsapp': {
      const num = String(meta.phone || '').replace(/[^\d]/g, '');
      const msg = encodeURIComponent(meta.message || 'Hello!');
      return `https://wa.me/${num}?text=${msg}`;
    }
    case 'event': {
      const summary = meta.summary || 'DynamicQR Event';
      const location = meta.location || '';
      const start = (meta.start || '20261220T100000Z').replace(/[-:]/g, '');
      const end = (meta.end || '20261220T120000Z').replace(/[-:]/g, '');
      return [
        'BEGIN:VEVENT',
        `SUMMARY:${summary}`,
        location ? `LOCATION:${location}` : '',
        `DTSTART:${start}`,
        `DTEND:${end}`,
        'END:VEVENT'
      ]
        .filter(Boolean)
        .join('\n');
    }
    default:
      return fallbackUrl || 'https://example.com';
  }
}

function isFinderModule(r, c, size) {
  const inTopLeft = r < 7 && c < 7;
  const inTopRight = r < 7 && c >= size - 7;
  const inBottomLeft = r >= size - 7 && c < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

function renderFinderEye(x, y, modSize, eyeStyle, eyeColor, bgColor) {
  const outer = modSize * 7;
  const innerOffset = modSize * 2;
  const innerSize = modSize * 3;
  const ringCutOffset = modSize;
  const ringCutSize = modSize * 5;

  if (eyeStyle === 'circle') {
    const cx = x + outer / 2;
    const cy = y + outer / 2;
    return `
      <circle cx="${cx}" cy="${cy}" r="${outer / 2}" fill="${eyeColor}" />
      <circle cx="${cx}" cy="${cy}" r="${ringCutSize / 2}" fill="${bgColor}" />
      <circle cx="${cx}" cy="${cy}" r="${innerSize / 2}" fill="${eyeColor}" />
    `;
  }

  if (eyeStyle === 'leaf') {
    const rOuter = modSize * 2.2;
    const rInner = modSize * 1.1;
    return `
      <path d="M ${x + rOuter} ${y} H ${x + outer} V ${y + outer - rOuter} Q ${x + outer} ${y + outer} ${x + outer - rOuter} ${y + outer} H ${x} V ${y + rOuter} Q ${x} ${y} ${x + rOuter} ${y} Z" fill="${eyeColor}" />
      <rect x="${x + ringCutOffset}" y="${y + ringCutOffset}" width="${ringCutSize}" height="${ringCutSize}" rx="${modSize * 1.2}" fill="${bgColor}" />
      <path d="M ${x + innerOffset + rInner} ${y + innerOffset} H ${x + innerOffset + innerSize} V ${y + innerOffset + innerSize - rInner} Q ${x + innerOffset + innerSize} ${y + innerOffset + innerSize} ${x + innerOffset + innerSize - rInner} ${y + innerOffset + innerSize} H ${x + innerOffset} V ${y + innerOffset + rInner} Q ${x + innerOffset} ${y + innerOffset} ${x + innerOffset + rInner} ${y + innerOffset} Z" fill="${eyeColor}" />
    `;
  }

  const rxOuter = eyeStyle === 'rounded' ? modSize * 1.8 : 0;
  const rxCut = eyeStyle === 'rounded' ? modSize * 1.2 : 0;
  const rxInner = eyeStyle === 'rounded' ? modSize * 0.9 : 0;

  return `
    <rect x="${x}" y="${y}" width="${outer}" height="${outer}" rx="${rxOuter}" fill="${eyeColor}" />
    <rect x="${x + ringCutOffset}" y="${y + ringCutOffset}" width="${ringCutSize}" height="${ringCutSize}" rx="${rxCut}" fill="${bgColor}" />
    <rect x="${x + innerOffset}" y="${y + innerOffset}" width="${innerSize}" height="${innerSize}" rx="${rxInner}" fill="${eyeColor}" />
  `;
}

let svgUidCounter = 0;

/**
 * Generates an ultra-crisp, custom-styled SVG string synchronously (~0.2ms) with unique gradient IDs.
 */
export function generateStyledQrSvg(value, design = {}, sizePx = 280, uidSuffix = '') {
  const text = String(value || 'https://dynamicqr.io');
  const ecl = design.ecl || (design.logoDataUrl || design.logoEmoji ? 'H' : 'M');
  const qr = QRCode.create(text, { errorCorrectionLevel: ecl });
  const modules = qr.modules;
  const count = modules.size;
  const quiet = 2;
  const totalModules = count + quiet * 2;
  const modSize = sizePx / totalModules;

  const fgColor = design.fgColor || '#1e293b';
  const bgColor = design.bgColor || '#ffffff';
  const useGradient = Boolean(design.useGradient);
  const gradientEnd = design.gradientEnd || '#ff7417';
  const dotStyle = design.dotStyle || 'rounded';
  const eyeStyle = design.eyeStyle || 'rounded';
  const eyeColor = design.eyeColor || (useGradient ? gradientEnd : fgColor);
  const logoEmoji = design.logoEmoji || '';
  const logoDataUrl = design.logoDataUrl || '';
  const hasLogo = Boolean(logoDataUrl || logoEmoji);

  const gradId = `dqrGrad_${uidSuffix || (++svgUidCounter)}`;
  const fillRef = useGradient ? `url(#${gradId})` : fgColor;

  const logoRadiusModules = hasLogo ? count * 0.145 : 0;
  const centerIdx = (count - 1) / 2;

  let shapes = '';
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (!modules.get(r, c)) continue;
      if (isFinderModule(r, c, count)) continue;

      if (hasLogo) {
        const dist = Math.hypot(r - centerIdx, c - centerIdx);
        if (dist < logoRadiusModules) continue;
      }

      const x = (c + quiet) * modSize;
      const y = (r + quiet) * modSize;

      if (dotStyle === 'dots') {
        shapes += `<circle cx="${(x + modSize / 2).toFixed(2)}" cy="${(y + modSize / 2).toFixed(2)}" r="${(modSize * 0.43).toFixed(2)}" />`;
      } else if (dotStyle === 'diamond') {
        const cx = x + modSize / 2;
        const cy = y + modSize / 2;
        const d = modSize * 0.48;
        shapes += `<polygon points="${cx.toFixed(2)},${(cy - d).toFixed(2)} ${(cx + d).toFixed(2)},${cy.toFixed(2)} ${cx.toFixed(2)},${(cy + d).toFixed(2)} ${(cx - d).toFixed(2)},${cy.toFixed(2)}" />`;
      } else if (dotStyle === 'classy') {
        const pad = modSize * 0.06;
        const w = modSize - pad * 2;
        const rx = modSize * 0.36;
        shapes += `<rect x="${(x + pad).toFixed(2)}" y="${(y + pad).toFixed(2)}" width="${w.toFixed(2)}" height="${w.toFixed(2)}" rx="${rx.toFixed(2)}" />`;
      } else if (dotStyle === 'rounded') {
        const pad = modSize * 0.04;
        const w = modSize - pad * 2;
        const rx = modSize * 0.28;
        shapes += `<rect x="${(x + pad).toFixed(2)}" y="${(y + pad).toFixed(2)}" width="${w.toFixed(2)}" height="${w.toFixed(2)}" rx="${rx.toFixed(2)}" />`;
      } else {
        shapes += `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(modSize + 0.18).toFixed(2)}" height="${(modSize + 0.18).toFixed(2)}" />`;
      }
    }
  }

  const eyeTL = renderFinderEye(quiet * modSize, quiet * modSize, modSize, eyeStyle, eyeColor, bgColor);
  const eyeTR = renderFinderEye((quiet + count - 7) * modSize, quiet * modSize, modSize, eyeStyle, eyeColor, bgColor);
  const eyeBL = renderFinderEye(quiet * modSize, (quiet + count - 7) * modSize, modSize, eyeStyle, eyeColor, bgColor);

  let logoMarkup = '';
  if (hasLogo) {
    const boxSize = sizePx * 0.22;
    const bx = (sizePx - boxSize) / 2;
    const by = (sizePx - boxSize) / 2;
    if (logoDataUrl) {
      logoMarkup = `
        <rect x="${bx - 4}" y="${by - 4}" width="${boxSize + 8}" height="${boxSize + 8}" rx="14" fill="${bgColor}" />
        <image href="${logoDataUrl}" x="${bx}" y="${by}" width="${boxSize}" height="${boxSize}" preserveAspectRatio="xMidYMid slice" />
      `;
    } else if (logoEmoji) {
      logoMarkup = `
        <rect x="${bx - 2}" y="${by - 2}" width="${boxSize + 4}" height="${boxSize + 4}" rx="14" fill="${bgColor}" stroke="${eyeColor}" stroke-width="2" stroke-opacity="0.2" />
        <text x="${sizePx / 2}" y="${sizePx / 2}" text-anchor="middle" dominant-baseline="central" font-size="${Math.round(boxSize * 0.62)}">${logoEmoji}</text>
      `;
    }
  }

  const frameText = String(design.frameText || '').trim();
  const frameColor = design.frameColor || '#ff7417';
  const totalHeight = frameText ? sizePx + 42 : sizePx;

  const frameMarkup = frameText
    ? `
      <rect x="12" y="${sizePx - 2}" width="${sizePx - 24}" height="34" rx="12" fill="${frameColor}" />
      <text x="${sizePx / 2}" y="${sizePx + 15}" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-family="Plus Jakarta Sans, sans-serif" font-weight="800" font-size="13" letter-spacing="1.2">${escapeXml(frameText)}</text>
    `
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sizePx} ${totalHeight}" width="${sizePx}" height="${totalHeight}">
    ${useGradient ? `<defs><linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${fgColor}"/><stop offset="100%" stop-color="${gradientEnd}"/></linearGradient></defs>` : ''}
    <rect width="${sizePx}" height="${totalHeight}" rx="20" fill="${bgColor}" />
    <g fill="${fillRef}">${shapes}</g>
    ${eyeTL}${eyeTR}${eyeBL}
    ${logoMarkup}
    ${frameMarkup}
  </svg>`;
}

function escapeXml(str) {
  return str.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
}

export async function compressLogoFile(file, maxDim = 160) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png', 0.9));
      };
      img.onerror = reject;
      img.src = String(reader.result || '');
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function downloadSvg(svgString, filename = 'dynamic-qr.svg') {
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  triggerBlobDownload(blob, filename);
}

export async function svgToRasterBlob(svgString, scale = 4, mime = 'image/png') {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Export failed'))), mime, 0.96);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

export async function downloadPng(svgString, filename = 'dynamic-qr.png', scale = 4) {
  const blob = await svgToRasterBlob(svgString, scale, 'image/png');
  triggerBlobDownload(blob, filename);
}

export async function copyQrPngToClipboard(svgString) {
  const blob = await svgToRasterBlob(svgString, 3, 'image/png');
  if (navigator.clipboard && window.ClipboardItem) {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  }
  return false;
}

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
