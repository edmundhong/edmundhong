import exifr from 'exifr/dist/lite.esm.mjs';

const labels = new Intl.DisplayNames(['en'], { type: 'region' });
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

export function location([name, code, latitude, longitude, region]) {
  const country = labels.of(code);
  return {
    place: name,
    country,
    latitude,
    longitude,
    label: [...new Set([name, region, country].filter(Boolean))].join(', '),
  };
}

export function findCities(cities, text) {
  const prefix = fold(text);
  if (!prefix) return [];
  const matches = [],
    exact = [];
  for (const row of cities) {
    const name = row[5];
    if (name === prefix) exact.push(row);
    else if (matches.length < 10 && name.startsWith(prefix)) matches.push(row);
  }
  return [...exact, ...matches].slice(0, 10).map(location);
}

let locations;
export function cities() {
  if (!locations)
    locations = fetch('/journal-build/places.json')
      .then((r) => r.json())
      .then((rows) => rows.map((row) => [...row, fold(row[0])]))
      .catch((error) => {
        locations = null;
        throw error;
      });
  return locations;
}

export function nearest(rows, latitude, longitude) {
  if (
    !Number.isFinite(latitude) ||
    Math.abs(latitude) > 90 ||
    !Number.isFinite(longitude) ||
    Math.abs(longitude) > 180
  )
    return null;
  // Compare haversines so even remote shots get the nearest label across the date line.
  const rad = Math.PI / 180;
  const factor = Math.cos(latitude * rad);
  let candidate,
    best = Infinity;
  for (const row of rows) {
    const dy = Math.sin(((latitude - row[2]) * rad) / 2);
    if (dy * dy >= best) continue;
    const dx = Math.sin(((longitude - row[3]) * rad) / 2);
    const distance = dy * dy + factor * Math.cos(row[2] * rad) * dx * dx;
    if (distance < best) {
      best = distance;
      candidate = row;
    }
  }
  return candidate ? location(candidate) : null;
}

export function dateString(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export async function suggest(file) {
  const metadata = await exifr.parse(file, { tiff: true, exif: true, gps: true }).catch(() => null);
  const { DateTimeOriginal: date, latitude, longitude } = metadata || {};
  const town =
    Number.isFinite(latitude) && Number.isFinite(longitude)
      ? nearest(await cities(), latitude, longitude)
      : null;
  return {
    date: date instanceof Date && !isNaN(date) ? dateString(date) : '',
    pin: town ? { ...town, latitude, longitude, town } : null,
  };
}

// Encode fresh pixels without EXIF. The pin is saved separately on the postcard.
function jpeg(image, max, quality) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, max / Math.max(image.width, image.height));
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        canvas.width = canvas.height = 0;
        if (blob && blob.size <= 4 * 1024 * 1024) resolve(blob);
        else reject(Error('Try a smaller photo.'));
      },
      'image/jpeg',
      quality,
    ),
  );
}

export async function prepare(file) {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    return { full: await jpeg(image, 2048, 0.85), thumb: await jpeg(image, 320, 0.78) };
  } finally {
    image.close();
  }
}
