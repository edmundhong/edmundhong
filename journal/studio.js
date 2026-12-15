import { createAuthClient } from '@neon/auth';
import { stampPhoto } from './date-stamp.js';
import { connect, list, photo, save, remove } from './store.js';
import { prepare, suggest, cities, dateString, findCities } from './photos.js';
import { draft } from './draft.js';

const $ = (id) => document.getElementById(id);
const auth = createAuthClient(location.origin + '/api/studio-auth');
const db = connect(auth);
let owner,
  rows = [],
  active = null,
  images = [],
  locationChoice = null,
  selected = 0;
let local = null,
  pending,
  busy = false,
  previewURL,
  currentView = 0,
  loadingPhoto = 0;
const urls = new Set();
const status = (message) => ($('status').textContent = message);
const feedback = (message) => ($('feedback').textContent = message);
function clearImages() {
  currentView++;
  loadingPhoto++;
  for (const url of urls) URL.revokeObjectURL(url);
  urls.clear();
  URL.revokeObjectURL(previewURL);
}
function setBusy(value) {
  busy = value;
  $('editor').querySelector('fieldset').disabled = value;
  $('logout').disabled = $('back').disabled = value;
}
function login(message = '') {
  $('editor').hidden = $('library').hidden = $('logout').hidden = true;
  $('login').hidden = false;
  status(message);
}
async function authorise() {
  try {
    owner = (await db('/owner')).id;
  } catch (error) {
    if (error.status === 401 || error.status === 403) await auth.signOut();
    return login(error.message);
  }
  $('login').reset();
  $('login').hidden = true;
  $('logout').hidden = false;
  await library();
}

$('login').onsubmit = async (e) => {
  e.preventDefault();
  const btn = $('login').querySelector('button');
  btn.disabled = true;
  status('Signing in…');
  try {
    const { error } = await auth.signIn.email(Object.fromEntries(new FormData($('login'))));
    if (error) return login('Sign-in failed. Check your email and password.');
    await authorise();
  } catch {
    status('Could not reach the studio. Please try again.');
  } finally {
    btn.disabled = false;
  }
};

$('logout').onclick = async () => {
  if (busy || (local && !confirm('Sign out and clear unsaved changes on this device?'))) return;
  clearTimeout(pending);
  local = null;
  await draft(owner, null).catch(() => {});
  const { error } = await auth.signOut();
  if (error) return status('Could not sign out. Check your connection and try again.');
  window.location.reload();
};

function thumbnail(img, image, id) {
  const view = currentView;
  const result = image.thumb ? Promise.resolve(image.thumb) : photo(db, id, image.key, true);
  result
    .then((blob) => {
      if (view !== currentView || !img.isConnected) return;
      img.src = URL.createObjectURL(blob);
      urls.add(img.src);
    })
    .catch(() => (img.alt = 'Photo unavailable'));
}
async function library(message = '') {
  clearImages();
  $('editor').hidden = true;
  $('library').hidden = false;
  $('cards').replaceChildren();
  $('resume').hidden = true;
  $('new').disabled = true;
  status('Loading…');
  try {
    rows = await list(db);
    local = await draft(owner).catch(() => null);
    $('resume').hidden = !local;
    for (const row of rows) {
      const btn = document.createElement('button'),
        img = new Image(),
        label = document.createElement('small');
      label.textContent = (row.published ? 'Published' : 'Draft') + ' · ' + row.taken_on;
      img.alt = '';
      thumbnail(img, { key: row.photos[0] }, row.id);
      btn.append(img, label, row.place);
      btn.onclick = () => openEditor(row);
      $('cards').append(btn);
    }
    status(message || (rows.length ? '' : 'Start your journal with a photo and a few lines.'));
    $('new').disabled = false;
  } catch {
    status('Could not load your postcards. Refresh to try again.');
  }
}

function snapshot() {
  return {
    active,
    images,
    locationChoice,
    story: $('story').value,
    place: $('place').value,
    date: $('date').value,
  };
}
async function storeDraft() {
  clearTimeout(pending);
  try {
    await draft(owner, local);
    $('draft').textContent = 'Changes saved on this device';
  } catch {
    $('draft').textContent = 'Device autosave unavailable. Save before leaving.';
  }
}
function changed() {
  local = snapshot();
  clearTimeout(pending);
  pending = setTimeout(storeDraft, 400);
  $('draft').textContent = 'Saving on this device…';
  previewText();
}
function previewText() {
  $('caption').textContent = $('place').value || 'Somewhere';
  $('country').textContent = locationChoice?.country || '';
  $('note').textContent = $('story').value;
}
async function previewPhoto() {
  const request = ++loadingPhoto;
  const image = images[selected];
  const cover = $('cover');
  document.querySelector('.date-stamp').hidden = true;
  cover.hidden = true;
  URL.revokeObjectURL(previewURL);
  $('placeholder').hidden = false;
  $('placeholder').textContent = image ? 'Loading…' : 'Your photo here';
  if (!image) return;
  try {
    const blob = image.full || (await photo(db, active.id, image.key));
    if (request !== loadingPhoto) return;
    cover.onload = () => {
      if (request === loadingPhoto) stampPhoto(cover, $('date').value);
    };
    cover.src = previewURL = URL.createObjectURL(blob);
    cover.hidden = false;
    $('placeholder').hidden = true;
  } catch {
    $('placeholder').textContent = 'Could not load photo.';
  }
}
function button(text, action) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = text;
  btn.onclick = action;
  return btn;
}
function renderPhotos() {
  const photos = $('photos');
  photos.querySelectorAll('img').forEach((img) => {
    URL.revokeObjectURL(img.src);
    urls.delete(img.src);
  });
  photos.replaceChildren();
  images.forEach((image, index) => {
    const div = document.createElement('div'),
      img = new Image();
    img.alt = 'Preview photo ' + (index + 1);
    thumbnail(img, image, active?.id);
    const pick = button('', () => {
      selected = index;
      Array.from(photos.children).forEach((el, n) =>
        el.firstChild.setAttribute('aria-pressed', String(n === index)),
      );
      previewPhoto();
    });
    pick.setAttribute('aria-pressed', String(index === selected));
    pick.append(img);
    const cover = button(index ? 'Cover' : '✓ Cover', () => {
      images.unshift(...images.splice(index, 1));
      selected = 0;
      renderPhotos();
      changed();
    });
    cover.disabled = !index;
    const drop = button('Remove', () => {
      if (image.pinSource && locationChoice?.town) {
        if ($('place').value === locationChoice.place) $('place').value = '';
        $('search').value = '';
        $('suggestion').replaceChildren();
        locationChoice = null;
      }
      images.splice(index, 1);
      selected = 0;
      renderPhotos();
      changed();
    });
    div.append(pick, cover, drop);
    photos.append(div);
  });
  previewPhoto();
}
function choose(pin, title = pin.place) {
  locationChoice = pin;
  $('search').value = pin.label;
  $('place').value = title;
  $('matches').replaceChildren();
  const hint = $('suggestion');
  const coords = pin.latitude.toFixed(6) + ', ' + pin.longitude.toFixed(6);
  if (pin.town) {
    hint.textContent = 'Publishing shares the photo’s GPS location (' + coords + '). ';
    hint.append(
      button('Use town centre', () => {
        choose(pin.town, $('place').value);
        changed();
      }),
    );
  } else {
    hint.textContent = (pin.saved ? 'Saved pin' : 'Town centre') + ' (' + coords + ')';
  }
}

async function openEditor(row, restore = false) {
  if (local && !restore) {
    if (!confirm('Discard the unsaved edit on this device and start another?')) return;
    await draft(owner, null).catch(() => {});
    local = null;
  }
  clearImages();
  status('');
  feedback('');
  $('library').hidden = true;
  $('editor').hidden = false;
  $('editor').reset();
  active = row;
  images = restore ? local.images : row?.photos.map((key) => ({ key })) || [];
  selected = 0;
  locationChoice = null;
  $('suggestion').textContent = $('draft').textContent = '';
  $('matches').replaceChildren();
  if (restore && local.locationChoice) choose(local.locationChoice);
  else if (!restore && row)
    choose({
      place: row.place,
      country: row.country,
      latitude: row.latitude,
      longitude: row.longitude,
      label: row.place + ', ' + row.country,
      saved: true,
    });
  $('date').value = restore ? local.date : row?.taken_on || dateString(new Date());
  $('place').value = restore ? local.place : row?.place || '';
  $('story').value = restore ? local.story : row?.story || '';
  $('title').textContent = row ? 'Edit postcard' : 'New postcard';
  $('delete').hidden = !row;
  $('publish').textContent = row?.published ? 'Update live →' : 'Publish →';
  $('save').textContent = row?.published ? 'Unpublish' : 'Save draft';
  previewText();
  renderPhotos();
  window.scrollTo(0, 0);
  cities().catch(() => feedback('The place list could not load. Check your connection.'));
}

$('new').onclick = () => openEditor(null);
$('resume').onclick = () => openEditor(local.active, true);
$('back').onclick = async () => {
  if (local) await storeDraft();
  await library();
};
for (const id of ['story', 'date', 'place']) $(id).oninput = changed;
$('date').addEventListener('input', () => {
  if (!$('cover').hidden) stampPhoto($('cover'), $('date').value);
});
$('search').oninput = async () => {
  const term = $('search').value;
  $('matches').replaceChildren();
  locationChoice = null;
  $('suggestion').textContent = '';
  changed();
  try {
    const all = await cities();
    if ($('search').value !== term || !term.trim()) return;
    const matches = findCities(all, term);
    for (const city of matches) {
      $('matches').append(
        button(city.label, () => {
          choose(city);
          changed();
        }),
      );
    }
    if (!matches.length)
      $('suggestion').textContent = 'Try the nearest town and customise the postcard title.';
  } catch {
    feedback('Could not load places. Try again.');
  }
};

$('upload').onchange = async () => {
  const files = Array.from($('upload').files);
  $('upload').value = '';
  if (!files.length) return;
  if (images.length + files.length > 12) return feedback('Choose up to 12 photos per postcard.');
  setBusy(true);
  let skipped = 0;
  try {
    for (const [index, file] of files.entries()) {
      $('draft').textContent = 'Preparing photo ' + (index + 1) + ' of ' + files.length + '…';
      try {
        const image = await prepare(file);
        if (!images.length && !active) {
          const hint = await suggest(file).catch(() => null);
          if (!locationChoice && hint?.pin) {
            image.pinSource = true;
            choose(hint.pin);
          }
          if (hint?.date && $('date').value === dateString(new Date())) $('date').value = hint.date;
        }
        images.push(image);
      } catch {
        skipped++;
      }
    }
    renderPhotos();
    changed();
    feedback(skipped ? skipped + ' photo(s) could not be processed. Try JPEG, PNG or WebP.' : '');
  } finally {
    setBusy(false);
  }
};

async function commit(action) {
  if (busy) return;
  setBusy(true);
  clearTimeout(pending);
  feedback('Saving…');
  try {
    if ((await db('/owner')).id !== owner)
      throw Error('Your studio session has expired. Sign in again.');
    const cleaned = await action();
    local = null;
    await draft(owner, null).catch(() => {});
    await library(
      cleaned ? 'Changes saved.' : 'Changes saved. Some unused private files could not be removed.',
    );
    window.scrollTo(0, 0);
  } catch (error) {
    feedback(error.message || 'Could not save. Try again.');
    if (local) await storeDraft();
  } finally {
    setBusy(false);
  }
}

// Enter in the search or title field must not publish the postcard.
$('editor').onkeydown = (e) => {
  if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'file')
    e.preventDefault();
};
$('editor').onsubmit = (e) => {
  e.preventDefault();
  if (!e.submitter || busy) return;
  const published = e.submitter === $('publish');
  if (!images.length) return feedback('Choose at least one photo.');
  if (!locationChoice) return feedback('Select a town from the place suggestions.');
  const { country, latitude, longitude } = locationChoice;
  const place = $('place').value.trim(),
    story = $('story').value.trim();
  if (!place) return feedback('Enter a postcard title.');
  if (published && !story) return feedback('Add a story before publishing.');
  if (
    active?.published &&
    !published &&
    !confirm('Remove this postcard from the globe and save it as a draft?')
  )
    return;
  const fields = {
    place,
    country,
    latitude,
    longitude,
    story,
    taken_on: $('date').value,
    published,
  };
  commit(async () => (await save(db, active, fields, images)).cleaned);
};
$('delete').onclick = () => {
  if (active && confirm('Permanently delete this postcard and its photos?'))
    commit(() => remove(db, active));
};
window.addEventListener('pagehide', () => {
  if (local && !busy) storeDraft();
});

const recovery = $('recovery');
const email = $('recovery-email');
$('open-recovery').onclick = () => {
  email.value = $('login').elements.email.value;
  $('login').hidden = true;
  recovery.hidden = false;
  $('verify').hidden = $('verify').disabled = true;
  $('send-code').hidden = false;
  status('Enter your editor email to receive a one-time code.');
  email.focus();
};
$('cancel-reset').onclick = () => {
  recovery.reset();
  recovery.hidden = true;
  login();
};
recovery.onsubmit = async (event) => {
  event.preventDefault();
  const codeStep = !$('verify').hidden;
  const button = codeStep ? $('save-password') : $('send-code');
  button.disabled = true;
  try {
    if (!codeStep) {
      const { error } = await auth.emailOtp.requestPasswordReset({ email: email.value.trim() });
      if (error) return status('Could not request a code. Try again later.');
      $('verify').hidden = $('verify').disabled = false;
      $('send-code').hidden = true;
      status('If this is the editor address, check your email for the code.');
      $('otp').focus();
    } else {
      const { error } = await auth.emailOtp.resetPassword({
        email: email.value.trim(),
        otp: $('otp').value.trim(),
        password: $('new-password').value,
      });
      if (error) return status('Could not set the password. Check your code or request a new one.');
      $('login').elements.email.value = email.value.trim();
      recovery.reset();
      recovery.hidden = true;
      login('Password saved. Sign in with your new password.');
    }
  } catch {
    status('Could not reach the Studio. Please try again.');
  } finally {
    button.disabled = false;
  }
};
try {
  const { data, error } = await auth.getSession();
  if (error) throw error;
  if (data?.user) await authorise();
  else login();
} catch {
  login('Could not open your session. Please sign in again.');
}
