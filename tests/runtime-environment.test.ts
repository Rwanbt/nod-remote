import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { serviceEnvironment } from '../src/providers/process.ts';

const previous = process.env.NOD_DATA_ROOT;
let root = '';

async function writeRuntime(value: unknown): Promise<void> {
  await writeFile(join(root, 'runtime-docker.json'), JSON.stringify(value));
}

describe('runtime environment', () => {
  before(async () => {
    root = await mkdtemp(join(tmpdir(), 'nod-runtime-env-'));
    process.env.NOD_DATA_ROOT = root;
  });

  after(async () => {
    if (previous === undefined) delete process.env.NOD_DATA_ROOT;
    else process.env.NOD_DATA_ROOT = previous;
    await rm(root, { recursive: true, force: true });
  });

  test('is skipped without a runtime environment file', () => {
    const environment = serviceEnvironment();
    assert.equal(environment.DOCKER_HOST, undefined);
    assert.equal(environment.PATH, process.env.PATH);
  });

  test('applies the Docker host and keeps the host path', async () => {
    const socket = join(root, 'docker.sock');
    await writeFile(socket, '');
    const docker = join(root, 'runtime-bin');
    await mkdir(docker, { recursive: true });
    await writeRuntime({
      PATH: docker,
      DOCKER_HOST: `unix://${socket}`,
      DOCKER_CONFIG: join(root, 'config'),
      DOCKER_CONTEXT: '',
    });
    const environment = serviceEnvironment();
    assert.equal(environment.DOCKER_HOST, `unix://${socket}`);
    assert.equal(environment.DOCKER_CONTEXT, '');
    const entries = String(environment.PATH).split(delimiter);
    assert.ok(entries.includes(docker));
    for (const entry of String(process.env.PATH).split(delimiter).filter(Boolean))
      assert.ok(entries.includes(entry), `the host path keeps ${entry}`);
    assert.equal(new Set(entries).size, entries.length);
  });

  test('ignores a runtime whose socket disappeared', async () => {
    await writeRuntime({
      PATH: join(root, 'runtime-bin'),
      DOCKER_HOST: `unix://${join(root, 'gone.sock')}`,
    });
    assert.equal(serviceEnvironment().DOCKER_HOST, undefined);
  });

  test('ignores a runtime without a Docker host', async () => {
    await writeRuntime({ PATH: join(root, 'runtime-bin') });
    assert.equal(serviceEnvironment().DOCKER_HOST, undefined);
  });

  test('ignores an unreadable runtime environment', async () => {
    await writeFile(join(root, 'runtime-docker.json'), '{');
    assert.equal(serviceEnvironment().DOCKER_HOST, undefined);
  });
});
