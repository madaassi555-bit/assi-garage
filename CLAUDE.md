# عاصي للمكيفات (Assi garage app)

App for a family garage (A/C, car electrics, maintenance, accessories, since 1955). The owner's child asks for the changes and is not a programmer:
simple words, no technical terms, do all the work yourself, one step at a time when only they can do something. Write in the language they use.

## Same app everywhere, one code
- **Android app** (does everything): check a car through a Bluetooth ELM327 adapter ("HH OBD Advanced", classic Bluetooth), clear faults, live values, code dictionary, shop page.
- **Website** (GitHub Pages, Android and iPhone): exactly the same screens as the app. The user wants all versions identical.
  Only when a car is needed it asks "iPhone or Android?" (`js/connect.js`, remembered). iPhone: type the code instead, because iPhones do not let websites use Bluetooth.
  Android: connects from the browser when it can (`js/serial.js`, Web Serial), and offers the app.
- The user removed customers, repair notes and reports. Do not add them back unless asked. New sections are planned.

## Names
Repository `madaassi555-bit/assi-garage` · APK `AssiGarage.apk` · Android id `app.assi.garage` (can never change) · storage keys start with `assi.`

## Where things are
- `js/home.js` SECTIONS: buttons of the home screen. A new section = one entry there + a screen file + a line in `js/app.js` + the file in `sw.js` FILES.
- `js/ui.js` moving between screens, `js/car.js` the connection, `js/connect.js` choosing the adapter, `js/obd.js` ELM327 reader, `js/sim.js` pretend car.
- `js/check.js` faults, `js/live.js` sensor names and the reading loop, `js/codes.js` meanings (Arabic and English side by side), `js/shop.js` services from the sign.
- `js/parts.js` sections "كبسات" (4 different shapes: a 3D drawing of the kind, `js/clips.js`, and the real picture after a press), "فلتر المكيف" (size in cm and 2 pictures), "لمبات الضو" (code, name and picture of the front bulbs, one or at most two for each light), "البطارية" (Ah, amps, size) and "قشاطات الموتور" (size of each belt like 6PK1230, what it turns, and a drawing with exactly its number of ribs), `js/gemini.js` questions to Gemini (free, hears speech, looks at pictures), `js/find.js` internet search with Firecrawl, `js/bulbs.js` chosen pictures of the common bulbs, `js/voice.js` microphone to WAV. The user does not want Google to open.
- `tools/make_pictures.py` draws the pictures (`img/*.svg`). The user found photos cut from the sign ugly: never use those again.
- `tools/make_clips.py` models the clips in 3D (`img/clips`). A new kind = a function there + a line in `js/clips.js`, `js/en.js`, `sw.js` and `kindOf` in `js/gemini.js` (the model describes the parts, the code picks the drawing).
- `tools/make_art.py` makes logo and icons: the car (redrawn by hand, round wheel) with the word عاصي under it, as the user asked. The sign photo stays only on the computer. The sign writes "السييارات" by mistake, the app writes "السيارات".

## Rules
- One check button only: the user did not want a separate "live readings" button. Live numbers are inside the check result.
- Every visible text goes through `t('...')` with its English in `js/en.js`. Arabic is Lebanese, words a mechanic uses.
- Never show "no faults" unless the car really said so (`sure` in `Obd.check`). Never leave an old live number on the screen. Pretend numbers always show the yellow bar.
- Clearing faults always asks first. Codes of one car company are never guessed.
- No outside libraries, fonts or pictures. The Android app may reach only our server and https pictures (`MainActivity`), and the microphone only after a press.
- Nobody types a key on a phone. `server/worker.js` runs on the user's free Cloudflare account (https://assi-garage.madaassi555.workers.dev) and holds both keys as secrets (`GEMINI_KEY`, `FIRECRAWL_KEY`). It is not published by GitHub: after changing it, the user pastes it in Cloudflare (Edit code > Deploy). Never put a key in the code, it is public.
- A filter size is shown only when all its numbers are really written in the page found (`checked` in `find.js`). Never guess a size. The same for bulb codes (`bulbs`), batteries and belts.
- Never replace or commit `private/android-key.txt`, never print it.
- `globalThis.appBack` closes the open screen for the phone's back button.

## Testing
- `python -m http.server 8123`, then `/test/` (reader and dictionary, must say ALL OK) and `/` > Check > Android > try without a car (whole app with the pretend car).
- A push to `main` builds, tests on a virtual phone (`android/test/phone.py`), and publishes the APK. A branch `android-something` builds without publishing. Results: branch `test-results`.
