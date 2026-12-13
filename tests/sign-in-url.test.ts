import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { connectionUrl, signInUrl } from '../src/web/lib/connection-url.ts';

const origin = 'http://127.0.0.1:4310';

describe('model sign-in addresses', () => {
  test('opens the provider pages the backends produce', () => {
    for (const address of [
      'https://claude.com/cai/oauth/authorize?code=true',
      'https://platform.claude.com/oauth/code/callback?code=fixture',
      'https://auth.openai.com/oauth/authorize?state=fixture',
      'https://openrouter.ai/auth?callback_url=fixture',
    ])
      assert.equal(signInUrl(address, origin), address);
  });

  test('keeps the local instance', () => {
    assert.equal(signInUrl('/e2e/connect/example', origin), `${origin}/e2e/connect/example`);
  });

  test('refuses an address outside the allowlist', () => {
    for (const address of [
      'https://evil.example/oauth',
      'http://evil.example/oauth',
      'https://claude.com.evil.example/oauth',
      'https://claude.com@evil.example/oauth',
    ])
      assert.throws(() => signInUrl(address, origin), /could not be verified/u, address);
  });

  test('keeps app connections free to reach their own hosts', () => {
    assert.equal(
      connectionUrl('https://accounts.example.com/consent', origin),
      'https://accounts.example.com/consent',
    );
  });
});
