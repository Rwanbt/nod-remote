import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';

export interface ProcessOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  input?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  maxBytes?: number;
}

export class RuntimeTimeLimitError extends Error {
  constructor() {
    super('Runtime command exceeded its time limit.');
  }
}

export class RuntimeOutputLimitError extends Error {
  constructor() {
    super('Runtime command output exceeded its size limit.');
  }
}

const runtimeKeys = new Set([
  'PATH',
  'TMPDIR',
  'TEMP',
  'TMP',
  'LANG',
  'DOCKER_HOST',
  'DOCKER_CONFIG',
  'DOCKER_CONTEXT',
  'NOD_WSL_DISTRIBUTION',
  'SYSTEMROOT',
  'USERPROFILE',
  'LOCALAPPDATA',
]);

function mergePath(runtime: Record<string, string>): Record<string, string> {
  const path = runtime.PATH;
  if (typeof path !== 'string') return runtime;
  const entries = [...path.split(delimiter), ...(process.env.PATH ?? '').split(delimiter)];
  return { ...runtime, PATH: [...new Set(entries.filter(Boolean))].join(delimiter) };
}

function runtimeEnvironment(): NodeJS.ProcessEnv {
  const dataRoot = process.env.NOD_DATA_ROOT;
  if (!dataRoot) return {};
  try {
    const value = JSON.parse(readFileSync(join(dataRoot, 'runtime-docker.json'), 'utf8')) as Record<
      string,
      unknown
    >;
    if (typeof value.DOCKER_HOST !== 'string') return {};
    if (value.DOCKER_HOST.startsWith('unix://') && !existsSync(value.DOCKER_HOST.slice(7)))
      return {};
    return mergePath(
      Object.fromEntries(
        Object.entries(value).filter(
          (entry): entry is [string, string] =>
            typeof entry[1] === 'string' && runtimeKeys.has(entry[0]),
        ),
      ),
    );
  } catch {
    return {};
  }
}

export function serviceEnvironment(): NodeJS.ProcessEnv {
  return {
    ...Object.fromEntries(
      [
        'PATH',
        'TMPDIR',
        'LANG',
        'DOCKER_HOST',
        'DOCKER_CONTEXT',
        'DOCKER_CONFIG',
        'SYSTEMROOT',
        'USERPROFILE',
        'LOCALAPPDATA',
        'TEMP',
        'TMP',
        'NOD_WSL_DISTRIBUTION',
      ].flatMap((key) => (process.env[key] ? [[key, process.env[key]]] : [])),
    ),
    ...runtimeEnvironment(),
  };
}

export function runProcess(
  command: string,
  args: string[],
  options: ProcessOptions = {},
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  options.signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env ?? serviceEnvironment(),
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: false,
    });
    const chunks: Buffer[] = [];
    const errors: Buffer[] = [];
    let receivedBytes = 0;
    let stopped = false;
    let overflowed = false;
    const stop = () => {
      stopped = true;
      child.kill('SIGKILL');
    };
    const recordChunk = (target: Buffer[], chunk: Buffer) => {
      if (overflowed) return;
      receivedBytes += chunk.length;
      if (options.maxBytes !== undefined && receivedBytes > options.maxBytes) {
        overflowed = true;
        child.kill('SIGKILL');
        return;
      }
      target.push(chunk);
    };
    const timer = options.timeoutMs === undefined ? undefined : setTimeout(stop, options.timeoutMs);
    const abort = () => stop();
    options.signal?.addEventListener('abort', abort, { once: true });
    child.stdout.on('data', (chunk: Buffer) => recordChunk(chunks, chunk));
    child.stderr.on('data', (chunk: Buffer) => recordChunk(errors, chunk));
    child.on('error', () => reject(new Error('The required runtime executable is unavailable.')));
    child.on('close', (code) => {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', abort);
      if (options.signal?.aborted) return reject(new Error('Task cancelled.'));
      if (overflowed) return reject(new RuntimeOutputLimitError());
      if (stopped) return reject(new RuntimeTimeLimitError());
      resolve({
        stdout: Buffer.concat(chunks).toString('utf8'),
        stderr: Buffer.concat(errors).toString('utf8'),
        exitCode: code ?? 1,
      });
    });
    child.stdin.on('error', () => {});
    child.stdin.end(options.input);
  });
}
