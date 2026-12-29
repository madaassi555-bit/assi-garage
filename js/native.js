// Connection to the Android app (android/). In a normal browser `app` is null.
// Bluetooth: app.btState() 'none' | 'denied' | 'off' | 'ready', app.btAsk(), app.btSettings(), app.btDevices(),
// app.btConnect(address), app.btSend(text), app.btClose(). Android answers through globalThis.btEvent(kind, value).
export const app = globalThis.NativeApp ?? null;

export const LATEST = 'https://github.com/madaassi555-bit/assi-garage/releases/latest';
export const APK = `${LATEST}/download/AssiGarage.apk`;

let listener = () => {};
globalThis.btEvent = (kind, value) => listener(kind, value);
export const onBluetooth = (fn) => { listener = fn; };
