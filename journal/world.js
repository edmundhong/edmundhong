import { globe } from './globe.js';
import { stampPhoto } from './date-stamp.js';
import { connect, list, photo } from './store.js';

const root = document.getElementById('eh-journal');
const q = (s) => root.querySelector(s);
const map = globe(root);
const db = connect();
const format = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
let index = 0,
  frame = 0,
  rows = [],
  turned = false,
  serial = 0;
const places = new Map();
const pinKey = (r) => [r.latitude, r.longitude].join(',');
const thumbs = q('.thumbs');
const gallery = q('.gallery');

function flip(on) {
  turned = on;
  q('.front').hidden = on;
  q('.reverse').hidden = !on;
  q('.flip').textContent = on ? 'See the photo ↻' : 'Read the story ↻';
  q('.print').setAttribute(
    'aria-label',
    on
      ? 'Show photo. ' + rows[index].story
      : 'Read the story from ' +
          rows[index].place +
          ', ' +
          format.format(new Date(rows[index].taken_on)),
  );
}

q('.flip').onclick = q('.print').onclick = () => {
  flip(!turned);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    q('.print').animate(
      [{ transform: 'perspective(900px) rotateY(-75deg)' }, { transform: 'rotate(3deg)' }],
      { duration: 300, easing: 'ease-out' },
    );
  }
};

let activeURL;
async function showPhoto(n) {
  const request = ++serial;
  const item = rows[index];
  frame = n;
  const img = q('.shot');
  q('.date-stamp').hidden = true;
  img.removeAttribute('src');
  q('.stamp img').removeAttribute('src');
  img.alt = 'Loading photograph…';
  URL.revokeObjectURL(activeURL);
  flip(false);
  Array.from(gallery.children).forEach((btn, i) =>
    btn.setAttribute('aria-pressed', String(i === n)),
  );
  try {
    const file = await photo(db, item.id, item.photos[n]);
    if (request !== serial) return;
    activeURL = URL.createObjectURL(file);
    img.onload = () => {
      if (request !== serial) return;
      img.classList.toggle('portrait', img.naturalWidth < img.naturalHeight);
      stampPhoto(img, item.taken_on);
    };
    img.src = q('.stamp img').src = activeURL;
    img.alt = item.place + ', ' + item.country + ', photograph ' + (frame + 1);
  } catch {
    if (request === serial) img.alt = 'Photo unavailable. Try refreshing the page.';
  }
}

function show(i, instant = false) {
  index = (i + rows.length) % rows.length;
  const row = rows[index];
  const pin = places.get(pinKey(row));
  map.focus(pin, instant);
  q('.place').textContent = row.place;
  q('.country').textContent = row.country;
  q('.from').textContent = 'From ' + row.place;
  q('.story').textContent = row.story;
  q('.number').textContent = [index + 1, rows.length]
    .map((n) => String(n).padStart(2, '0'))
    .join(' / ');
  Array.from(thumbs.children).forEach((btn, n) =>
    btn.setAttribute('aria-pressed', String(n === index)),
  );
  gallery.replaceChildren();
  if (row.photos.length > 1) {
    row.photos.forEach((_, n) => {
      const btn = document.createElement('button');
      btn.setAttribute('aria-label', 'Photo ' + (n + 1) + ' of ' + row.photos.length);
      btn.onclick = () => showPhoto(n);
      gallery.append(btn);
    });
  }
  showPhoto(0);
}

function prepare() {
  q('.empty').hidden = true;
  q('.photos').hidden = q('.film').hidden = false;
  q('.hint').textContent = 'Drag to spin  /  Pick a pin';
  q('.prev').onclick = () => show(index - 1);
  q('.next').onclick = () => show(index + 1);
  q('.prev').disabled = q('.next').disabled = rows.length === 1;
  const lazy = new IntersectionObserver((items) => {
    for (const { target, isIntersecting } of items) {
      if (!isIntersecting) continue;
      lazy.unobserve(target);
      const row = rows[target.dataset.index];
      photo(db, row.id, row.photos[0], true)
        .then((blob) => (target.src = URL.createObjectURL(blob)))
        .catch(() => (target.alt = row.place));
    }
  });
  rows.forEach((row, i) => {
    const key = pinKey(row);
    if (!places.has(key)) {
      const pin = { name: row.place, point: [row.longitude, row.latitude], stories: [] };
      places.set(key, pin);
      map.add(pin, () => {
        const n = pin.stories.indexOf(index);
        show(pin.stories[(n + 1) % pin.stories.length]);
      });
    }
    places.get(key).stories.push(i);
    const button = document.createElement('button');
    button.setAttribute('aria-label', row.place + ' · ' + row.taken_on);
    button.onclick = () => show(i);
    const image = document.createElement('img');
    image.alt = '';
    image.dataset.index = i;
    button.append(image);
    thumbs.append(button);
    lazy.observe(image);
  });
  show(0, true);
}

try {
  rows = await list(db);
  if (rows.length) prepare();
  else q('.empty').textContent = 'The first postcard is still on its way.';
} catch {
  q('.empty').textContent = 'The journal couldn’t load. Please try again later.';
}
