import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { validateHigherLowerDataset, getHigherLowerModeDefinitions, fetchHigherLowerDataset,
  HIGHER_LOWER_BASE_URL } from './higherLowerDataset.js';

const current = JSON.parse(fs.readFileSync(new URL('./fixtures/higher-lower-season.json', import.meta.url)));
const sha256 = async raw => createHash('sha256').update(raw).digest('hex');
const raw = JSON.stringify(current);
const fileName = `higher-lower-${current.metadata.season}-${(await sha256(raw)).slice(0, 12)}.json`;

test('the completed-season fixture has valid metadata, unique IDs and six values', () => {
  assert.equal(validateHigherLowerDataset(current), current);
  for (const mode of getHigherLowerModeDefinitions(current.metadata)) {
    const candidates = current.players.filter(p => p.st[mode.statIndex] !== null &&
      (mode.isInverse ? p.st[mode.statIndex] > 0 : p.st[mode.statIndex] >= mode.threshold));
    assert.ok(candidates.length >= 2, mode.title);
  }
});

test('every heading follows the dataset year, including future seasons', () => {
  for (const season of [2025, 2026, 2027]) {
    const modes = getHigherLowerModeDefinitions({ ...current.metadata, season });
    assert.equal(modes.length, 6);
    for (const mode of modes) {
      assert.ok(mode.title.startsWith(`${season} `));
      assert.ok(mode.subtitle.endsWith(`in ${season}`));
    }
  }
  assert.throws(() => getHigherLowerModeDefinitions({}), /season/);
});

test('the metadata cannot silently relabel a wrong stat schema or season type', () => {
  assert.throws(() => validateHigherLowerDataset({ ...current, metadata: { ...current.metadata, seasonType: 'postseason' } }));
  assert.throws(() => validateHigherLowerDataset({ ...current, metadata: { ...current.metadata, statFields: ['HR'] } }));
  assert.throws(() => validateHigherLowerDataset({ ...current, players: [current.players[0], current.players[0]] }));
  const invalid = structuredClone(current);
  invalid.players[0].st[0] = -1;
  assert.throws(() => validateHigherLowerDataset(invalid));
});

test('a downloaded dataset must match its immutable filename and remain playable', async () => {
  const dataset = await fetchHigherLowerDataset(fileName, {
    sha256,
    fetchImpl: async (url, { signal }) => {
      assert.equal(url, `${HIGHER_LOWER_BASE_URL}/${fileName}`);
      assert.equal(signal.aborted, false);
      return new Response(raw);
    },
  });
  assert.deepEqual(dataset, current);
});

test('failed and tampered downloads reject instead of becoming playable data', async () => {
  await assert.rejects(fetchHigherLowerDataset(fileName, {
    sha256, fetchImpl: async () => new Response('Unavailable', { status: 503 }),
  }), /download failed: 503/);
  await assert.rejects(fetchHigherLowerDataset(fileName, {
    sha256, fetchImpl: async () => { throw new TypeError('Network offline'); },
  }), /Network offline/);
  await assert.rejects(fetchHigherLowerDataset(fileName, {
    sha256, fetchImpl: async () => new Response(raw + ' '),
  }), /checksum failed/);
});

test('invalid filenames and oversized responses are rejected', async () => {
  await assert.rejects(fetchHigherLowerDataset('../players.json', {
    sha256, fetchImpl: async () => { assert.fail('Invalid path must never be fetched'); },
  }), /Invalid Higher Lower filename/);
  await assert.rejects(fetchHigherLowerDataset(fileName, {
    sha256, fetchImpl: async () => new Response(' '.repeat(256 * 1024 + 1)),
  }), /size limit/);
});

test('even a correctly checksummed file must have valid season metadata', async () => {
  const invalid = JSON.stringify({ ...current, metadata: { ...current.metadata, seasonType: 'postseason' } });
  const invalidName = `higher-lower-2026-${(await sha256(invalid)).slice(0, 12)}.json`;
  await assert.rejects(fetchHigherLowerDataset(invalidName, {
    sha256, fetchImpl: async () => new Response(invalid),
  }), /metadata is invalid/);
});

test('a stalled download aborts after twenty seconds', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pending = assert.rejects(fetchHigherLowerDataset(fileName, {
    sha256,
    fetchImpl: async (_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('Download aborted', 'AbortError')), { once: true });
    }),
  }), { name: 'AbortError' });
  t.mock.timers.tick(20_000);
  await pending;
});
