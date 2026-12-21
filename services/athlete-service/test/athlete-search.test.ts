import assert from 'node:assert/strict';
import { test } from 'node:test';
import { searchAthletes } from '../src/athlete-search.ts';

const words = (q?: string) => ((searchAthletes(q).AND ?? []) as { OR: { firstName?: { contains: string } }[] }[]).map((w) => w.OR[0].firstName!.contains);

test('every word of a search has to match', () => {
  assert.deepEqual(words('  Riya   Sharma '), ['Riya', 'Sharma']);
  assert.deepEqual(words('+91 98765 43210'), ['+91', '98765', '43210']);
});

test('an empty search finds everybody', () => {
  assert.deepEqual(searchAthletes(undefined), {});
  assert.deepEqual(searchAthletes('   '), {});
});
