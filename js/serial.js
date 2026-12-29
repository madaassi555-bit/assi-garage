// Bluetooth from the website itself, in browsers that allow it (Chrome's Web Serial). iPhones never do.
export const canSerial = () => !!navigator.serial;
const SERIAL = '00001101-0000-1000-8000-00805f9b34fb'; // Bluetooth serial port

// Shows the browser's own list of adapters and opens the chosen one. Must start from a press on a button.
// Resolves with { send, close }. Errors: 'cancel' (nothing chosen), 'bluetooth' (not reached).
export async function openSerial(onData, onLost, limit = 25000) {
  const fail = (code) => Object.assign(new Error(code), { code });
  let port;
  try { port = await navigator.serial.requestPort({ filters: [{ bluetoothServiceClassId: SERIAL }] }); } catch { throw fail('cancel'); }
  let timer;
  const opening = port.open({ baudRate: 38400 });
  try {
    await Promise.race([opening, new Promise((ok, no) => { timer = setTimeout(() => no(fail('bluetooth')), limit); })]);
  } catch {
    opening.then(() => port.close()).catch(() => {}); // it may still open later
    throw fail('bluetooth');
  } finally { clearTimeout(timer); }

  const reader = port.readable.getReader(), writer = port.writable.getWriter();
  const letters = new TextDecoder('latin1'), bytes = new TextEncoder();
  let closed = false;
  (async () => {
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        onData(letters.decode(value));
      }
    } catch { /* unplugged or out of reach */ }
    reader.releaseLock();
    writer.releaseLock();
    port.close().catch(() => {});
    if (!closed) { closed = true; onLost(); }
  })();
  const close = () => { if (!closed) { closed = true; reader.cancel().catch(() => {}); } };
  return { send: (text) => { if (!closed) writer.write(bytes.encode(text)).catch(() => reader.cancel().catch(() => {})); }, close };
}
