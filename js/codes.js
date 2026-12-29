// Meaning of the fault codes, Arabic and English side by side: [Arabic, English].
// General codes only (the same in every car). Codes made by one car company are not guessed.
import { lang } from './lang.js';
const pick = (pair) => pair[lang === 'en' ? 1 : 0];

// Possible causes, written once and used by name.
const CAUSES = {
  wire: ['شريط مقطوع أو فيش مرتخي', 'Broken wire or loose plug'],
  sensor: ['الحساس نفسو خربان', 'The sensor itself is bad'],
  part: ['القطعة نفسها خربانة', 'The part itself is bad'],
  ecu: ['مشكلة بالكمبيوتر (نادراً، افحص الباقي قبل)', 'Fault in the computer (rare, check the rest first)'],
  fuse: ['فيوز أو ريليه', 'Fuse or relay'],
  leak: ['تنفيس هوا بعد حساس الهوا', 'Air leak after the air flow sensor'],
  maf: ['حساس الهوا (MAF) وسخ أو خربان', 'Dirty or bad air flow sensor (MAF)'],
  fuelp: ['ضغط بنزين ضعيف: طرمبة أو فلتر', 'Low fuel pressure: pump or filter'],
  fuelhi: ['ضغط البنزين عالي: منظّم الضغط', 'High fuel pressure: regulator'],
  inj: ['بخاخ مسكّر أو عم ينقّط', 'Blocked or leaking injector'],
  plug: ['بوجيه مستهلك', 'Worn spark plug'],
  coil: ['كويل خربان', 'Bad ignition coil'],
  comp: ['ضغط السلندر ضعيف (صبابات أو جوان)', 'Low compression (valves or gasket)'],
  o2: ['حساس أكسجين ضعيف', 'Weak oxygen sensor'],
  exh: ['تنفيس بالأكزوست', 'Exhaust leak'],
  cat: ['الدبو (الكاتاليزور) خربان', 'Bad catalytic converter'],
  misf: ['تقطيش قديم ضرّ الدبو', 'Old misfire damaged the converter'],
  oil: ['زيت ناقص أو وسخ', 'Low or dirty oil'],
  vvt: ['بخاخ/بلف تغيير التوقيت مسكّر', 'Stuck timing control valve (VVT)'],
  chain: ['جنزير أو قشاط التوقيت ممدود أو فالت', 'Stretched or slipped timing chain or belt'],
  thermo: ['ترموستات مفتوح على طول', 'Thermostat stuck open'],
  coolant: ['مي التبريد ناقصة أو فيها هوا', 'Low coolant or air in it'],
  fan: ['مروحة التبريد ما عم تشتغل', 'Cooling fan not working'],
  pump: ['طرمبة المي', 'Water pump'],
  rad: ['رادياتور مسدود', 'Blocked radiator'],
  egr: ['بلف EGR مسكّر بالكربون', 'EGR valve blocked by carbon'],
  cap: ['غطا البنزين مفتوح أو كاوتشوكو خربان', 'Fuel cap loose or its seal is bad'],
  purge: ['بلف بخار البنزين (Purge)', 'Purge valve'],
  hose: ['خرطوم مشقوق أو فالت', 'Cracked or loose hose'],
  throttle: ['بوابة الهوا (الثروتل) وسخة', 'Dirty throttle body'],
  pedal: ['حساس دعسة البنزين', 'Accelerator pedal sensor'],
  bat: ['بطارية ضعيفة أو كوستات مجنزرة', 'Weak battery or dirty terminals'],
  alt: ['الدينامو أو منظّم الشحن', 'Alternator or voltage regulator'],
  ground: ['شريط الأرضي مرتخي أو مجنزر', 'Loose or rusty ground cable'],
  gas: ['غاز المكيف ناقص (تهريب)', 'Low A/C gas (leak)'],
  gashi: ['ضغط المكيف عالي: كوندنسر وسخ أو مروحة واقفة', 'High A/C pressure: dirty condenser or fan stopped'],
  clutch: ['كلاتش كمبروسر المكيف', 'A/C compressor clutch'],
  atf: ['زيت الجير ناقص أو محروق', 'Low or burnt gearbox oil'],
  sol: ['سولونويد الجير', 'Gearbox solenoid'],
  gear: ['تآكل جوّا الجير', 'Wear inside the gearbox'],
  turbo: ['التيربو أو بلف التيربو', 'Turbo or its control valve'],
  ring: ['سنّ الحساس مكسور أو وسخ', 'Broken or dirty sensor ring'],
  bus: ['مشكلة بشرايط الشبكة بين الكمبيوترات', 'Fault in the network wires between computers'],
  power: ['الكمبيوتر التاني ما عم توصلو كهربا', 'The other computer has no power'],
  dpf: ['فلتر الديزل (DPF) مسكّر', 'Blocked diesel filter (DPF)'],
  adblue: ['AdBlue ناقص أو مش نضيف', 'AdBlue low or poor quality'],
  low: ['خزان البنزين كان شبه فاضي', 'Fuel tank was almost empty'],
  oilp: ['طرمبة الزيت أو تآكل بالمحرك', 'Oil pump or engine wear'],
  bulb: ['لمبة أو مفتاح الفرام', 'Brake light bulb or switch'],
  prog: ['الكمبيوتر بدو برمجة', 'The computer needs programming'],
  hv: ['خلايا بطارية الهايبرد ضعيفة', 'Weak hybrid battery cells'],
};

const TABLE = new Map();
const add = (code, ar, en, causes, danger = false) => TABLE.set(code, { name: [ar, en], causes: causes.split(' '), danger });
const up = (code, n) => code[0] + String(Number(code.slice(1)) + n).padStart(4, '0'); // these groups are numbered 0 to 9

// Kinds of electrical faults that repeat for every sensor, in the order of their code numbers.
const KIND = {
  c: ['عطل بدارة {}', '{}: circuit fault'], r: ['قراءة {} مش منطقية', '{}: reading out of range'],
  l: ['إشارة {} واطية', '{}: signal too low'], h: ['إشارة {} عالية', '{}: signal too high'], i: ['إشارة {} عم تقطّع', '{}: signal cuts in and out'],
  s: ['{} بطيء', '{}: slow'], n: ['{} ما عم يشتغل', '{}: no activity'], t: ['سخّان {}', '{}: heater circuit'],
};
function family(start, kinds, ar, en, causes) {
  [...kinds].forEach((k, n) => {
    if (k === '-') return;
    add(up(start, n), KIND[k][0].replace('{}', ar), KIND[k][1].replace('{}', en), k === 't' ? 'sensor fuse wire' : causes);
  });
}

family('P0100', 'crlhi', 'حساس كمية الهوا (MAF)', 'Air flow sensor (MAF)', 'maf wire leak');
family('P0105', 'crlhi', 'حساس ضغط الهوا (MAP)', 'Air pressure sensor (MAP)', 'sensor hose wire leak');
family('P0110', 'crlhi', 'حساس حرارة الهوا الداخل', 'Intake air temperature sensor', 'sensor wire');
family('P0115', 'crlhi', 'حساس حرارة المحرك', 'Engine temperature sensor', 'sensor wire coolant');
family('P0120', 'crlhi', 'حساس بوابة الهوا (الثروتل)', 'Throttle position sensor', 'sensor throttle wire');
family('P0220', 'crlhi', 'حساس الثروتل التاني / الدعسة', 'Throttle/pedal position sensor B', 'throttle pedal wire');
family('P0180', 'crlh', 'حساس حرارة البنزين', 'Fuel temperature sensor', 'sensor wire');
family('P0190', 'crlhi', 'حساس ضغط البنزين', 'Fuel rail pressure sensor', 'sensor wire fuelp');
family('P0195', 'crlhi', 'حساس حرارة الزيت', 'Oil temperature sensor', 'sensor wire');
family('P0235', 'crlh', 'حساس ضغط التيربو', 'Turbo pressure sensor', 'sensor hose wire');
family('P0325', 'crlhi', 'حساس الدق (Knock) 1', 'Knock sensor 1', 'sensor wire');
family('P0330', 'crlhi', 'حساس الدق (Knock) 2', 'Knock sensor 2', 'sensor wire');
family('P0335', 'crlhi', 'حساس الكرنك', 'Crankshaft position sensor', 'sensor wire ring');
family('P0340', 'crlhi', 'حساس الكامة (جهة 1)', 'Camshaft position sensor (bank 1)', 'sensor wire chain');
family('P0345', 'crlhi', 'حساس الكامة (جهة 2)', 'Camshaft position sensor (bank 2)', 'sensor wire chain');
family('P0365', 'crlhi', 'حساس الكامة التاني (جهة 1)', 'Camshaft position sensor B (bank 1)', 'sensor wire chain');
family('P0450', 'crlhi', 'حساس ضغط بخار البنزين', 'Fuel vapor pressure sensor', 'sensor wire hose');
family('P0460', 'crlhi', 'حساس مستوى البنزين', 'Fuel level sensor', 'sensor wire');
family('P0500', 'crlh', 'حساس سرعة السيارة', 'Vehicle speed sensor', 'sensor wire ring');
family('P0520', 'crlh', 'حساس ضغط الزيت', 'Oil pressure sensor', 'sensor oil wire');
family('P0530', 'crlh', 'حساس ضغط غاز المكيف', 'A/C gas pressure sensor', 'sensor gas wire');
family('P0532', 'l', 'حساس ضغط غاز المكيف', 'A/C gas pressure sensor', 'gas sensor wire');
family('P0533', 'h', 'حساس ضغط غاز المكيف', 'A/C gas pressure sensor', 'gashi sensor wire');
family('P0550', 'crlh', 'حساس ضغط الباور', 'Power steering pressure sensor', 'sensor wire');
family('P0705', 'crlhi', 'حساس وضعية الجير (P R N D)', 'Gear lever position sensor', 'sensor wire');
family('P0710', 'crlhi', 'حساس حرارة زيت الجير', 'Gearbox oil temperature sensor', 'sensor wire atf');
family('P0715', 'crn', 'حساس سرعة دخول الجير', 'Gearbox input speed sensor', 'sensor wire atf');
family('P0720', 'crn', 'حساس سرعة خروج الجير', 'Gearbox output speed sensor', 'sensor wire atf');

// Oxygen sensors: bank 1 and 2, three places each.
[['P0130', 1, 1], ['P0136', 1, 2], ['P0142', 1, 3], ['P0150', 2, 1], ['P0156', 2, 2], ['P0162', 2, 3]].forEach(([start, bank, place]) => {
  const ar = `حساس الأكسجين (جهة ${bank}، رقم ${place})`, en = `Oxygen sensor (bank ${bank}, sensor ${place})`;
  family(start, 'clhsnt', ar, en, 'sensor wire exh');
});
[['P0030', 1, 1], ['P0036', 1, 2], ['P0050', 2, 1], ['P0056', 2, 2]].forEach(([start, bank, place]) => {
  const ar = `سخّان حساس الأكسجين (جهة ${bank}، رقم ${place})`, en = `Oxygen sensor heater (bank ${bank}, sensor ${place})`;
  family(start, 'clh', ar, en, 'sensor fuse wire');
});

// One code per cylinder.
add('P0300', 'تقطيش بأكتر من سلندر', 'Misfire in several cylinders', 'plug coil leak fuelp comp');
for (let n = 1; n <= 12; n++) {
  add(up('P0300', n), `تقطيش بالسلندر رقم ${n}`, `Misfire in cylinder ${n}`, 'plug coil inj comp');
  add(up('P0200', n), `عطل بدارة بخاخ السلندر ${n}`, `Injector circuit, cylinder ${n}`, 'wire inj ecu');
  add(up('P0350', n), `عطل بدارة كويل السلندر ${n}`, `Ignition coil circuit, cylinder ${n}`, 'coil wire ecu');
}
for (let n = 1; n <= 8; n++) {
  const code = (k) => up('P0261', (n - 1) * 3 + k);
  add(code(0), `إشارة بخاخ السلندر ${n} واطية`, `Injector signal too low, cylinder ${n}`, 'wire inj');
  add(code(1), `إشارة بخاخ السلندر ${n} عالية`, `Injector signal too high, cylinder ${n}`, 'wire inj');
  add(code(2), `السلندر ${n} أضعف من الباقي`, `Cylinder ${n} is weaker than the others`, 'inj comp plug');
}

// code | Arabic | English | causes | ! = do not drive
`P0010|عطل بدارة بلف توقيت كامة السحب (جهة 1)|Intake cam timing valve circuit (bank 1)|vvt wire
P0011|توقيت كامة السحب متقدم زيادة (جهة 1)|Intake cam timing too advanced (bank 1)|oil vvt chain
P0012|توقيت كامة السحب متأخر زيادة (جهة 1)|Intake cam timing too late (bank 1)|oil vvt chain
P0013|عطل بدارة بلف توقيت كامة العادم (جهة 1)|Exhaust cam timing valve circuit (bank 1)|vvt wire
P0014|توقيت كامة العادم متقدم زيادة (جهة 1)|Exhaust cam timing too advanced (bank 1)|oil vvt chain
P0015|توقيت كامة العادم متأخر زيادة (جهة 1)|Exhaust cam timing too late (bank 1)|oil vvt chain
P0016|الكرنك والكامة مش راكبين على بعض (جهة 1، حساس A)|Crank and cam do not match (bank 1, sensor A)|chain vvt sensor
P0017|الكرنك والكامة مش راكبين على بعض (جهة 1، حساس B)|Crank and cam do not match (bank 1, sensor B)|chain vvt sensor
P0018|الكرنك والكامة مش راكبين على بعض (جهة 2، حساس A)|Crank and cam do not match (bank 2, sensor A)|chain vvt sensor
P0019|الكرنك والكامة مش راكبين على بعض (جهة 2، حساس B)|Crank and cam do not match (bank 2, sensor B)|chain vvt sensor
P0020|عطل بدارة بلف توقيت كامة السحب (جهة 2)|Intake cam timing valve circuit (bank 2)|vvt wire
P0021|توقيت كامة السحب متقدم زيادة (جهة 2)|Intake cam timing too advanced (bank 2)|oil vvt chain
P0022|توقيت كامة السحب متأخر زيادة (جهة 2)|Intake cam timing too late (bank 2)|oil vvt chain
P0068|كمية الهوا ما بتطابق فتحة الثروتل|Air amount does not match the throttle|leak throttle maf
P0087|ضغط البنزين واطي كتير|Fuel rail pressure too low|fuelp sensor inj
P0088|ضغط البنزين عالي كتير|Fuel rail pressure too high|fuelhi sensor
P0089|منظّم ضغط البنزين ما عم يشتغل منيح|Fuel pressure regulator performance|fuelhi fuelp
P0125|المحرك ما عم يحمى كفاية|Engine not warm enough for normal running|thermo sensor coolant
P0126|حرارة المحرك مش ثابتة كفاية|Engine temperature not steady enough|thermo sensor coolant
P0128|المحرك بارد زيادة: الترموستات|Engine stays too cold: thermostat|thermo coolant sensor
P0170|خلطة الهوا والبنزين غلط (جهة 1)|Fuel mixture fault (bank 1)|leak maf fuelp o2
P0171|الخلطة فقيرة: هوا كتير أو بنزين قليل (جهة 1)|Mixture too lean (bank 1)|leak maf fuelp exh
P0172|الخلطة غنية: بنزين كتير (جهة 1)|Mixture too rich (bank 1)|inj fuelhi maf o2
P0173|خلطة الهوا والبنزين غلط (جهة 2)|Fuel mixture fault (bank 2)|leak maf fuelp o2
P0174|الخلطة فقيرة: هوا كتير أو بنزين قليل (جهة 2)|Mixture too lean (bank 2)|leak maf fuelp exh
P0175|الخلطة غنية: بنزين كتير (جهة 2)|Mixture too rich (bank 2)|inj fuelhi maf o2
P0200|عطل بدارة البخاخات|Injector circuit fault|wire inj ecu
P0217|المحرك حامي كتير|Engine overheating|coolant fan thermo pump rad|!
P0218|الجير حامي كتير|Gearbox overheating|atf rad gear|!
P0219|المحرك دار أسرع من المسموح|Engine went over its speed limit|sensor throttle
P0230|عطل بدارة طرمبة البنزين|Fuel pump circuit fault|fuse wire part
P0231|إشارة طرمبة البنزين واطية|Fuel pump circuit too low|fuse wire part
P0232|إشارة طرمبة البنزين عالية|Fuel pump circuit too high|fuse wire
P0234|ضغط التيربو زايد|Too much turbo pressure|turbo hose sensor
P0243|عطل بدارة بلف التيربو|Turbo wastegate valve circuit|turbo wire
P0299|ضغط التيربو ضعيف|Turbo pressure too low|hose turbo sensor
P0313|تقطيش والبنزين قليل|Misfire with low fuel|low fuelp
P0316|تقطيش أول ما يدور المحرك|Misfire right after start|plug coil inj comp
P0320|عطل بإشارة دوران المحرك|Engine speed input circuit|sensor wire ring
P0350|عطل بدارة الكويلات|Ignition coil circuit|coil wire ecu
P0380|عطل بدارة شمعات التحماية (ديزل)|Glow plug circuit (diesel)|part fuse wire
P0400|عطل بمرور غاز EGR|EGR flow fault|egr hose sensor
P0401|غاز EGR قليل|EGR flow too low|egr sensor hose
P0402|غاز EGR كتير|EGR flow too high|egr sensor
P0403|عطل بدارة بلف EGR|EGR valve circuit|egr wire
P0404|بلف EGR ما عم يفتح ويسكر منيح|EGR valve range or performance|egr wire
P0405|إشارة حساس EGR واطية|EGR sensor signal too low|egr wire
P0406|إشارة حساس EGR عالية|EGR sensor signal too high|egr wire
P0410|عطل بنظام الهوا الإضافي للأكزوست|Secondary air system fault|part hose fuse
P0411|كمية الهوا الإضافي غلط|Secondary air flow incorrect|part hose fuse
P0420|الدبو (الكاتاليزور) ضعيف (جهة 1)|Catalytic converter weak (bank 1)|cat exh o2 misf
P0421|الدبو الأول ضعيف وقت التحماية (جهة 1)|Warm-up converter weak (bank 1)|cat exh o2 misf
P0430|الدبو (الكاتاليزور) ضعيف (جهة 2)|Catalytic converter weak (bank 2)|cat exh o2 misf
P0440|عطل بنظام بخار البنزين|Fuel vapor system fault|cap purge hose
P0441|مرور بخار البنزين غلط|Fuel vapor purge flow incorrect|purge hose
P0442|تنفيس صغير ببخار البنزين|Small fuel vapor leak|cap hose purge
P0443|عطل بدارة بلف البخار (Purge)|Purge valve circuit|purge wire
P0446|عطل بتهواية نظام البخار|Vapor vent control fault|part hose wire
P0455|تنفيس كبير ببخار البنزين|Large fuel vapor leak|cap hose purge
P0456|تنفيس صغير كتير ببخار البنزين|Very small fuel vapor leak|cap hose purge
P0457|تنفيس بخار: غطا البنزين|Vapor leak: fuel cap loose or off|cap hose
P0480|عطل بدارة مروحة التبريد 1|Cooling fan 1 circuit|fuse fan wire
P0481|عطل بدارة مروحة التبريد 2|Cooling fan 2 circuit|fuse fan wire
P0482|عطل بدارة مروحة التبريد 3|Cooling fan 3 circuit|fuse fan wire
P0505|عطل بنظام السلانسيه (الدوران البطيء)|Idle control system fault|throttle leak part
P0506|السلانسيه أوطى من اللازم|Idle speed too low|throttle leak plug
P0507|السلانسيه أعلى من اللازم|Idle speed too high|leak throttle
P0524|ضغط الزيت واطي كتير|Engine oil pressure too low|oil oilp sensor|!
P0534|غاز المكيف ناقص|A/C gas charge loss|gas sensor
P0560|عطل بفولت السيارة|System voltage fault|bat alt ground
P0561|فولت السيارة مش ثابت|System voltage unstable|bat alt ground
P0562|فولت السيارة واطي|System voltage too low|alt bat ground
P0563|فولت السيارة عالي|System voltage too high|alt bat
P0571|عطل بمفتاح الفرام|Brake switch circuit|bulb wire
P0600|عطل بالاتصال جوّا الكمبيوتر|Computer communication fault|wire ecu
P0601|خطأ بذاكرة الكمبيوتر|Computer memory checksum error|prog ecu bat
P0602|الكمبيوتر مش مبرمج|Computer not programmed|prog
P0603|خطأ بالذاكرة المحفوظة بالكمبيوتر|Computer keep-alive memory error|bat fuse ecu
P0604|خطأ بذاكرة الكمبيوتر (RAM)|Computer RAM error|ecu bat
P0605|خطأ بذاكرة الكمبيوتر (ROM)|Computer ROM error|ecu prog
P0606|عطل بمعالج الكمبيوتر|Computer processor fault|ecu bat ground
P0615|عطل بدارة ريليه المارش|Starter relay circuit|fuse wire part
P0620|عطل بدارة التحكم بالدينامو|Alternator control circuit|alt wire
P0621|عطل بدارة لمبة الشحن|Charging light circuit|alt wire
P0622|عطل بدارة تحريض الدينامو|Alternator field control circuit|alt wire
P0627|عطل بدارة التحكم بطرمبة البنزين|Fuel pump control circuit open|fuse wire part
P0638|موتور الثروتل ما عم يتحرك صح|Throttle motor range or performance|throttle wire
P0641|عطل بفولت الحساسات (5 فولت)|Sensor supply voltage circuit|wire sensor ecu
P0645|عطل بدارة ريليه كلاتش المكيف|A/C clutch relay circuit|fuse clutch wire
P0646|إشارة ريليه كلاتش المكيف واطية|A/C clutch relay signal too low|fuse clutch wire
P0647|إشارة ريليه كلاتش المكيف عالية|A/C clutch relay signal too high|fuse clutch wire
P0650|عطل بدارة لمبة المحرك|Engine light circuit|wire part
P0685|عطل بريليه كهربا الكمبيوتر|Computer power relay circuit|fuse wire bat
P0691|إشارة مروحة التبريد 1 واطية|Cooling fan 1 signal too low|fuse fan wire
P0692|إشارة مروحة التبريد 1 عالية|Cooling fan 1 signal too high|fuse fan wire
P0700|في عطل بالجير: افحص كمبيوتر الجير|Gearbox fault: check the gearbox computer|atf sol wire
P0730|نسبة الغيار غلط (الجير عم يزحّط)|Wrong gear ratio (slipping)|atf sol gear
P0731|نسبة الغيار الأول غلط|Gear 1 wrong ratio|atf sol gear
P0732|نسبة الغيار التاني غلط|Gear 2 wrong ratio|atf sol gear
P0733|نسبة الغيار التالت غلط|Gear 3 wrong ratio|atf sol gear
P0734|نسبة الغيار الرابع غلط|Gear 4 wrong ratio|atf sol gear
P0735|نسبة الغيار الخامس غلط|Gear 5 wrong ratio|atf sol gear
P0736|نسبة غيار الرجوع غلط|Reverse wrong ratio|atf sol gear
P0740|عطل بدارة كلاتش الكونفرتر|Torque converter clutch circuit|sol atf wire
P0741|كلاتش الكونفرتر ما عم يمسك|Torque converter clutch not holding|atf sol gear
P0742|كلاتش الكونفرتر ما عم يفلت|Torque converter clutch stuck on|sol atf gear
P0743|عطل كهربا بكلاتش الكونفرتر|Torque converter clutch electrical fault|sol wire
P0745|عطل بسولونويد ضغط الجير|Gearbox pressure solenoid fault|sol atf wire
P0748|عطل كهربا بسولونويد ضغط الجير|Gearbox pressure solenoid electrical fault|sol wire
P0750|عطل بسولونويد الغيار A|Shift solenoid A fault|sol atf wire
P0753|عطل كهربا بسولونويد الغيار A|Shift solenoid A electrical fault|sol wire
P0755|عطل بسولونويد الغيار B|Shift solenoid B fault|sol atf wire
P0758|عطل كهربا بسولونويد الغيار B|Shift solenoid B electrical fault|sol wire
P0760|عطل بسولونويد الغيار C|Shift solenoid C fault|sol atf wire
P0763|عطل كهربا بسولونويد الغيار C|Shift solenoid C electrical fault|sol wire
P0765|عطل بسولونويد الغيار D|Shift solenoid D fault|sol atf wire
P0780|عطل بتبديل الغيارات|Gear shift fault|atf sol gear
P0A80|بطارية الهايبرد بدها تغيير|Hybrid battery needs replacing|hv
P2002|فلتر الديزل ضعيف (جهة 1)|Diesel filter efficiency low (bank 1)|dpf sensor exh
P2096|الخلطة فقيرة بعد الدبو (جهة 1)|Mixture lean after the converter (bank 1)|exh o2 leak
P2097|الخلطة غنية بعد الدبو (جهة 1)|Mixture rich after the converter (bank 1)|o2 inj fuelhi
P2100|دارة موتور الثروتل مقطوعة|Throttle motor circuit open|throttle fuse wire
P2101|موتور الثروتل ما عم يشتغل صح|Throttle motor performance|throttle wire
P2106|الثروتل شغّال بقوة محدودة للحماية|Throttle limited to low power for safety|throttle pedal wire
P2111|الثروتل معلّق مفتوح|Throttle stuck open|throttle part
P2112|الثروتل معلّق مسكّر|Throttle stuck closed|throttle part
P2119|بوابة الثروتل ما بترجع مظبوط|Throttle does not return correctly|throttle part
P2122|إشارة دعسة البنزين D واطية|Pedal sensor D signal too low|pedal wire
P2123|إشارة دعسة البنزين D عالية|Pedal sensor D signal too high|pedal wire
P2127|إشارة دعسة البنزين E واطية|Pedal sensor E signal too low|pedal wire
P2128|إشارة دعسة البنزين E عالية|Pedal sensor E signal too high|pedal wire
P2135|حساسين الثروتل مش متطابقين|Throttle sensors A and B do not match|throttle wire
P2138|حساسين الدعسة مش متطابقين|Pedal sensors D and E do not match|pedal wire
P2181|نظام التبريد ما عم يشتغل منيح|Cooling system performance|thermo coolant sensor
P2187|الخلطة فقيرة عالسلانسيه (جهة 1)|Mixture lean at idle (bank 1)|leak maf fuelp
P2188|الخلطة غنية عالسلانسيه (جهة 1)|Mixture rich at idle (bank 1)|inj purge fuelhi
P2189|الخلطة فقيرة عالسلانسيه (جهة 2)|Mixture lean at idle (bank 2)|leak maf fuelp
P2190|الخلطة غنية عالسلانسيه (جهة 2)|Mixture rich at idle (bank 2)|inj purge fuelhi
P2195|حساس الأكسجين عالق على فقير (جهة 1، رقم 1)|Oxygen sensor stuck lean (bank 1, sensor 1)|leak o2 exh fuelp
P2196|حساس الأكسجين عالق على غني (جهة 1، رقم 1)|Oxygen sensor stuck rich (bank 1, sensor 1)|o2 inj fuelhi
P2197|حساس الأكسجين عالق على فقير (جهة 2، رقم 1)|Oxygen sensor stuck lean (bank 2, sensor 1)|leak o2 exh fuelp
P2198|حساس الأكسجين عالق على غني (جهة 2، رقم 1)|Oxygen sensor stuck rich (bank 2, sensor 1)|o2 inj fuelhi
P2263|التيربو ما عم يعطي الضغط المطلوب|Turbo boost performance|turbo hose sensor
P2270|حساس الأكسجين عالق على فقير (جهة 1، رقم 2)|Oxygen sensor stuck lean (bank 1, sensor 2)|o2 exh
P2271|حساس الأكسجين عالق على غني (جهة 1، رقم 2)|Oxygen sensor stuck rich (bank 1, sensor 2)|o2 inj
P2452|عطل بدارة حساس ضغط فلتر الديزل|Diesel filter pressure sensor circuit|sensor hose wire
P2463|فلتر الديزل معبّى سخام|Diesel filter full of soot|dpf sensor egr
P203F|سائل AdBlue ناقص|AdBlue level too low|adblue sensor
P20EE|تنضيف العادم (SCR) ضعيف (جهة 1)|SCR exhaust cleaning weak (bank 1)|adblue sensor part
U0001|عطل بشبكة الكمبيوترات (CAN)|Computer network fault (CAN)|bus power
U0073|شبكة الكمبيوترات واقفة|Computer network is off|bus power
U0100|ما في اتصال مع كمبيوتر المحرك|No contact with the engine computer|power bus fuse
U0101|ما في اتصال مع كمبيوتر الجير|No contact with the gearbox computer|power bus fuse
U0121|ما في اتصال مع كمبيوتر الـ ABS|No contact with the ABS computer|power bus fuse
U0131|ما في اتصال مع كمبيوتر الباور|No contact with the power steering computer|power bus fuse
U0140|ما في اتصال مع كمبيوتر الكهربا (BCM)|No contact with the body computer (BCM)|power bus fuse
U0151|ما في اتصال مع كمبيوتر الإيرباغ|No contact with the airbag computer|power bus fuse
U0155|ما في اتصال مع التابلو|No contact with the instrument panel|power bus fuse
U0164|ما في اتصال مع كمبيوتر المكيف|No contact with the A/C computer|power bus fuse`.split('\n').forEach((line) => {
  const [code, ar, en, causes, danger] = line.split('|');
  add(code, ar, en, causes, danger === '!');
});

// What part of the car a general code is about, for codes that are not in the table.
const AREAS = [
  [/^P0[0-2]/, ['نظام الهوا والبنزين', 'Air and fuel system']], [/^P03/, ['نظام الشرار', 'Ignition system']],
  [/^P04/, ['نظام العادم والتلوث', 'Exhaust and emissions']], [/^P05/, ['السرعة، السلانسيه والكهربا', 'Speed, idle and electrical']],
  [/^P06/, ['كمبيوتر السيارة', 'Car computer']], [/^P0[7-9]/, ['علبة الجير', 'Gearbox']], [/^P0[A-F]/, ['نظام الهايبرد', 'Hybrid system']],
  [/^P/, ['المحرك أو الجير', 'Engine or gearbox']], [/^C/, ['الفرام، الدركسيون والتعليق', 'Brakes, steering and suspension']],
  [/^B/, ['كهربا الغرفة، المكيف والإيرباغ', 'Body electrics, A/C and airbag']], [/^U/, ['الاتصال بين الكمبيوترات', 'Network between computers']],
];

// "p 0301", "0301" and Arabic digits are all fine. Returns null when it cannot be a code.
export function cleanCode(text) {
  let s = text.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).toUpperCase().replace(/[\s-]/g, '');
  if (/^[0-3][0-9A-F]{3}$/.test(s)) s = 'P' + s;
  return /^[PCBU][0-3][0-9A-F]{3}$/.test(s) ? s : null;
}

// P1xxx, P30xx-P33xx and most C1/C2, B1/B2, U1/U2 codes have a different meaning in every company.
const isCompany = (c) => /^[PCBU]1/.test(c) || /^P3[0-3]/.test(c) || /^[CBU]2/.test(c);

export function explain(code) {
  const hit = TABLE.get(code);
  const area = pick(AREAS.find(([re]) => re.test(code))[1]);
  if (!hit) return { code, known: false, company: isCompany(code), area, name: area, causes: [], danger: false };
  return { code, known: true, company: false, area, name: pick(hit.name), causes: hit.causes.map((c) => pick(CAUSES[c])), danger: hit.danger };
}

const plain = (s) => s.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
// Search by part of a code or by words of its meaning, in both languages.
export function search(text, limit = 30) {
  const q = plain(text.trim()).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  if (q.length < 2) return [];
  const code = q.replace(/[\s-]/g, '').toUpperCase();
  const words = q.split(/\s+/);
  const byCode = [], byName = [];
  for (const [key, { name }] of TABLE) {
    if (key.startsWith(code) || key.slice(1).startsWith(code)) byCode.push(key);
    else if (words.every((w) => plain(name[0]).includes(w) || plain(name[1]).includes(w))) byName.push(key);
  }
  return [...byCode.sort(), ...byName.sort()].slice(0, limit).map(explain);
}

export const tableForTests = { TABLE, CAUSES };
