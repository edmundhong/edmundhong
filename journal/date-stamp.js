// Seven-segment camera digits. Keep the date as a calendar string, without timezone conversion.
const segments = [
  'M1 0H5',
  'M5.5 0.7V4.3',
  'M5.5 5.7V9.3',
  'M5 10H1',
  'M0.5 9.3V5.7',
  'M0.5 4.3V0.7',
  'M1 5H5',
];
const digits = [
  '012345',
  '12',
  '01643',
  '01623',
  '5612',
  '05623',
  '056432',
  '012',
  '0123456',
  '012356',
];
const ns = 'http://www.w3.org/2000/svg';

export function stampPhoto(image, date) {
  const stamp = image.parentElement.querySelector('.date-stamp');
  stamp.hidden = true;
  if (!image.naturalWidth || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;

  // Account for the unprinted margins when the whole image fits inside the frame.
  const aspect = image.naturalWidth / image.naturalHeight;
  const fit = getComputedStyle(image).objectFit === 'contain';
  // Both frames use 1.4 even if the postcard is flipped before the photo loads.
  const frameAspect = image.clientHeight ? image.clientWidth / image.clientHeight : 1.4;
  const ratio = fit ? aspect / frameAspect : 1;
  stamp.style.setProperty('--photo-width', Math.min(1, ratio) * 100 + '%');
  stamp.style.setProperty('--photo-height', Math.min(1, 1 / ratio) * 100 + '%');
  stamp.dateTime = date;
  stamp.setAttribute('aria-label', date);
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '-1 -1 75 12');
  svg.setAttribute('aria-hidden', 'true');
  let x = 1;
  for (const digit of date) {
    if (digit === '-') {
      x += 4;
      continue;
    }
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', [...digits[digit]].map((i) => segments[i]).join(''));
    path.setAttribute('transform', 'translate(' + x + ' 0) skewX(-6)');
    svg.append(path);
    x += 8.25;
  }
  stamp.replaceChildren(svg);
  stamp.hidden = false;
}
