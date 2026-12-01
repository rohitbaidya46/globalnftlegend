// Sky Legend Flight: kid-friendly home screen, voice-guided Flight School, "my state's airports",
// career guide and NLT Points (shared with Ridge Rush; claimable as NLT tokens through the WEB3 screen).
(function () {
  'use strict';
  var FS = window.FS, U = FS.U, D2R = U.D2R, R2D = U.R2D, FT = U.FT, KT = U.KT;
  var $ = function (id) { return document.getElementById(id); };
  var KEY = 'skylegend.school', st = load() || { lang: 'en', voice: true, done: {}, home: 'VABB' };
  if (!st.langSet) { st.lang = 'en'; st.langSet = 1; }      // English by default (Hindi with the language button)
  function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { } }
  function t(o) { return typeof o === 'string' ? o : (o[st.lang] || o.en); }
  var PLACES = null;
  fetch('data/places.json').then(function (r) { return r.json(); }).then(function (p) { PLACES = p; }).catch(function () { PLACES = { regions: {}, countries: {} }; });

  // ================================================================== voice (built into the browser, free, works offline on most phones)
  var Voice = FS.Voice = {
    say: function (text) {
      if (!st.voice || !window.speechSynthesis) return;
      try {
        speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(text.replace(/[🛫🛬✈️🚁🎉👍⭐🪙👉]/g, '')), want = st.lang === 'hi' ? 'hi' : 'en';
        var vs = speechSynthesis.getVoices(), v = vs.find(function (x) { return x.lang && x.lang.toLowerCase().indexOf(want === 'hi' ? 'hi' : 'en-in') === 0; }) || vs.find(function (x) { return x.lang && x.lang.toLowerCase().indexOf(want) === 0; });
        if (v) u.voice = v; u.lang = want === 'hi' ? 'hi-IN' : 'en-IN'; u.rate = 0.95; u.pitch = 1.05;
        speechSynthesis.speak(u);
      } catch (e) { }
    }
  };
  if (window.speechSynthesis) speechSynthesis.onvoiceschanged = function () { };

  // ================================================================== NLT Points (one wallet for all Global NFT Legend games)
  var Points = FS.Points = {
    get: function () { try { var d = JSON.parse(localStorage.getItem('ridgerush.save')) || {}; return d.coins || 0; } catch (e) { return 0; } },
    add: function (n, why) {
      if (!(n > 0)) return;
      try {
        var d = JSON.parse(localStorage.getItem('ridgerush.save')) || { version: 1, coins: 0, totalCoinsEarned: 0 };
        d.coins = (d.coins || 0) + n; d.totalCoinsEarned = (d.totalCoinsEarned || 0) + n; d.lastModified = Date.now();
        localStorage.setItem('ridgerush.save', JSON.stringify(d));
        // signed in with a wallet in Ridge Rush? report the points so they can be claimed as NLT tokens
        if (d.web3Token) fetch('/api/earn', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + d.web3Token }, body: JSON.stringify({ points: n, source: 'flight' }) }).catch(function () { });
      } catch (e) { }
      FS.ui.toast('🪙 +' + n + ' NLT Points' + (why ? ' · ' + why : ''), 3.5);
      refreshPoints();
    }
  };
  function refreshPoints() { var el = $('ptsHome'); if (el) el.textContent = Points.get().toLocaleString('en-US'); var b = $('btnPts'); if (b) b.textContent = '🪙 ' + Points.get().toLocaleString('en-US'); }

  // ================================================================== Flight School lessons
  // Each step: what the instructor says (Hindi + English), which button to highlight, and when it is done.
  function hl(sel) { return sel; }
  var L = [
    { id: 'takeoff', icon: '🛫', pts: 100, title: { hi: 'पहली उड़ान: टेकऑफ़', en: 'First flight: take off' }, ac: 'trainer', start: 'runway',
      steps: [
        { say: { hi: 'नमस्ते पायलट! मैं आपका फ़्लाइट इंस्ट्रक्टर हूँ। आज हम पहली बार उड़ेंगे। आप रनवे पर हो।', en: 'Hello pilot! I am your flight instructor. Today is your first flight. You are on the runway.' }, wait: 4 },
        { say: { hi: 'सबसे पहले पार्किंग ब्रेक छोड़ो। चमकते हुए P-BRK बटन को दबाओ, या कीबोर्ड पर P दबाओ।', en: 'First, release the parking brake. Press the glowing P-BRK button, or P on the keyboard.' }, glow: '#quick [data-k=park]', done: function (s) { return !s.parking; } },
        { say: { hi: 'बहुत बढ़िया! अब दाईं तरफ़ वाले थ्रस्ट लीवर को पूरा ऊपर करो, या Shift और प्लस दबाओ। इंजन पूरी ताकत से चलेगा।', en: 'Great! Now push the thrust lever on the right all the way up, or press Shift and plus. Full power!' }, glow: '#thrBox', done: function (s) { return s.thr > 0.9; } },
        { say: { hi: 'हवाई जहाज़ तेज़ हो रहा है। ऊपर स्पीड देखो। जब स्पीड 55 नॉट हो जाए, तब स्टिक को नीचे खींचो, या नीचे वाला तीर दबाओ।', en: 'We are speeding up. Watch the speed at the top. At 55 knots, pull the stick down, or press the down arrow.' }, glow: '#stick', done: function (s) { return !s.onGround && s.agl > 5; } },
        { say: { hi: 'वाह! आप उड़ रहे हो! नाक को थोड़ा ऊपर रखो और 500 फ़ीट तक चढ़ो।', en: 'Wow, you are flying! Keep the nose a little up and climb to 500 feet.' }, done: function (s) { return s.agl > 500 * FT; } },
        { say: { hi: 'शाबाश! आपकी पहली टेकऑफ़ पूरी हुई। असली पायलट भी यही करते हैं: ब्रेक छोड़ो, पूरी ताकत, सही स्पीड पर नाक ऊपर।', en: 'Well done! Your first takeoff is complete. Real pilots do exactly this: brakes off, full power, nose up at the right speed.' }, end: true }
      ] },
    { id: 'turns', icon: '↩️', pts: 100, title: { hi: 'मुड़ना और ऊँचाई बदलना', en: 'Turns and height' }, ac: 'trainer', air: 2500,
      steps: [
        { say: { hi: 'अब हम हवा में हैं, 2500 फ़ीट पर। हवाई जहाज़ को मोड़ने के लिए पंख को झुकाते हैं, इसे बैंक कहते हैं।', en: 'We are in the air at 2,500 feet. To turn, we tilt the wings. This is called banking.' }, wait: 5 },
        { say: { hi: 'स्टिक को बाईं तरफ़ ले जाओ, या बायाँ तीर दबाओ, जब तक पंख 20 डिग्री न झुक जाए।', en: 'Move the stick left, or press the left arrow, until the wings tilt about 20 degrees.' }, glow: '#stick', done: function (s) { return s.ph < -15 * D2R; } },
        { say: { hi: 'देखो, हवाई जहाज़ बाईं तरफ़ मुड़ रहा है! अब स्टिक को दाईं तरफ़ ले जाकर पंख सीधे करो।', en: 'Look, we are turning left! Now move the stick right to level the wings.' }, glow: '#stick', done: function (s) { return Math.abs(s.ph) < 4 * D2R; } },
        { say: { hi: 'अब 3000 फ़ीट तक चढ़ो। स्टिक थोड़ा नीचे खींचो।', en: 'Now climb to 3,000 feet. Pull the stick down a little.' }, glow: '#stick', done: function (s) { return s.h / FT > 3000 + s.ground / FT; } },
        { say: { hi: 'बढ़िया! अब नाक को सीधा करो ताकि ऊँचाई बनी रहे। ऊपर क्लाइम्ब ज़ीरो के पास रखो।', en: 'Great! Now level the nose to hold height. Keep the climb number near zero.' }, done: function (s) { return Math.abs(s.vs) < 300; } },
        { say: { hi: 'शानदार! आपने मुड़ना और ऊँचाई बदलना सीख लिया।', en: 'Excellent! You learned to turn and change height.' }, end: true }
      ] },
    { id: 'autopilot', icon: '🤖', pts: 120, title: { hi: 'ऑटोपायलट चलाना और बंद करना', en: 'Use and break the autopilot' }, ac: 'jet', air: 5000,
      steps: [
        { say: { hi: 'बड़े हवाई जहाज़ में पायलट ऑटोपायलट की मदद लेते हैं। ये बटन दाईं तरफ़ के पैनल में हैं।', en: 'Airline pilots use the autopilot. Its buttons are in the panel on the right.' }, wait: 4, panel: true },
        { say: { hi: 'ALT के प्लस बटन से ऊँचाई 7000 फ़ीट करो।', en: 'Use the ALT plus button to set 7,000 feet.' }, glow: '[data-fcu="alt+"]', panel: true, done: function (s) { return s.ap.alt >= 7000; } },
        { say: { hi: 'अब हरा AP बटन दबाओ, या कीबोर्ड पर Z। ऑटोपायलट चालू हो जाएगा।', en: 'Now press the AP button, or Z on the keyboard. The autopilot turns on.' }, glow: '#apBtn', panel: true, done: function (s) { return s.ap.on; } },
        { say: { hi: 'A/THR दबाओ, ये स्पीड अपने आप संभालेगा।', en: 'Press A/THR. It looks after the speed for you.' }, glow: '#athrBtn', panel: true, done: function (s) { return s.ap.athr; } },
        { say: { hi: 'देखो, हवाई जहाज़ खुद 7000 फ़ीट तक चढ़ रहा है। अब ऑटोपायलट बंद करना सीखो: लाल AP DISC बटन दबाओ, या Z।', en: 'See, it climbs to 7,000 feet by itself. Now learn to switch it off: press the red AP DISC button, or Z.' }, glow: '#apDisc', panel: true, done: function (s) { return !s.ap.on; } },
        { say: { hi: 'घंटी बजी और लाल चेतावनी आई: अब आप खुद उड़ा रहे हो। स्टिक को ज़ोर से हिलाने से भी ऑटोपायलट बंद हो जाता है।', en: 'The chime and red warning mean you are flying by hand now. Moving the stick firmly also switches it off.' }, end: true }
      ] },
    { id: 'landing', icon: '🛬', pts: 150, title: { hi: 'लैंडिंग: सुरक्षित उतरना', en: 'Landing safely' }, ac: 'trainer', final: 3,
      steps: [
        { say: { hi: 'अब हम रनवे से 3 नॉटिकल मील दूर हैं, उतरने के लिए तैयार। रनवे के बाईं तरफ़ 4 लाइटें देखो।', en: 'We are 3 nautical miles from the runway, ready to land. Look at the 4 lights left of the runway.' }, wait: 5 },
        { say: { hi: 'दो सफ़ेद और दो लाल लाइट मतलब सही रास्ता। ज़्यादा सफ़ेद मतलब बहुत ऊँचे, ज़्यादा लाल मतलब बहुत नीचे।', en: 'Two white and two red means the right path. More white means too high, more red means too low.' }, wait: 6 },
        { say: { hi: 'थ्रस्ट को धीरे-धीरे कम करो और रनवे की बीच वाली लाइन पर रहो।', en: 'Slowly reduce thrust and stay on the runway centre line.' }, glow: '#thrBox', done: function (s) { return s.agl < 60 * FT || s.landed; } },
        { say: { hi: 'ज़मीन के पास नाक को थोड़ा ऊपर उठाओ, ताकि धीरे से उतरें।', en: 'Near the ground, raise the nose a little for a soft touchdown.' }, glow: '#stick', done: function (s) { return s.landed; } },
        { say: { hi: 'आप उतर गए! अब ब्रेक दबाओ, BRAKE बटन या B, और हवाई जहाज़ रोको।', en: 'You landed! Now hold BRAKE, or B, to stop.' }, glow: '#quick [data-k=brake]', done: function (s) { return s.V < 3 * KT; } },
        { say: { hi: 'बहुत बढ़िया लैंडिंग! अब आप असली पायलट की तरह टेकऑफ़ और लैंडिंग दोनों जानते हो।', en: 'Great landing! Now you know takeoff and landing, like a real pilot.' }, end: true }
      ] },
    { id: 'heli', icon: '🚁', pts: 150, title: { hi: 'हेलीकॉप्टर उड़ाना', en: 'Fly a helicopter' }, ac: 'heli', start: 'runway',
      steps: [
        { say: { hi: 'हेलीकॉप्टर सीधे ऊपर उड़ सकता है। दाईं तरफ़ का लीवर अब कलेक्टिव है।', en: 'A helicopter can go straight up. The lever on the right is now the collective.' }, wait: 4 },
        { say: { hi: 'कलेक्टिव को धीरे-धीरे 65 प्रतिशत तक ऊपर करो, या प्लस दबाओ।', en: 'Slowly raise the collective to about 65 percent, or press plus.' }, glow: '#thrBox', done: function (s) { return !s.onGround && s.agl > 3; } },
        { say: { hi: 'हम हवा में हैं! 100 फ़ीट तक जाओ, फिर कलेक्टिव 61 के पास रखकर एक जगह रुको। इसे होवर कहते हैं।', en: 'We are up! Go to 100 feet, then keep the collective near 61 to stay in one place. This is a hover.' }, glow: '#thrBox', done: function (s) { return s.agl > 100 * FT; } },
        { say: { hi: 'अब आगे बढ़ने के लिए स्टिक को ऊपर करो, या ऊपर वाला तीर। Q और E से नाक घुमाओ।', en: 'To fly forward, push the stick up, or the up arrow. Q and E turn the nose.' }, glow: '#stick', done: function (s) { return s.ias > 25; } },
        { say: { hi: 'अब स्पीड कम करो और कलेक्टिव धीरे-धीरे नीचे करके ज़मीन पर उतरो। नीचे आने की स्पीड 500 से कम रखो।', en: 'Now slow down and lower the collective gently to land. Keep the sink rate under 500.' }, glow: '#thrBox', done: function (s) { return s.landed; } },
        { say: { hi: 'शाबाश! हेलीकॉप्टर पायलट बनने का पहला कदम पूरा।', en: 'Well done! Your first step to becoming a helicopter pilot.' }, end: true }
      ] }
  ];
  FS.LESSONS = L;

  // ================================================================== the instructor (runs during a lesson)
  var cur = null;   // { lesson, i, t0, flight }
  function startLesson(l) {
    var home = FS.findAirport(st.home) || FS.findAirport('VABB'), rw = home.rwys.slice().sort(function (a, b) { return b.len - a.len; })[0];
    var opts = { aircraft: l.ac, depRwy: rw, destRwy: rw, start: l.start || 'runway', wind: { dir: 0, spd: 0 }, turb: 0, tod: 'day', wx: 'clear', quiet: true };
    if (l.air) opts.startAt = { lat: FS.geo.offset(rw.lat, rw.lon, rw.hdg, 6 * U.NM)[0], lon: FS.geo.offset(rw.lat, rw.lon, rw.hdg, 6 * U.NM)[1], hdg: rw.hdg, alt: l.air + home.elev / FT, name: home.city || home.icao };
    if (l.final) { opts.start = 'final'; opts.finalNm = l.final; }
    hideHome();
    FS.ui.startFlight(opts);
    cur = { lesson: l, i: -1, t0: 0 };
    $('coach').classList.add('show');
    next();
  }
  function next() {
    if (!cur) return;
    unglow();
    cur.i++;
    var step = cur.lesson.steps[cur.i];
    if (!step) return finish();
    cur.t0 = performance.now(); cur.stepDone = false;
    var txt = t(step.say);
    $('coachText').textContent = txt; $('coachStep').textContent = (cur.i + 1) + ' / ' + cur.lesson.steps.length;
    Voice.say(txt);
    if (step.panel && window.innerWidth <= 900) $('side').classList.add('open');
    if (step.glow) document.querySelectorAll(step.glow).forEach(function (el) { el.classList.add('teach'); });
    if (step.end) setTimeout(function () { if (cur && cur.lesson.steps[cur.i] === step) finish(); }, 4000);
  }
  function unglow() { document.querySelectorAll('.teach').forEach(function (el) { el.classList.remove('teach'); }); }
  function finish() {
    var l = cur.lesson; unglow();
    var first = !st.done[l.id]; st.done[l.id] = Date.now(); save();
    if (first) Points.add(l.pts, t({ hi: 'पाठ पूरा', en: 'lesson complete' }));
    $('coachText').textContent = '🎉 ' + t({ hi: 'पाठ पूरा! ', en: 'Lesson complete! ' }) + t(l.title);
    $('coachStep').textContent = '✔';
    cur = null;
    setTimeout(function () { $('coach').classList.remove('show'); }, 4000);
  }
  // check the current step 5 times a second
  setInterval(function () {
    if (!cur) return;
    var s = FS.ui.S(); if (!s) return;
    var step = cur.lesson.steps[cur.i]; if (!step || step.end) return;
    if (s.crashed) { $('coachText').textContent = t({ hi: 'कोई बात नहीं! "दोबारा" दबाओ और फिर से कोशिश करो।', en: 'No problem! Press "Fly again" and try once more.' }); return; }
    var ok = step.wait ? (performance.now() - cur.t0) / 1000 > step.wait : step.done(s);
    if (ok && !cur.stepDone) { cur.stepDone = true; setTimeout(next, step.wait ? 0 : 900); }
  }, 200);
  FS.school = { active: function () { return !!cur; }, stop: function () { cur = null; unglow(); $('coach').classList.remove('show'); } };

  // ================================================================== careers (India-focused, simplified)
  var CAREERS = [
    { icon: '👨‍✈️', name: { hi: 'पायलट', en: 'Airline pilot' }, what: { hi: 'हवाई जहाज़ उड़ाते हैं, यात्रियों को सुरक्षित पहुँचाते हैं।', en: 'Fly passengers safely between cities.' },
      how: { hi: '12वीं (फ़िज़िक्स + गणित) → DGCA मेडिकल (क्लास 2 फिर 1) → फ़्लाइंग स्कूल में लगभग 200 घंटे उड़ान → DGCA परीक्षा → कमर्शियल पायलट लाइसेंस (CPL)। खर्च लगभग ₹35 लाख से ₹1 करोड़।', en: 'Class 12 (Physics + Maths) → DGCA medical (Class 2, then 1) → about 200 flying hours at a flying school → DGCA exams → Commercial Pilot Licence (CPL). Cost about ₹35 lakh to ₹1 crore.' }, lesson: 'takeoff' },
    { icon: '🗼', name: { hi: 'एयर ट्रैफ़िक कंट्रोलर', en: 'Air traffic controller' }, what: { hi: 'रडार पर हवाई जहाज़ों को रास्ता बताते हैं ताकि वो टकराएँ नहीं।', en: 'Guide aircraft on radar so they never come too close.' },
      how: { hi: 'B.Sc (फ़िज़िक्स + गणित) या इंजीनियरिंग → AAI की जूनियर एग्ज़ीक्यूटिव (ATC) परीक्षा → AAI ट्रेनिंग। अभ्यास: SkyControl Academy गेम।', en: 'B.Sc (Physics + Maths) or engineering → AAI Junior Executive (ATC) exam → AAI training. Practise in our SkyControl Academy game.' }, link: 'https://atc.globalnftlegend.net/' },
    { icon: '🔧', name: { hi: 'एयरक्राफ़्ट इंजीनियर (AME)', en: 'Aircraft maintenance engineer' }, what: { hi: 'हवाई जहाज़ की जाँच और मरम्मत करते हैं, हर उड़ान से पहले।', en: 'Check and repair aircraft before every flight.' },
      how: { hi: '12वीं (PCM) → DGCA मान्य AME कोर्स (लगभग 2 साल) + ट्रेनिंग → DGCA AME लाइसेंस।', en: 'Class 12 (PCM) → DGCA-approved AME course (about 2 years) + training → DGCA AME licence.' } },
    { icon: '🚁', name: { hi: 'हेलीकॉप्टर पायलट', en: 'Helicopter pilot' }, what: { hi: 'बचाव, अस्पताल, पहाड़ों और तेल प्लेटफ़ॉर्म तक उड़ान।', en: 'Rescue, medical, mountain and offshore flying.' },
      how: { hi: '12वीं (PCM) → DGCA मेडिकल → हेलीकॉप्टर फ़्लाइंग स्कूल → CPL (H) लाइसेंस। सेना में भी मौका।', en: 'Class 12 (PCM) → DGCA medical → helicopter flying school → CPL(H) licence. Also possible in the armed forces.' }, lesson: 'heli' },
    { icon: '🛸', name: { hi: 'ड्रोन पायलट', en: 'Drone pilot' }, what: { hi: 'खेती, सर्वे, फ़िल्म और डिलीवरी के लिए ड्रोन उड़ाते हैं।', en: 'Fly drones for farming, surveys, films and delivery.' },
      how: { hi: '10वीं पास, 18 साल+ → DGCA मान्य ड्रोन स्कूल में छोटा कोर्स → रिमोट पायलट सर्टिफ़िकेट।', en: 'Class 10, age 18+ → short course at a DGCA-approved drone school → Remote Pilot Certificate.' } },
    { icon: '🧑‍🚀', name: { hi: 'एयरोस्पेस इंजीनियर', en: 'Aerospace engineer' }, what: { hi: 'नए हवाई जहाज़, रॉकेट और सैटेलाइट डिज़ाइन करते हैं (ISRO, HAL)।', en: 'Design new aircraft, rockets and satellites (ISRO, HAL).' },
      how: { hi: '12वीं (PCM) → JEE → B.Tech एयरोस्पेस / मैकेनिकल → M.Tech या नौकरी।', en: 'Class 12 (PCM) → JEE → B.Tech aerospace or mechanical → M.Tech or a job.' } },
    { icon: '💁', name: { hi: 'केबिन क्रू', en: 'Cabin crew' }, what: { hi: 'उड़ान में यात्रियों की सुरक्षा और मदद करते हैं।', en: 'Keep passengers safe and comfortable on board.' },
      how: { hi: '12वीं पास, 18 साल+ → एयरलाइन चयन → एयरलाइन की सुरक्षा ट्रेनिंग।', en: 'Class 12, age 18+ → airline selection → airline safety training.' } }
  ];

  // ================================================================== the home screen
  function homeHtml() {
    var lessons = L.map(function (l, i) {
      var done = st.done[l.id];
      return '<button class="lesson' + (done ? ' done' : '') + '" data-lesson="' + i + '"><span class="li">' + l.icon + '</span><b>' + (i + 1) + '. ' + t(l.title) + '</b><small>' + (done ? '✔ ' + t({ hi: 'पूरा', en: 'Done' }) : '🪙 +' + l.pts) + '</small></button>';
    }).join('');
    return '<div class="card homecard">' +
      '<div class="row" style="justify-content:space-between"><h1>✈️ Sky Legend Flight</h1>' +
      '<div class="row"><span class="pill" id="langBtn">' + (st.lang === 'hi' ? '🇮🇳 हिंदी' : '🇬🇧 English') + '</span><span class="pill" id="voiceBtn">' + (st.voice ? '🔊 ' + t({ hi: 'आवाज़ चालू', en: 'Voice on' }) : '🔇 ' + t({ hi: 'आवाज़ बंद', en: 'Voice off' })) + '</span><span class="pill">🪙 <b id="ptsHome">0</b></span></div></div>' +
      '<p class="muted" style="margin:2px 0 10px">' + t({ hi: 'असली दुनिया के ऊपर उड़ना सीखो। हर पाठ में आपका इंस्ट्रक्टर आवाज़ में बताएगा कि क्या करना है।', en: 'Learn to fly over the real world. In every lesson your instructor tells you, by voice, exactly what to do.' }) + '</p>' +
      '<h2>🎓 ' + t({ hi: 'फ़्लाइट स्कूल', en: 'Flight School' }) + '</h2><div class="lessons">' + lessons + '</div>' +
      '<div class="homegrid">' +
      '<button class="bigbtn" id="hFree"><span>🌍</span><b>' + t({ hi: 'आज़ाद उड़ान', en: 'Free flight' }) + '</b><small>' + t({ hi: '7 विमान, कहीं भी उड़ो', en: '7 aircraft, fly anywhere' }) + '</small></button>' +
      '<button class="bigbtn" id="hState"><span>🗺️</span><b>' + t({ hi: 'मेरे राज्य के एयरपोर्ट', en: 'My state\'s airports' }) + '</b><small>' + t({ hi: 'इंटरनेशनल एयरपोर्ट से उड़ो', en: 'Fly from international airports' }) + '</small></button>' +
      '<button class="bigbtn" id="hCareer"><span>👩‍✈️</span><b>' + t({ hi: 'करियर गाइड', en: 'Career guide' }) + '</b><small>' + t({ hi: 'पायलट कैसे बनें?', en: 'How to become a pilot?' }) + '</small></button>' +
      '<button class="bigbtn" id="hPoints"><span>🪙</span><b>' + t({ hi: 'पॉइंट्स और टोकन', en: 'Points & token' }) + '</b><small>' + t({ hi: 'NLT पॉइंट्स → NLT टोकन', en: 'NLT Points → NLT token' }) + '</small></button>' +
      '</div><p class="muted" style="margin-bottom:0">' + t({ hi: 'होम एयरपोर्ट: ', en: 'Home airport: ' }) + '<b>' + esc(st.home) + '</b> · ' + t({ hi: 'यह एक गेम है, असली लाइसेंस नहीं।', en: 'A game for learning, not a real licence.' }) + '</p></div>';
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function showHome() {
    var ov = $('home'); ov.innerHTML = homeHtml(); ov.classList.add('show'); refreshPoints();
    ov.querySelectorAll('[data-lesson]').forEach(function (b) { b.onclick = function () { startLesson(L[+b.dataset.lesson]); }; });
    $('langBtn').onclick = function () { st.lang = st.lang === 'hi' ? 'en' : 'hi'; st.langSet = 1; save(); showHome(); };
    $('voiceBtn').onclick = function () { st.voice = !st.voice; save(); showHome(); if (st.voice) Voice.say(t({ hi: 'आवाज़ चालू है', en: 'Voice is on' })); };
    $('hFree').onclick = function () { hideHome(); FS.ui.showMenu(); };
    $('hState').onclick = function () { showStates(); };
    $('hCareer').onclick = showCareers;
    $('hPoints').onclick = showPoints;
  }
  function hideHome() { $('home').classList.remove('show'); }
  FS.showHome = showHome;

  function panel(title, body) {
    var ov = $('home'); ov.innerHTML = '<div class="card homecard"><div class="row" style="justify-content:space-between"><h2 style="margin:0">' + title + '</h2><button id="backHome">◀ ' + t({ hi: 'वापस', en: 'Back' }) + '</button></div>' + body + '</div>';
    ov.classList.add('show'); $('backHome').onclick = showHome;
  }
  // ---- my state's airports
  function showStates(country, region) {
    country = country || st.country || 'IN';
    var apts = FS.airports.filter(function (a) { return a.country === country; });
    var regs = {}; apts.forEach(function (a) { regs[a.region] = (regs[a.region] || 0) + 1; });
    var names = PLACES ? PLACES.regions : {};
    var regList = Object.keys(regs).sort(function (a, b) { return (names[a] || a).localeCompare(names[b] || b); });
    region = region || (st.region && regs[st.region] ? st.region : regList[0]);
    var ctys = PLACES ? Object.keys(PLACES.countries).sort(function (a, b) { return PLACES.countries[a].localeCompare(PLACES.countries[b]); }) : [country];
    var list = apts.filter(function (a) { return a.region === region; }).sort(function (a, b) { return (b.intl - a.intl) || (b.big - a.big) || a.name.localeCompare(b.name); });
    var body = '<div class="row" style="margin:8px 0">' +
      '<select id="ctySel">' + ctys.map(function (c) { return '<option value="' + c + '"' + (c === country ? ' selected' : '') + '>' + esc(PLACES ? PLACES.countries[c] : c) + '</option>'; }).join('') + '</select>' +
      '<select id="regSel">' + regList.map(function (r) { return '<option value="' + r + '"' + (r === region ? ' selected' : '') + '>' + esc(names[r] || r) + ' (' + regs[r] + ')</option>'; }).join('') + '</select>' +
      '<button id="nearMe">📍 ' + t({ hi: 'मेरा राज्य ढूँढो', en: 'Find my state' }) + '</button></div>' +
      '<div class="aptlist">' + (list.length ? list.map(function (a) {
        return '<div class="apt"><div><b>' + esc(a.icao) + '</b> · ' + esc(a.name) + '<br><small>' + esc(a.city || '') + (a.intl ? ' · <span class="intl">✈ International</span>' : ' · ' + t({ hi: 'घरेलू', en: 'Domestic' })) + ' · ' + (a.rwys.length / 2) + ' ' + t({ hi: 'रनवे', en: 'runway(s)' }) + '</small></div>' +
          '<div class="row" style="gap:6px"><button data-fly="' + a.icao + '">🛫 ' + t({ hi: 'यहाँ से उड़ो', en: 'Take off here' }) + '</button><button data-land="' + a.icao + '">🛬 ' + t({ hi: 'यहाँ उतरो', en: 'Land here' }) + '</button><button data-home="' + a.icao + '">🏠</button></div></div>';
      }).join('') : '<p class="muted">' + t({ hi: 'इस राज्य में बड़ा एयरपोर्ट नहीं मिला।', en: 'No large airports in this region.' }) + '</p>') + '</div>';
    panel('🗺️ ' + t({ hi: 'मेरे राज्य के एयरपोर्ट', en: 'My state\'s airports' }), body);
    $('ctySel').onchange = function () { st.country = this.value; st.region = null; save(); showStates(this.value); };
    $('regSel').onchange = function () { st.region = this.value; save(); showStates(country, this.value); };
    $('nearMe').onclick = function () {
      if (!navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition(function (p) {
        var n = FS.nearbyAirports(p.coords.latitude, p.coords.longitude, 600)[0]; if (!n) return;
        st.country = n.apt.country; st.region = n.apt.region; save(); showStates(n.apt.country, n.apt.region);
      }, function () { FS.ui.toast(t({ hi: 'लोकेशन की अनुमति नहीं मिली', en: 'Location not allowed' })); });
    };
    var ac = function () { return FS.ui.prefs.aircraft === 'heli' ? 'jet' : FS.ui.prefs.aircraft; };
    var rw = function (icao) { var a = FS.findAirport(icao); return a.rwys.slice().sort(function (x, y) { return y.len - x.len; })[0]; };
    $('home').querySelectorAll('[data-fly]').forEach(function (b) { b.onclick = function () { var r = rw(b.dataset.fly); hideHome(); FS.ui.startFlight({ aircraft: ac(), depRwy: r, destRwy: r, start: 'runway' }); }; });
    $('home').querySelectorAll('[data-land]').forEach(function (b) { b.onclick = function () { var r = rw(b.dataset.land); hideHome(); FS.ui.startFlight({ aircraft: ac(), depRwy: r, destRwy: r, start: 'final' }); }; });
    $('home').querySelectorAll('[data-home]').forEach(function (b) { b.onclick = function () { st.home = b.dataset.home; save(); FS.ui.toast('🏠 ' + st.home + ' ' + t({ hi: 'अब आपका होम एयरपोर्ट है। पाठ यहीं से शुरू होंगे।', en: 'is now your home airport. Lessons start here.' }), 4); }; });
  }
  // ---- careers
  function showCareers() {
    var body = '<p class="muted">' + t({ hi: 'आसमान में कई करियर हैं! भारत में ये रास्ता होता है (सरल जानकारी: पक्की जानकारी DGCA / AAI की वेबसाइट पर देखें)।', en: 'There are many careers in the sky! This is the usual path in India (simplified: check DGCA / AAI websites for the latest rules).' }) + '</p><div class="careers">' +
      CAREERS.map(function (c, i) {
        return '<div class="career"><div class="ci">' + c.icon + '</div><b>' + t(c.name) + '</b><p>' + t(c.what) + '</p><p class="how">🧭 ' + t(c.how) + '</p>' +
          (c.lesson ? '<button data-try="' + c.lesson + '">🎮 ' + t({ hi: 'गेम में आज़माओ', en: 'Try it in the game' }) + '</button>' : '') +
          (c.link ? '<a class="btnlink" href="' + c.link + '" target="_blank" rel="noopener">🗼 ' + t({ hi: 'ATC गेम खेलो', en: 'Play the ATC game' }) + '</a>' : '') + '</div>';
      }).join('') + '</div>';
    panel('👩‍✈️ ' + t({ hi: 'करियर गाइड', en: 'Career guide' }), body);
    $('home').querySelectorAll('[data-try]').forEach(function (b) { b.onclick = function () { startLesson(L.find(function (l) { return l.id === b.dataset.try; })); }; });
    Voice.say(t({ hi: 'आसमान में कई करियर हैं। कोई भी कार्ड चुनो।', en: 'There are many careers in the sky. Pick any card.' }));
  }
  // ---- points and token
  function showPoints() {
    var body = '<div class="ptsbig">🪙 ' + Points.get().toLocaleString('en-US') + ' <small>NLT Points</small></div>' +
      '<ol class="steps">' +
      '<li>' + t({ hi: 'पाठ पूरे करो और अच्छी लैंडिंग करो: पॉइंट्स मिलेंगे (Ridge Rush गेम वाले पॉइंट्स के साथ जुड़ते हैं)।', en: 'Finish lessons and make good landings to earn points (they add up with your Ridge Rush points).' }) + '</li>' +
      '<li>' + t({ hi: 'वॉलेट जोड़ो (MetaMask / Coinbase): Ridge Rush गेम में 🔗 WEB3 बटन।', en: 'Connect a wallet (MetaMask / Coinbase) with the 🔗 WEB3 button in Ridge Rush.' }) + '</li>' +
      '<li>' + t({ hi: 'पॉइंट्स को NLT टोकन में क्लेम करो: टोकन सीधे आपके वॉलेट में ब्लॉकचेन पर आएगा। क्लेम की गैस फ़ीस गेम देता है।', en: 'Claim your points as NLT tokens: they arrive in your wallet on the blockchain. The game pays the gas fee for claims.' }) + '</li></ol>' +
      '<div class="warnbox">⚠️ ' + t({ hi: 'क्रिप्टो वॉलेट और टोकन सिर्फ़ 18 साल से बड़े लोगों के लिए हैं। बच्चे माता-पिता के साथ ही वॉलेट इस्तेमाल करें। पॉइंट्स गेम में मुफ़्त हैं, किसी को पैसे न दें।', en: 'Crypto wallets and tokens are for adults (18+). Children should only use a wallet together with a parent. Points are free in the game: never pay anyone for them.' }) + '</div>' +
      '<a class="btnlink" href="/" target="_blank" rel="noopener">🔗 ' + t({ hi: 'वॉलेट / टोकन (Ridge Rush → WEB3)', en: 'Wallet / token (Ridge Rush → WEB3)' }) + '</a>';
    panel('🪙 ' + t({ hi: 'पॉइंट्स और टोकन', en: 'Points & token' }), body);
  }

  // ---- first visit: the instructor says hello
  FS.homeReady = function () {
    showHome();
    if (!st.greeted) { st.greeted = true; save(); setTimeout(function () { Voice.say(t({ hi: 'नमस्ते! Sky Legend Flight में आपका स्वागत है। फ़्लाइट स्कूल का पहला पाठ दबाओ, मैं आपको उड़ना सिखाऊँगा।', en: 'Welcome to Sky Legend Flight! Press the first Flight School lesson and I will teach you to fly.' })); }, 600); }
  };
  document.addEventListener('click', function (e) { var c = e.target.closest('#coachRepeat'); if (c && cur) Voice.say($('coachText').textContent); var k = e.target.closest('#coachSkip'); if (k && cur) next(); var x = e.target.closest('#coachClose'); if (x) FS.school.stop(); });
  FS.awardLanding = function (grade) {
    var pts = { 'A+': 80, A: 60, B: 40, C: 25, D: 10 }[grade] || 0;
    if (pts) Points.add(pts, t({ hi: 'लैंडिंग ', en: 'landing ' }) + grade);
  };
})();
