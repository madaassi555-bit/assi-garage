// A pretend car behind a pretend ELM327 adapter. Used by "try without a car" and by the tests.
// It answers with the same text a real adapter sends, so the whole reader in obd.js is really used.
const hex = (list) => list.map((n) => Math.round(n).toString(16).toUpperCase().padStart(2, '0')).join('');
const bytesOf = (code) => {
  const n = ('PCBU'.indexOf(code[0]) << 14) | parseInt(code.slice(1), 16);
  return [n >> 8, n & 255];
};

export class SimCar {
  constructor(options = {}) {
    Object.assign(this, { protocol: '6', stored: ['P0301', 'P0171'], pending: ['P0442'], permanent: [], volts: 14.1, delay: 25,
      ignition: true, running: true, refuseClear: false, second: null, silentWhenClean: false, heat: 88 }, options);
    this.born = Date.now(); this.feed = () => {}; this.dead = false;
  }

  close() { this.dead = true; }

  send(text) {
    const command = text.trim().toUpperCase();
    if (!command) return;
    const answer = this.answer(command) + '\r\r>';
    setTimeout(() => { // in small pieces, like real Bluetooth
      for (let i = 0; i < answer.length && !this.dead; i += 17) this.feed(answer.slice(i, i + 17));
    }, this.delay);
  }

  answer(c) {
    if (c === 'ATZ') return '\r\rELM327 v1.5';
    if (c === 'ATRV') return (this.volts + Math.random() * .2 - .1).toFixed(1) + 'V';
    if (c === 'ATDPN') return this.ignition ? 'A' + this.protocol : '0';
    if (c.startsWith('AT')) return 'OK';
    if (!this.ignition) return 'SEARCHING...\rUNABLE TO CONNECT';
    const data = this.data(c);
    let out = data.map((d) => this.frame(d, 0)).join('\r');
    if (this.second && ['03', '0100'].includes(c)) out += '\r' + this.frame(c === '03' ? this.codes(0x43, [this.second])[0] : [0x41, 0, 0x80, 0, 0, 0], 1);
    return (c === '0100' ? 'SEARCHING...\r' : '') + (out || 'NO DATA');
  }

  get can() { return '6789'.includes(this.protocol); }

  frame(data, ecu) {
    if (!this.can) {
      const all = [0x48, 0x6B, 0x10 + ecu, ...data];
      return hex([...all, all.reduce((a, b) => a + b, 0) & 255]);
    }
    const id = '79'.includes(this.protocol) ? '18DAF1' + hex([0x10 + ecu]) : '7E' + (8 + ecu);
    const pad = (list) => [...list, ...Array(8 - list.length).fill(0xAA)];
    if (data.length < 8) return id + hex(pad([data.length, ...data]));
    const lines = [id + hex([0x10 | data.length >> 8, data.length & 255, ...data.slice(0, 6)])];
    for (let i = 6, n = 1; i < data.length; i += 7, n++) lines.push(id + hex(pad([0x20 | n & 15, ...data.slice(i, i + 7)])));
    return lines.join('\r');
  }

  codes(mode, list) {
    if (this.can) return [[mode, list.length, ...list.flatMap(bytesOf)]];
    if (!list.length) return this.silentWhenClean ? [] : [[mode, 0, 0, 0, 0, 0, 0]];
    const out = [];
    for (let i = 0; i < list.length; i += 3) out.push([mode, ...[0, 1, 2].flatMap((k) => (list[i + k] ? bytesOf(list[i + k]) : [0, 0]))]);
    return out;
  }

  data(c) {
    if (c === '03') return this.codes(0x43, this.stored);
    if (c === '07') return this.codes(0x47, this.pending);
    if (c === '0A') return this.can ? this.codes(0x4A, this.permanent) : [];
    if (c === '04') {
      if (this.refuseClear) return [[0x7F, 4, 0x22]];
      this.stored = []; this.pending = [];
      return [[0x44]];
    }
    const pid = c.slice(2, 4);
    const v = c === '0101' ? [this.stored.length + (this.stored.length ? 128 : 0), 7, 0xE5, 0] : this.pid(pid);
    if (c.startsWith('01')) return v ? [[0x41, parseInt(pid, 16), ...v]] : [];
    if (c.startsWith('02') && this.stored.length) {
      const f = pid === '02' ? bytesOf(this.stored[0]) : v;
      return f ? [[0x42, parseInt(pid, 16), 0, ...f]] : [];
    }
    return [];
  }

  pid(pid) {
    const t = (Date.now() - this.born) / 1000;
    const rev = this.running ? 820 + 700 * Math.max(0, Math.sin(t / 3)) ** 3 + Math.random() * 25 : 0;
    const values = {
      '04': [60 + Math.random() * 20], '05': [Math.min(this.heat + 6, this.heat + t / 10) + 40], '06': [150 + Math.random() * 6], '07': [147],
      '0B': [36 + Math.random() * 3], '0C': [Math.floor(rev * 4 / 256), rev * 4 % 256 | 0], '0D': [0], '0E': [148], '0F': [31 + 40],
      '10': [1, 90 + Math.random() * 40], '11': [38], '14': [(0.1 + 0.7 * Math.abs(Math.sin(t * 2))) * 200, 255], '15': [130, 255],
      '2F': [120], '33': [101], '42': [55, 20], '46': [24 + 40],
    };
    const have = [...Object.keys(values), '01', '02', '13'];
    if (pid === '00' || pid === '20' || pid === '40') {
      const base = parseInt(pid, 16), bits = [0, 0, 0, 0];
      for (const p of have) { const i = parseInt(p, 16) - base - 1; if (i >= 0 && i < 31) bits[i >> 3] |= 128 >> (i & 7); }
      if (base < 64) bits[3] |= 1;
      return bits;
    }
    return values[pid];
  }
}
