import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { iconFile } from '../remote/lib/util.mjs';

const root = '/srv/nod/remote/assets';

describe('remote icon files', () => {
  test('resolves the shipped icon names inside the asset folder', () => {
    assert.equal(iconFile(root, 'icon-192.png'), `${root}/icon-192.png`);
    assert.equal(iconFile(root, 'icon-maskable-512.png'), `${root}/icon-maskable-512.png`);
  });

  test('refuses every path that leaves the asset folder', () => {
    for (const name of [
      '',
      '.png',
      'a.png.txt',
      '../icon.png',
      'sub/icon.png',
      '/etc/passwd',
      '//etc/passwd',
      'x.png/../../etc/passwd',
      'icon.png\u0000.txt',
    ])
      assert.equal(iconFile(root, name), undefined, `${JSON.stringify(name)} must be refused`);
    assert.equal(iconFile(root, undefined), undefined);
    assert.equal(iconFile(root, 42), undefined);
  });
});
