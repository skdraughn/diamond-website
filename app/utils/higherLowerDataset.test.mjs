import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validateHigherLowerDataset, getHigherLowerModeDefinitions } from './higherLowerDataset.js';

const current = JSON.parse(fs.readFileSync(new URL('./fixtures/higher-lower-season.json', import.meta.url)));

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
