const uuid = '[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}';
const validId = new RegExp('^' + uuid + '$');
const fileRoute = new RegExp('^/photos/(' + uuid + ')/(' + uuid + ')(-thumb)?\\.jpg$');
const json = (data, status = 200) => Response.json(data, { status });
const deny = (code = 403) => json({ error: 'Unavailable' }, code);
const columns =
  'id, place, country, latitude, longitude, taken_on::text, story, photos, published, revision';
const maxPhoto = 5 * 1024 * 1024;

async function route(req, { query, object, verify }) {
  const { pathname, searchParams } = new URL(req.url);
  const method = req.method;
  // Only these two reads are public. Even signed-in visitors get published content here.
  const photo = pathname.match(fileRoute);
  const publicRead =
    method === 'GET' && !searchParams.has('studio') && (pathname === '/postcards' || photo);
  if (!publicRead) {
    const id = await verify(req.headers.get('authorization'));
    if (!id || !validId.test(id)) return deny(401);
    const editors = await query('select user_id from public.journal_editor where user_id=$1', [id]);
    if (!editors.length) return deny();
    if (pathname === '/owner' && method === 'GET') return json({ id });
  }
  if (photo) {
    const [path, id, key] = photo;
    const name = path.slice('/photos/'.length);
    if (method === 'GET') {
      if (
        publicRead &&
        !(
          await query(
            'select 1 from public.postcards where published and id=$1 and $2::uuid=any(photos)',
            [id, key],
          )
        ).length
      )
        return deny(404);
      const file = await object(name, 'GET');
      if (!file.ok) return deny(file.status === 404 ? 404 : 502);
      return new Response(file.body, { headers: { 'Content-Type': 'image/jpeg' } });
    }
    if (method === 'PUT') {
      if (
        req.headers.get('Content-Type') !== 'image/jpeg' ||
        Number(req.headers.get('content-length')) > maxPhoto
      )
        return deny(413);
      const bytes = new Uint8Array(await req.arrayBuffer());
      if (bytes.length > maxPhoto || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255)
        return deny(400);
      if (
        (
          await query('select 1 from public.postcards where id=$1 and $2::uuid=any(photos)', [
            id,
            key,
          ])
        ).length
      )
        return deny(409);
      return (await object(name, method, bytes)).ok ? json(true) : deny(502);
    }
    if (method === 'DELETE') {
      if (
        (
          await query('select 1 from public.postcards where id=$1 and $2::uuid=any(photos)', [
            id,
            key,
          ])
        ).length
      )
        return deny(409);
      const result = await object(name, method);
      return result.ok || result.status === 404 ? json(true) : deny(502);
    }
  }
  if (pathname !== '/postcards') return deny(404);
  if (method === 'GET') {
    const offset = Number(searchParams.get('offset') || 0);
    if (!Number.isSafeInteger(offset) || offset < 0) return deny(400);
    return json(
      await query(
        'select ' +
          columns +
          ' from public.postcards ' +
          (publicRead ? 'where published ' : '') +
          'order by taken_on desc, created_at desc, id limit 250 offset $1',
        [offset],
      ),
    );
  }
  if (!['PUT', 'POST', 'DELETE'].includes(method)) return deny(405);
  const { id, revision, place, country, latitude, longitude, taken_on, story, photos, published } =
    await req.json();
  if (!validId.test(id) || (method !== 'POST' && !validId.test(revision))) return deny(400);
  let rows;
  if (method === 'DELETE') {
    rows = await query('delete from public.postcards where id=$1 and revision=$2 returning id', [
      id,
      revision,
    ]);
  } else {
    if (
      !Array.isArray(photos) ||
      !photos.length ||
      photos.length > 12 ||
      photos.some((k) => !validId.test(k)) ||
      new Set(photos).size !== photos.length ||
      typeof published !== 'boolean'
    )
      return deny(400);
    const values = [id, place, country, latitude, longitude, taken_on, story, photos, published];
    rows =
      method === 'POST'
        ? await query(
            'insert into public.postcards (id,place,country,latitude,longitude,taken_on,story,photos,published) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning ' +
              columns,
            values,
          )
        : await query(
            'update public.postcards set place=$2,country=$3,latitude=$4,longitude=$5,taken_on=$6,story=$7,photos=$8,published=$9,revision=gen_random_uuid() where id=$1 and revision=$10 returning ' +
              columns,
            [...values, revision],
          );
  }
  return rows.length === 1 ? json(rows[0]) : deny(409);
}

export function handler(deps) {
  return async (request) => {
    let response;
    try {
      response = await route(request, deps);
    } catch (error) {
      const invalid = error instanceof SyntaxError || /^(22|23)/.test(error.code);
      if (!invalid) console.error('Journal request failed', error.code || error.name);
      response = deny(invalid ? 400 : 503);
    }
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    return response;
  };
}
