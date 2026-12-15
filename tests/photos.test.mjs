import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearest, findCities, dateString } from '../journal/photos.js';

const cities = [
  ['Malé', 'MV', 4.175, 73.509, '', 'male'],
  ['Kuala Lumpur', 'MY', 3.14, 101.68, '', 'kuala lumpur'],
];
test('Location suggestions use a nearby city and never expose raw GPS', () => {
  assert.equal(nearest(cities, 3.14187, 101.68).latitude, 3.14);
  assert.equal(nearest(cities, 5, 100), null);
  assert.equal(nearest(cities, null, null), null);
  assert.equal(findCities(cities, 'MALE')[0].place, 'Malé');
});
test('Capture dates retain the local calendar day', () => {
  assert.equal(dateString(new Date(2026, 0, 1, 0, 5)), '2026-01-01');
});
