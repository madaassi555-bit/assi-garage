// Talks to an ELM327 adapter: sends short text commands, reads the answers, turns them into values.
// `link` is { send(text), close() }; whoever owns the link calls feed(text) for every piece that arrives.

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
export class ObdError extends Error { constructor(code) { super(code); this.code = code; } }

const PROBLEMS = ['UNABLE TO CONNECT', 'NO DATA', 'BUS INIT: ERROR', 'BUS INIT: ...ERROR', 'CAN ERROR', 'BUS ERROR', 'BUS BUSY',
  'FB ERROR', 'DATA ERROR', '<RX ERROR', 'BUFFER FULL', 'STOPPED', 'ACT ALERT', 'LV RESET', 'LP ALERT'];

// Answer text -> [{ ecu, data: [bytes] }]. Headers are always on, so answers of several computers never mix.
export function parse(text, protocol) {
  const can = '6789ABC'.includes(protocol);
  const idSize = can ? (protocol === '7' || protocol === '9' ? 8 : 3) : 6;
  const out = [];
  const open = new Map(); // ecu -> long CAN answer still being joined
  for (const raw of text.split(/[\r\n]+/)) {
    const line = raw.replace(/SEARCHING|BUS INIT|OK|[\s.:>]/g, '');
    if (!/^[0-9A-F]+$/.test(line) || line.length < idSize + 4) continue;
    const ecu = can ? line.slice(0, idSize) : line.slice(4, 6);
    const bytes = (line.slice(idSize).match(/../g) || []).map((b) => parseInt(b, 16));
    if (!can) { out.push({ ecu, data: bytes.slice(0, -1) }); continue; } // the last byte is a checksum
    const kind = bytes[0] >> 4;
    if (kind === 0) out.push({ ecu, data: bytes.slice(1, 1 + (bytes[0] & 15)) });
    else if (kind === 1) open.set(ecu, { size: ((bytes[0] & 15) << 8) + bytes[1], next: 1, data: bytes.slice(2) });
    else if (kind === 2 && open.has(ecu)) {
      const long = open.get(ecu);
      if ((bytes[0] & 15) !== long.next) { open.delete(ecu); continue; } // a piece is missing: do not guess
      long.next = (long.next + 1) & 15;
      long.data.push(...bytes.slice(1));
      if (long.data.length >= long.size) { out.push({ ecu, data: long.data.slice(0, long.size) }); open.delete(ecu); }
    }
  }
  return out;
}

export const codeName = (a, b) => 'PCBU'[a >> 6] + ((a >> 4) & 3) + (a & 15).toString(16).toUpperCase() + b.toString(16).toUpperCase().padStart(2, '0');

// Answers of mode 03, 07 or 0A -> list of codes. On CAN there is a counter byte before the codes.
export function readCodes(answers, mode, protocol) {
  const list = [];
  for (const { data } of answers) {
    if (data[0] !== mode + 0x40) continue;
    const from = '6789ABC'.includes(protocol) ? 2 : 1;
    for (let i = from; i + 1 < data.length; i += 2) if (data[i] || data[i + 1]) list.push(codeName(data[i], data[i + 1]));
  }
  return [...new Set(list)];
}

const trim = (a) => (a - 128) * 100 / 128;
const temp = (a) => a - 40;
const pct = (a) => a * 100 / 255;
const word = (a, b) => a * 256 + b;
// pid: [bytes needed, value from bytes]. Names and units are in live.js.
export const PIDS = {
  '04': [1, pct], '05': [1, temp], '06': [1, trim], '07': [1, trim], '08': [1, trim], '09': [1, trim],
  '0A': [1, (a) => a * 3], '0B': [1, (a) => a], '0C': [2, (a, b) => word(a, b) / 4], '0D': [1, (a) => a],
  '0E': [1, (a) => a / 2 - 64], '0F': [1, temp], '10': [2, (a, b) => word(a, b) / 100], '11': [1, pct],
  '14': [1, (a) => a / 200], '15': [1, (a) => a / 200], '16': [1, (a) => a / 200], '17': [1, (a) => a / 200],
  '18': [1, (a) => a / 200], '19': [1, (a) => a / 200], '1A': [1, (a) => a / 200], '1B': [1, (a) => a / 200],
  '23': [2, (a, b) => word(a, b) * 10], '24': [2, (a, b) => word(a, b) / 32768], '28': [2, (a, b) => word(a, b) / 32768],
  '2F': [1, pct], '33': [1, (a) => a], '42': [2, (a, b) => word(a, b) / 1000],
  '46': [1, temp], '5C': [1, temp], '5E': [2, (a, b) => word(a, b) / 20],
};

export class Obd {
  constructor(link) {
    this.link = link; this.text = ''; this.done = null; this.queue = Promise.resolve();
    this.protocol = '6'; this.supported = new Set(); this.closed = false; this.version = '';
    this.ready = false; this.late = 0;
  }

  feed(piece) {
    this.text += piece.replace(/\0/g, '');
    if (this.text.includes('>')) this.done?.();
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.done?.();
    this.link.close();
  }

  // One command at a time. The adapter ends every answer with ">".
  ask(command, limit = 5000) {
    const job = this.queue.then(() => this.#ask(command, limit));
    this.queue = job.catch(() => {});
    return job;
  }

  async #ask(command, limit) {
    if (this.closed) throw new ObdError('closed');
    this.text = '';
    this.link.send(command + '\r');
    if (!await this.#prompt(limit)) {
      if (this.closed) throw new ObdError('closed');
      this.link.send(' '); // any letter stops a command that is still running, a space is ignored otherwise
      await this.#prompt(1500);
      if (this.ready && ++this.late >= 3) this.close(); // the adapter was unplugged, Android notices that much later
      throw new ObdError(this.closed ? 'closed' : 'timeout');
    }
    if (this.closed) throw new ObdError('closed');
    this.late = 0;
    return this.text.slice(0, this.text.indexOf('>')).toUpperCase();
  }

  #prompt(limit) {
    if (this.text.includes('>')) return Promise.resolve(true);
    return new Promise((ok) => {
      const timer = setTimeout(() => { this.done = null; ok(false); }, limit);
      this.done = () => { clearTimeout(timer); this.done = null; ok(!this.closed); };
    });
  }

  async query(command, limit) {
    const text = await this.ask(command, limit);
    const answers = parse(text, this.protocol);
    if (!answers.length) throw new ObdError(PROBLEMS.find((p) => text.includes(p)) || 'NO DATA');
    return answers;
  }

  // Prepares the adapter and finds the car. Errors: 'adapter' (not an ELM327), 'car' (ignition off or no OBD).
  async start() {
    let hello = '';
    for (let i = 0; i < 3 && !/ELM|OBD/.test(hello); i++) {
      try { hello = await this.ask('ATZ', 4000); } catch (e) { if (e.code === 'closed') throw e; }
    }
    if (!/ELM|OBD/.test(hello)) throw new ObdError('adapter');
    this.version = hello.match(/V\d+\.\d+/)?.[0] ?? '';
    await wait(150);
    for (const c of ['ATE0', 'ATL0', 'ATS0', 'ATH1', 'ATSP0']) await this.ask(c);
    // The first question makes the adapter try every car language, which can take long.
    let first = '';
    for (let i = 0; i < 2; i++) {
      try { first = await this.ask('0100', 25000); } catch (e) { if (e.code === 'closed') throw e; }
      const name = (await this.ask('ATDPN')).replace(/[^0-9A-F]/g, '');
      this.protocol = name.slice(-1) || '0';
      if (this.protocol !== '0' && parse(first, this.protocol).some((a) => a.data[0] === 0x41)) {
        await this.#findPids(first);
        this.ready = true;
        return;
      }
    }
    throw new ObdError('car');
  }

  async #findPids(first) {
    let answers = parse(first, this.protocol);
    for (let base = 0; ; base += 32) {
      let more = false;
      for (const { data } of answers) {
        if (data[0] !== 0x41 || data[1] !== base) continue;
        for (let i = 0; i < 32; i++) {
          if (!(data[2 + (i >> 3)] >> (7 - (i & 7)) & 1)) continue;
          if (i === 31) more = true;
          else this.supported.add((base + i + 1).toString(16).toUpperCase().padStart(2, '0'));
        }
      }
      if (!more || base >= 96) return;
      try { answers = await this.query('01' + (base + 32).toString(16).toUpperCase()); } catch (e) { if (e.code === 'closed') throw e; return; }
    }
  }

  // One live value, or null when the car did not answer this time.
  async value(pid) {
    try {
      const n = parseInt(pid, 16);
      const [size, make] = PIDS[pid];
      const good = (await this.query('01' + pid)).filter((a) => a.data[0] === 0x41 && a.data[1] === n && a.data.length >= 2 + size)
        .sort((a, b) => (a.ecu < b.ecu ? -1 : 1))[0]; // the engine computer has the lowest address
      return good ? make(...good.data.slice(2)) : null;
    } catch (e) { if (e.code === 'closed') throw e; return null; }
  }

  // Volts at the OBD plug, measured by the adapter itself.
  async volts() {
    try {
      const v = parseFloat((await this.ask('ATRV')).match(/\d+\.\d+/)?.[0]);
      return v > 5 && v < 35 ? v : null;
    } catch (e) { if (e.code === 'closed') throw e; return null; }
  }

  // Full check. `sure` is false when the car never really answered about its faults.
  async check(progress = () => {}) {
    const r = { sure: false, light: null, count: null, stored: [], pending: [], permanent: [], frame: null };
    progress(1);
    const states = await this.#maybe('0101');
    for (const { data } of states) {
      if (data[0] !== 0x41 || data[1] !== 1 || data.length < 6) continue;
      r.light = r.light || data[2] > 127;
      r.count = (r.count ?? 0) + (data[2] & 127);
    }
    progress(2);
    let answers = await this.#maybe('03', 8000);
    if (!answers.length) answers = await this.#maybe('03', 8000);
    r.stored = readCodes(answers, 3, this.protocol);
    // Older cars may stay silent when there are no faults, then the counter above decides.
    r.sure = answers.some((a) => a.data[0] === 0x43) || r.count === 0;
    if (r.count > 0 && !r.stored.length) r.sure = false;
    progress(3);
    r.pending = readCodes(await this.#maybe('07', 8000), 7, this.protocol).filter((c) => !r.stored.includes(c));
    if ('6789ABC'.includes(this.protocol)) {
      r.permanent = readCodes(await this.#maybe('0A', 8000), 10, this.protocol).filter((c) => !r.stored.includes(c) && !r.pending.includes(c));
    }
    progress(4);
    if (r.stored.length) r.frame = await this.#frame();
    return r;
  }

  async #maybe(command, limit) {
    try { return await this.query(command, limit); } catch (e) { if (e.code === 'closed') throw e; return []; }
  }

  // Values the car saved at the moment of the fault.
  async #frame() {
    const own = (await this.#maybe('020200')).find((a) => a.data[0] === 0x42 && a.data[1] === 2 && a.data.length >= 5);
    if (!own || !(own.data[3] || own.data[4])) return null;
    const frame = { code: codeName(own.data[3], own.data[4]), values: [] };
    for (const pid of ['0C', '0D', '05', '04', '06', '07', '0B', '0F', '10', '11']) {
      if (!this.supported.has(pid)) continue;
      const [size, make] = PIDS[pid];
      const a = (await this.#maybe(`02${pid}00`)).find((x) => x.ecu === own.ecu && x.data[0] === 0x42 && x.data[1] === parseInt(pid, 16) && x.data.length >= 3 + size);
      if (a) frame.values.push([pid, make(...a.data.slice(3))]);
    }
    return frame;
  }

  // Clears the faults. Returns true only when the car confirmed it.
  async clear() {
    return (await this.#maybe('04', 10000)).some((a) => a.data[0] === 0x44);
  }
}
