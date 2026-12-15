import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearest, findCities, dateString, suggest } from '../journal/photos.js';

const cities = [
  ['Malé', 'MV', 4.175, 73.509, '', 'male'],
  ['Kuala Lumpur', 'MY', 3.14, 101.68, '', 'kuala lumpur'],
];
test('EXIF supplies the exact pin and the nearest town supplies the label and fallback', async (t) => {
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json(cities.map((row) => row.slice(0, 5))),
  );
  // JPEG APP1 with a GPS directory for 3°08′31″ N, 101°41′05″ E.
  const jpeg = Buffer.from(
    `ffd8 ffe1 0088 457869660000
     49492a0008000000 0100 25880400010000001a000000 00000000
     0400 01000200020000004e000000 020005000300000050000000
          030002000200000045000000 040005000300000068000000 00000000
     0300000001000000 0800000001000000 1f00000001000000
     6500000001000000 2900000001000000 0500000001000000 ffd9`.replace(/\s/g, ''),
    'hex',
  );
  const { pin } = await suggest(jpeg);
  assert.equal(pin.place, 'Kuala Lumpur');
  assert.equal(pin.country, 'Malaysia');
  assert.equal(pin.latitude, 3 + 8 / 60 + 31 / 3600);
  assert.equal(pin.longitude, 101 + 41 / 60 + 5 / 3600);
  assert.deepEqual(pin.town, findCities(cities, 'Kuala Lumpur')[0]);
  assert.equal(pin.town.latitude, 3.14);
  assert.equal(pin.town.longitude, 101.68);
});
test('Absent or invalid GPS leaves the pin for manual town selection', async () => {
  assert.equal((await suggest(Buffer.from('ffd8ffd9', 'hex'))).pin, null);
  assert.equal(nearest(cities, null, null), null);
  assert.equal(nearest(cities, 91, 0), null);
  assert.equal(nearest(cities, 0, -181), null);
  assert.equal(findCities(cities, 'MALE')[0].place, 'Malé');
});
test('Remote photos can use a town across the date line', () => {
  const rows = [
    ['West', 'FJ', 0, 175],
    ['East', 'FJ', 0, -179],
  ];
  assert.equal(nearest(rows, 0, 179).place, 'East');
});
test('Capture dates retain the local calendar day', () => {
  assert.equal(dateString(new Date(2026, 0, 1, 0, 5)), '2026-01-01');
});
