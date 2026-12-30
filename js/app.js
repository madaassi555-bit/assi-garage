import { app } from './native.js';
import { addScreens, go } from './ui.js';
import { homeScreen } from './home.js';
import { connectScreen } from './connect.js';
import { checkScreen, resultScreen } from './check.js';
import { sensorsScreen } from './live.js';
import { codeScreen, searchScreen } from './code.js';
import { batteryScreen, beltsScreen, clipsScreen, filterScreen, lampsScreen } from './parts.js';
import { shopScreen } from './shop.js';

addScreens({ home: homeScreen, connect: connectScreen, check: checkScreen, result: resultScreen,
  sensors: sensorsScreen, search: searchScreen, code: codeScreen, shop: shopScreen,
  clips: clipsScreen, filter: filterScreen, lamps: lampsScreen, battery: batteryScreen, belts: beltsScreen });
for (const old of ['assi.key', 'assi.find']) localStorage.removeItem(old); // keys typed in versions before 1.10
app?.btClose(); // the page was reloaded (language button): start without an old connection
go('home');

// Offline copy for the website only. The Android app already has every file inside.
if (!app) navigator.serviceWorker?.register('sw.js').catch(() => {});
