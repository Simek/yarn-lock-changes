import assert from 'node:assert/strict';
import test from 'node:test';

import { countStatuses, diffLocks, parseLock, STATUS } from '../../src/utils';
import { getTestLockContent } from '../testUtils';

void test('Yarn Classic - detect changes', () => {
  const contentA = getTestLockContent('classic-downgrade', 'a.lock');
  const contentB = getTestLockContent('classic-downgrade', 'b.lock');

  const result = diffLocks(parseLock(contentA), parseLock(contentB));

  assert(result.length === 58);

  assert(countStatuses(result, STATUS.ADDED) === 12);
  assert(countStatuses(result, STATUS.UPDATED) === 43);
  assert(countStatuses(result, STATUS.DOWNGRADED) === 0);
  assert(countStatuses(result, STATUS.REMOVED) === 3);
});

void test('Yarn Classic - assess each version of a package', () => {
  const previous = parseLock(getTestLockContent('classic-assess-each-version', 'a.lock'));
  const current = parseLock(getTestLockContent('classic-assess-each-version', 'b.lock'));
  const result = diffLocks(previous, current);

  assert.deepEqual(result, [
    {
      name: 'shared-package',
      previous: '1.0.0',
      current: '1.1.0',
      status: STATUS.UPDATED,
    },
    {
      name: 'shared-package',
      previous: '2.0.0',
      current: '2.1.0',
      status: STATUS.UPDATED,
    },
  ]);
});

void test('Yarn Classic - report a lower version update even when the highest version is unchanged', () => {
  const previous = parseLock(getTestLockContent('classic-lower-version-update', 'a.lock'));
  const current = parseLock(getTestLockContent('classic-lower-version-update', 'b.lock'));
  const result = diffLocks(previous, current);

  assert.deepEqual(result, [{ name: '@scope/pkg', previous: '1.0.0', current: '1.1.0', status: STATUS.UPDATED }]);
});

void test('Yarn Classic - pair versions within the same major before pairing remaining versions', () => {
  const previous = parseLock(getTestLockContent('classic-pair-versions-by-major', 'a.lock'));
  const current = parseLock(getTestLockContent('classic-pair-versions-by-major', 'b.lock'));

  assert.deepEqual(diffLocks(previous, current), [
    { name: 'pkg', previous: '2.0.0', current: '2.1.0', status: STATUS.UPDATED },
    { name: 'pkg', previous: '1.0.0', current: '3.0.0', status: STATUS.UPDATED },
    { name: 'pkg', previous: '4.0.0', current: '-', status: STATUS.REMOVED },
  ]);
  assert.deepEqual(diffLocks(current, previous), [
    { name: 'pkg', previous: '2.1.0', current: '2.0.0', status: STATUS.DOWNGRADED },
    { name: 'pkg', previous: '3.0.0', current: '1.0.0', status: STATUS.DOWNGRADED },
    { name: 'pkg', previous: '-', current: '4.0.0', status: STATUS.ADDED },
  ]);
});

void test('Yarn Classic - no downgrade detected, multiple cases', () => {
  const contentA = getTestLockContent('classic-downgrade-complex', 'a.lock');
  const contentB = getTestLockContent('classic-downgrade-complex', 'b.lock');

  const result = diffLocks(parseLock(contentA), parseLock(contentB));

  assert(result.length === 402);

  assert(countStatuses(result, STATUS.ADDED) === 379);
  assert(countStatuses(result, STATUS.UPDATED) === 23);
  assert(countStatuses(result, STATUS.DOWNGRADED) === 0);
  assert(countStatuses(result, STATUS.REMOVED) === 0);
});

void test('Yarn Berry (v2) - detect changes', () => {
  const contentA = getTestLockContent('berry-v2', 'a.lock');
  const contentB = getTestLockContent('berry-v2', 'b.lock');

  const result = diffLocks(parseLock(contentA), parseLock(contentB));

  assert(result.length === 8);

  assert(countStatuses(result, STATUS.ADDED) === 1);
  assert(countStatuses(result, STATUS.UPDATED) === 4);
  assert(countStatuses(result, STATUS.DOWNGRADED) === 0);
  assert(countStatuses(result, STATUS.REMOVED) === 3);
});

void test('Yarn Berry (v3) - detect changes', () => {
  const contentA = getTestLockContent('berry-v3', 'a.lock');
  const contentB = getTestLockContent('berry-v3', 'b.lock');

  const result = diffLocks(parseLock(contentA), parseLock(contentB));

  assert(result.length === 7);

  assert(countStatuses(result, STATUS.ADDED) === 1);
  assert(countStatuses(result, STATUS.UPDATED) === 4);
  assert(countStatuses(result, STATUS.DOWNGRADED) === 0);
  assert(countStatuses(result, STATUS.REMOVED) === 2);
});

void test('Yarn Berry (v4) - detect changes', () => {
  const contentA = getTestLockContent('berry-v4', 'a.lock');
  const contentB = getTestLockContent('berry-v4', 'b.lock');

  const result = diffLocks(parseLock(contentA), parseLock(contentB));

  assert(result.length === 56);

  assert(countStatuses(result, STATUS.ADDED) === 1);
  assert(countStatuses(result, STATUS.UPDATED) === 33);
  assert(countStatuses(result, STATUS.DOWNGRADED) === 0);
  assert(countStatuses(result, STATUS.REMOVED) === 22);
});

void test('Yarn Berry (v4) - detect downgrade of a non-highest version and deduplicate descriptors', () => {
  const previous = parseLock(getTestLockContent('berry-v4-non-highest-downgrade', 'a.lock'));
  const current = parseLock(getTestLockContent('berry-v4-non-highest-downgrade', 'b.lock'));
  const result = diffLocks(previous, current);

  assert.deepEqual(result, [{ name: 'keyv', previous: '4.5.4', current: '4.5.3', status: STATUS.DOWNGRADED }]);
});
