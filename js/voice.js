// Records the microphone and turns it into a small WAV, a format every phone can make and Gemini accepts.
const LONGEST = 20000, RATE = 16000;
const fail = (code) => Object.assign(new Error(code), { code });

// Resolves when recording has started: { stop(), cancel(), done }. done gives base64 WAV. Errors: 'mic' | 'silent' | 'cancel'
export async function record() {
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch (e) { throw fail('mic'); }
  const pieces = [];
  let cancelled = false, timer;
  try {
    const rec = new MediaRecorder(stream);
    const done = new Promise((ok, no) => {
      rec.ondataavailable = (e) => { if (e.data.size) pieces.push(e.data); };
      rec.onerror = () => no(fail('mic'));
      rec.onstop = () => {
        clearTimeout(timer);
        stream.getTracks().forEach((x) => x.stop());
        if (cancelled) no(fail('cancel')); else toWav(new Blob(pieces, { type: rec.mimeType })).then(ok, no);
      };
    });
    done.catch(() => {}); // the caller handles it
    rec.start();
    const stop = () => { if (rec.state !== 'inactive') rec.stop(); };
    timer = setTimeout(stop, LONGEST);
    return { stop, cancel: () => { cancelled = true; stop(); }, done };
  } catch (e) {
    stream.getTracks().forEach((x) => x.stop());
    throw fail('mic');
  }
}

async function toWav(blob) {
  const ctx = new (globalThis.AudioContext ?? globalThis.webkitAudioContext)();
  let sound;
  try { sound = await ctx.decodeAudioData(await blob.arrayBuffer()); } catch (e) { throw fail('silent'); } finally { ctx.close(); }
  const off = new OfflineAudioContext(1, Math.ceil(sound.duration * RATE), RATE);
  const src = off.createBufferSource();
  src.buffer = sound; src.connect(off.destination); src.start();
  return wav((await off.startRendering()).getChannelData(0));
}

export function wav(samples) {
  let loudest = 0;
  for (const s of samples) loudest = Math.max(loudest, Math.abs(s));
  if (loudest < 0.01 || samples.length < RATE / 3) throw fail('silent');
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const word = (at, s) => { for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i)); };
  word(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); word(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  word(36, 'data'); view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  const bytes = new Uint8Array(view.buffer);
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}
