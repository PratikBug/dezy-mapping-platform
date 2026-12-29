// Vehicle-side client: observations are queued on disk until the server acknowledges them.
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';

export class VehicleClient {
  constructor({ api, vehicleId, registrationKey, dir = '.vehicle-data' }) {
    Object.assign(this, { api, vehicleId, registrationKey, dir, queue: [], token: null, expires: 0 });
    this.file = `${dir}/${vehicleId}.json`;
  }

  async post(path, body, headers = {}) {
    return fetch(this.api + path, { method: 'POST', body: JSON.stringify(body),
      headers: { 'content-type': 'application/json', ...headers }, signal: AbortSignal.timeout(10_000) });
  }

  async init() {
    await mkdir(this.dir, { recursive: true });
    const saved = await readFile(this.file, 'utf8').then(JSON.parse).catch(() => ({}));
    this.queue = saved.queue ?? [];
    this.secret = saved.secret;
    if (!this.secret) {
      const res = await this.post('/api/vehicles', { vehicle_id: this.vehicleId },
        { 'x-registration-key': this.registrationKey });
      if (!res.ok) throw new Error(`register ${this.vehicleId}: ${res.status}`);
      this.secret = (await res.json()).secret;
      await this.save();
    }
  }

  async save() {
    await writeFile(this.file + '.tmp', JSON.stringify({ secret: this.secret, queue: this.queue }), { mode: 0o600 });
    await rename(this.file + '.tmp', this.file);
  }

  async report(observation) {
    this.queue.push(observation);
    this.queue = this.queue.slice(-5000);
    await this.save();
  }

  /** Returns true when the queue is drained; on failure everything stays queued for retry. */
  async flush() {
    while (this.queue.length) {
      try {
        if (Date.now() > this.expires) {
          const res = await this.post('/api/auth/token', { vehicle_id: this.vehicleId, secret: this.secret });
          if (!res.ok) return false;
          this.token = (await res.json()).token;
          this.expires = Date.now() + 55 * 60_000;
        }
        const batch = this.queue.slice(0, 100);
        const res = await this.post('/api/observations', { observations: batch },
          { authorization: `Bearer ${this.token}` });
        if (res.status === 401) { this.expires = 0; return false; }
        if (res.status !== 202) return false;
        this.queue.splice(0, batch.length);
        await this.save();
      } catch {
        return false;
      }
    }
    return true;
  }
}
