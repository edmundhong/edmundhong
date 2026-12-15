export function connect(auth = null, base = '/journal-api') {
  return async function request(path, method = 'GET', data) {
    const headers = {};
    if (auth) {
      // Neon Auth may serve /token from its getSession cache after a reload.
      // Ask for a fresh JWT so a session cookie never doubles as an API token.
      const { data, error } = await auth.token({
        fetchOptions: { headers: { 'X-Force-Fetch': 'true' } },
      });
      if (error || !data?.token) throw Error('Sign in again to continue.');
      headers.Authorization = 'Bearer ' + data.token;
      path += path.includes('?') ? '&studio=1' : '?studio=1';
    }
    const file = data instanceof Blob;
    if (data) headers['Content-Type'] = file ? 'image/jpeg' : 'application/json';
    const response = await fetch(base + path, {
      method,
      headers,
      body: file ? data : JSON.stringify(data),
      credentials: 'omit',
      cache: 'no-store',
    });
    if (!response.ok) {
      const message =
        {
          401: 'Sign in again to continue.',
          403: 'This account does not have studio access.',
          409: 'This postcard changed elsewhere. Reload the studio before editing.',
          413: 'Try a smaller image.',
        }[response.status] || 'Could not complete the request. Try again.';
      throw Object.assign(Error(message), { status: response.status });
    }
    return response.headers.get('Content-Type')?.startsWith('image/')
      ? response.blob()
      : response.json();
  };
}

export async function list(db) {
  const rows = [];
  for (;;) {
    const page = await db('/postcards?offset=' + rows.length);
    rows.push(...page);
    if (page.length < 250) return rows;
  }
}
const paths = (id, key) => [
  '/photos/' + id + '/' + key + '.jpg',
  '/photos/' + id + '/' + key + '-thumb.jpg',
];
export function photo(db, id, key, small = false) {
  return db(paths(id, key)[small ? 1 : 0]);
}

async function cleanup(db, names) {
  let cleaned = true;
  for (const name of names) {
    try {
      await db(name, 'DELETE');
    } catch {
      cleaned = false;
    }
  }
  return cleaned;
}

export async function save(db, previous, fields, images) {
  const id = previous?.id || crypto.randomUUID();
  const uploads = [],
    keys = images.map((image) => image.key || crypto.randomUUID());
  let row,
    writing = false;
  try {
    for (const [i, image] of images.entries()) {
      if (image.key) continue;
      const pair = paths(id, keys[i]);
      for (const [j, blob] of [image.full, image.thumb].entries()) {
        await db(pair[j], 'PUT', blob);
        uploads.push(pair[j]);
      }
    }
    writing = true;
    row = await db('/postcards', previous ? 'PUT' : 'POST', {
      ...fields,
      id,
      revision: previous?.revision,
      photos: keys,
    });
  } catch (error) {
    // A dropped connection after a write can mean the row was already committed.
    if (!writing || [400, 409].includes(error.status)) await cleanup(db, uploads);
    throw error;
  }
  const removed = previous?.photos.filter((key) => !keys.includes(key)) || [];
  return {
    row,
    cleaned: await cleanup(
      db,
      removed.flatMap((key) => paths(id, key)),
    ),
  };
}

export async function remove(db, row) {
  await db('/postcards', 'DELETE', { id: row.id, revision: row.revision });
  return cleanup(
    db,
    row.photos.flatMap((key) => paths(row.id, key)),
  );
}
