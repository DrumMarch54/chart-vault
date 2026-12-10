// Look Up pictures (server/lookup-photos.js): only exactly one item with the name AND the date gets a picture,
// a person never gets a logo, a business gets its logo, no licence = no picture, a failure never throws, and the
// picture found can then be fetched (photos.js knows it) while anything else cannot.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pickItem, wanted, addLookupPhotos, lookupPhotosReport } from '../server/lookup-photos.js';
import { photoFile } from '../server/photos.js';

const day = (iso) => ({ time: `+${iso}T00:00:00Z`, precision: 11 });
const year = (y) => ({ time: `+${y}-00-00T00:00:00Z`, precision: 9 });
const claim = (v) => ({ rank: 'normal', mainsnak: { datavalue: { value: v } } });
const item = (id, label, { human = true, born = null, inception = null, image = null, logo = null } = {}) => ({
  id, labels: { en: { value: label } }, aliases: {},
  claims: { P31: [claim({ id: human ? 'Q5' : 'Q4830453' })], ...(born ? { P569: [claim(born)] } : {}), ...(inception ? { P571: [claim(inception)] } : {}),
    ...(image ? { P18: [claim(image)] } : {}), ...(logo ? { P154: [claim(logo)] } : {}) },
});

test('a person: the one born that day gets their photo; two that day or none = no picture', () => {
  const w = wanted({ known_as: '50 Cent', birth_name: 'Curtis James Jackson III', birth_date: '1975-07-06', dates: [{ date: '1975-07-06' }] });
  const right = item('Q1', '50 Cent', { born: day('1975-07-06'), image: 'Fifty.jpg' });
  const other = item('Q2', 'Curtis Jackson', { born: day('1960-01-01'), image: 'Other.jpg' });
  assert.deepEqual(pickItem('person', [right, other], w), { qid: 'Q1', file: 'Fifty.jpg' });
  assert.equal(pickItem('person', [other], w), null);
  assert.equal(pickItem('person', [right, item('Q3', 'Twin', { born: day('1975-07-06'), image: 'Twin.jpg' })], w), null);
  assert.equal(pickItem('person', [item('Q4', '50 Cent', { born: day('1975-07-06') })], w), null, 'no picture on file');
  assert.equal(pickItem('person', [item('Q5', '50 Cent', { human: false, inception: day('1975-07-06'), image: 'x.jpg' })], w), null, 'not a human');
});

test('a year-only date needs the exact name, and a full date on both sides must agree', () => {
  const w = wanted({ known_as: 'Jane Roe', birth_date: '', dates: [{ date: '1950', partial: true }] });
  assert.deepEqual(pickItem('person', [item('Q1', 'Jane Roe', { born: day('1950-03-02'), image: 'a.jpg' })], w), { qid: 'Q1', file: 'a.jpg' });
  assert.equal(pickItem('person', [item('Q1', 'Jane Q. Smith', { born: day('1950-03-02'), image: 'a.jpg' })], w), null);
  const full = wanted({ known_as: 'Jane Roe', birth_date: '1950-03-03', dates: [{ date: '1950-03-03' }] });
  assert.equal(pickItem('person', [item('Q1', 'Jane Roe', { born: day('1950-03-02'), image: 'a.jpg' })], full), null);
  assert.deepEqual(pickItem('person', [item('Q1', 'Jane Roe', { born: year('1950'), image: 'a.jpg' })], full), { qid: 'Q1', file: 'a.jpg' });
});

test('a business gets its logo first, else its picture', () => {
  const w = wanted({ kind: 'business', known_as: 'Apple', birth_date: '1977-01-03', dates: [{ date: '1977-01-03' }, { date: '1976-04-01' }] });
  assert.deepEqual(pickItem('business', [item('Q312', 'Apple Inc.', { human: false, inception: day('1976-04-01'), logo: 'Logo.svg', image: 'HQ.jpg' })], w), { qid: 'Q312', file: 'Logo.svg' });
  assert.deepEqual(pickItem('business', [item('Q312', 'Apple Inc.', { human: false, inception: day('1976-04-01'), image: 'HQ.jpg' })], w), { qid: 'Q312', file: 'HQ.jpg' });
});

const fakeFetch = (licence = 'CC BY-SA 4.0', file = 'Fifty.jpg') => async (url) => {
  const body = /wbsearchentities/.test(url) ? { search: [{ id: 'Q1' }] }
    : /wbgetentities/.test(url) ? { entities: { Q1: item('Q1', '50 Cent', { born: day('1975-07-06'), image: file }) } }
    : { query: { pages: { 1: { title: `File:${file}`, imageinfo: [{ mime: 'image/jpeg', extmetadata: { Artist: { value: '<a>Someone</a>' }, ...(licence ? { LicenseShortName: { value: licence } } : {}) } }] } } } };
  return { ok: true, status: 200, json: async () => body };
};
const person = () => ({ kind: 'person', known_as: '50 Cent', birth_name: 'Curtis James Jackson III', birth_date: '1975-07-06', dates: [{ date: '1975-07-06' }] });

test('found: the result carries the picture, with who made it, and photos.js will fetch only that file', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-lookup-photos-'));
  const p = person();
  assert.equal(await addLookupPhotos(dir, [p], { fetchFn: fakeFetch() }), 1);
  assert.match(p.photo.url, /^\/api\/photos\/Q1-[0-9a-f]{8}\.jpg$/);
  assert.equal(p.photo.credit, 'Someone'); assert.equal(p.photo.license, 'CC BY-SA 4.0');
  assert.ok(JSON.parse(fs.readFileSync(path.join(dir, 'found.json'), 'utf8')).some((e) => e.qid === 'Q1'));
  const id = p.photo.url.match(/(Q1-[0-9a-f]{8})/)[1];
  await assert.rejects(photoFile(dir, id, { fetchFn: async () => ({ ok: false, status: 404 }) }), /404/, 'a known id is fetched');
  assert.equal(await photoFile(dir, 'Q99-deadbeef'), null, 'an unknown id never is');
});

test('no licence, a person\'s logo, or a failing service: no picture, never an error', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-lookup-photos-'));
  let p = person(); assert.equal(await addLookupPhotos(dir, [p], { fetchFn: fakeFetch(null) }), 0); assert.equal(p.photo, undefined);
  p = person(); assert.equal(await addLookupPhotos(dir, [p], { fetchFn: fakeFetch('CC0', 'Fifty logo.png') }), 0); assert.equal(p.photo, undefined);
  p = person(); assert.equal(await addLookupPhotos(dir, [p], { fetchFn: async () => { throw new Error('offline'); } }), 0);
  assert.ok(lookupPhotosReport().some((l) => /FAILED .* offline/.test(l)));
});
