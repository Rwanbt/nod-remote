import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const digest = (value) => createHash('sha256').update(value).digest();

const newToken = () => randomBytes(32).toString('base64url');

export class DeviceStore {
  constructor(file) {
    this.file = file;
    this.devices = [];
    this.byHash = new Map();
  }

  async load() {
    const raw = await readFile(this.file, 'utf8').catch(() => '');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.devices)) this.devices = parsed.devices;
    }
    this.byHash = new Map(this.devices.map((device) => [device.tokenHash, device]));
    return this;
  }

  async save() {
    await mkdir(dirname(this.file), { recursive: true, mode: 0o700 });
    const draft = `${this.file}.${process.pid}.${Date.now()}`;
    await writeFile(draft, `${JSON.stringify({ version: 1, devices: this.devices }, null, 2)}\n`, {
      mode: 0o600,
    });
    await rename(draft, this.file);
    await chmod(this.file, 0o600).catch(() => {});
  }

  async create(name, userAgent) {
    const token = newToken();
    const device = {
      id: randomBytes(9).toString('base64url'),
      name,
      tokenHash: digest(token).toString('base64'),
      createdAt: new Date().toISOString(),
      lastSeenAt: null,
      userAgent,
    };
    this.devices.push(device);
    this.byHash.set(device.tokenHash, device);
    await this.save();
    return { device, token };
  }

  find(token) {
    if (typeof token !== 'string' || !token) return undefined;
    return this.byHash.get(digest(token).toString('base64'));
  }

  touch(device) {
    device.lastSeenAt = new Date().toISOString();
    this.save().catch(() => {});
  }

  async revoke(id) {
    const index = this.devices.findIndex((device) => device.id === id);
    if (index < 0) return false;
    const [device] = this.devices.splice(index, 1);
    this.byHash.delete(device.tokenHash);
    await this.save();
    return true;
  }

  list() {
    return this.devices.map(({ tokenHash, ...device }) => device);
  }
}

export class PairingService {
  constructor() {
    this.sessions = new Map();
  }

  create() {
    const id = randomBytes(16).toString('base64url');
    const pin = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const session = {
      id,
      pin,
      pinHash: digest(`${id}:${pin}`),
      expiresAt: Date.now() + 5 * 60_000,
      attempts: 0,
    };
    this.sessions.set(id, session);
    return { id, pin, expiresAt: session.expiresAt };
  }

  verify(id, pin) {
    const session = this.sessions.get(id);
    if (!session) return { status: 'missing' };
    if (Date.now() > session.expiresAt) {
      this.sessions.delete(id);
      return { status: 'expired' };
    }
    if (session.attempts >= 5) return { status: 'locked' };
    session.attempts += 1;
    const actual = digest(`${id}:${pin}`);
    const valid = String(pin).length === 6 && timingSafeEqual(actual, session.pinHash);
    if (!valid) return { status: 'wrong', attemptsLeft: 5 - session.attempts };
    this.sessions.delete(id);
    return { status: 'ok' };
  }

  current() {
    for (const [id, session] of this.sessions) {
      if (Date.now() > session.expiresAt) this.sessions.delete(id);
    }
    return [...this.sessions.values()].at(-1);
  }

  clear() {
    this.sessions.clear();
  }
}
