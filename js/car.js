// The one connection to a car, shared by all screens.
import { app, onBluetooth } from './native.js';
import { Obd, ObdError } from './obd.js';
import { openSerial } from './serial.js';
import { SimCar } from './sim.js';
import { t } from './lang.js';

const LAST = 'assi.adapter';
export const car = { obd: null, demo: false };
let attempt = 0; // grows with every disconnect, so a connection that opens too late is dropped
export const lastAdapter = () => localStorage.getItem(LAST);

let onState = () => {};           // Bluetooth was allowed or switched on
export const onBluetoothState = (fn) => { onState = fn; };
let opened = null;                // waiting for the adapter to answer
onBluetooth((kind, value) => {
  if (kind === 'data') car.obd?.feed(value);
  else if (kind === 'open') opened?.(true);
  else if (kind === 'closed') { if (opened) opened(false); else disconnect(); }
  else if (kind === 'state') onState();
});

export function disconnect() {
  attempt++;
  const { obd } = car;
  car.obd = null;
  setDemo(false);
  obd?.close();
}

function setDemo(on) {
  car.demo = on;
  const bar = document.getElementById('demo');
  bar.hidden = !on;
  bar.textContent = t('تجربة: أرقام مش حقيقية. اكبس هون للخروج');
  bar.onclick = () => { disconnect(); location.reload(); };
}

// Errors: 'bluetooth' (adapter not reached), 'adapter', 'car', 'closed'.
export async function connect(address, progress) {
  disconnect();
  progress(1);
  const ok = await new Promise((done) => { opened = done; app.btConnect(address); });
  opened = null;
  if (!ok) throw new ObdError('bluetooth');
  await begin(new Obd({ send: (s) => app.btSend(s), close: () => app.btClose() }), progress);
  localStorage.setItem(LAST, address);
}

// The same from the website, in browsers that can.
export async function connectWeb(progress) {
  disconnect();
  const mine = attempt;
  progress(1);
  let obd = null;
  const link = await openSerial((s) => obd?.feed(s), () => { if (obd && car.obd === obd) disconnect(); });
  if (mine !== attempt) { link.close(); throw new ObdError('closed'); }
  obd = new Obd(link);
  await begin(obd, progress);
}

export async function connectDemo(progress, options) {
  disconnect();
  const sim = new SimCar(options);
  const obd = new Obd(sim);
  sim.feed = (s) => obd.feed(s);
  setDemo(true);
  await begin(obd, progress);
}

async function begin(obd, progress) {
  car.obd = obd;
  progress(2);
  try { await obd.start(); } catch (e) { if (car.obd === obd) disconnect(); throw e; }
}
