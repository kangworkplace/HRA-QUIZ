// HRA 송년회 마법 퀴즈 – 공통 코드 (진행 화면 · 참가자 · 문제 편집이 함께 씀)
//
// 실시간 연결: Supabase Realtime "broadcast" (DB 테이블 없이 메시지만 주고받음)
//  - 진행 화면(노트북)이 게임의 주인: 점수·순위를 모두 계산해서 2초마다 상태를 뿌림
//  - 참가자는 답만 보냄. 메시지가 하나 빠져도 다음 상태 방송에서 저절로 맞춰짐
//  - 주소 끝에 ?local 을 붙이면 인터넷 없이 같은 브라우저의 탭끼리만 연결 (연습용)
window.QZ = (() => {
  // ★ Supabase 프로젝트 주소와 공개 키를 붙여넣으세요 (README.md 참고).
  //   비어 있으면 "연습 모드": 같은 브라우저의 탭끼리만 연결돼요.
  const CFG = {
    supabaseUrl: "https://pinjcazwrjhqvwmqidgf.supabase.co",
    supabaseKey: "sb_publishable_4wqLUcsIK95bfxl0uNL6eA_GCRKfnBN", // 공개용 키 (secret 키는 절대 넣지 마세요)
  };
  const params = new URLSearchParams(location.search);
  const LOCAL = params.has("local") || !CFG.supabaseUrl || !CFG.supabaseKey || !window.supabase;

  // ---------- 보기 4색 ----------
  // 보기 순서: 빨강(번개) · 파랑(별) · 노랑(달) · 초록(마름모)
  const CHOICES = [
    { key: "g", label: "번개", svg: '<path d="M58 4 22 54h22l-8 42 40-56H52z"/>' },
    { key: "r", label: "별", svg: '<path d="m50 6 12.6 30.4 32.8 2.6-25 21.4 7.7 32L50 75.4 21.9 92.4l7.7-32-25-21.4 32.8-2.6z"/>' },
    { key: "h", label: "달", svg: '<path d="M62 6a44 44 0 1 0 32 70A36 36 0 0 1 62 6z"/>' },
    { key: "s", label: "마름모", svg: '<path d="M50 4 92 50 50 96 8 50z"/>' },
  ];
  const icon = (i) => `<svg class="cicon" viewBox="0 0 100 100" aria-hidden="true">${CHOICES[i].svg}</svg>`;

  // ---------- 마법 모자 (직접 그린 SVG) ----------
  function hatSVG() {
    return `<svg class="hat" viewBox="0 0 220 200" aria-label="마법 모자">
  <defs>
    <linearGradient id="hatg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#9a7046"/><stop offset=".55" stop-color="#6e4b2a"/><stop offset="1" stop-color="#3f2814"/>
    </linearGradient>
    <linearGradient id="brimg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#6b4826"/><stop offset="1" stop-color="#2e1d0d"/>
    </linearGradient>
  </defs>
  <g class="hat-body">
    <ellipse cx="110" cy="178" rx="100" ry="17" fill="url(#brimg)"/>
    <path d="M30 176c10-30 22-58 38-84 14-22 26-44 40-62 10-13 26-22 46-22 16 0 28 8 36 20-12-6-26-6-36 2-12 10-12 30-6 52 8 28 22 56 40 92-30 10-120 12-158 2z" fill="url(#hatg)"/>
    <path d="M150 34c-10 8-12 24-8 42" fill="none" stroke="#2c1a0b" stroke-width="3" stroke-linecap="round" opacity=".55"/>
    <path d="M78 74c10 6 24 6 36-2M60 118c20 8 44 8 64 0" fill="none" stroke="#2c1a0b" stroke-width="3" stroke-linecap="round" opacity=".45"/>
    <path d="M96 40c4 10 4 20 0 30" fill="none" stroke="#c9a36f" stroke-width="2" stroke-linecap="round" opacity=".35"/>
    <path d="M44 150c4-6 8-14 10-22M170 156c-4-8-6-16-6-24" fill="none" stroke="#2c1a0b" stroke-width="3" stroke-linecap="round" opacity=".4"/>
    <path d="M38 168c40 8 100 8 140 0" fill="none" stroke="#2c1a0b" stroke-width="5" opacity=".55"/>
    <rect x="128" y="138" width="22" height="16" rx="3" fill="#8b6a40" stroke="#3a2512" stroke-width="2" transform="rotate(-8 139 146)" opacity=".85"/>
    <path d="M130 140l18 12M148 139l-16 14" stroke="#3a2512" stroke-width="1.5" opacity=".6"/>
  </g>
  <g class="hat-eyes">
    <path class="brow" d="M66 96c10-10 26-12 36-4" fill="none" stroke="#24150a" stroke-width="5" stroke-linecap="round"/>
    <path class="brow" d="M118 92c10-8 26-6 34 4" fill="none" stroke="#24150a" stroke-width="5" stroke-linecap="round"/>
    <path class="eye" d="M70 108c8-7 20-7 28 0-8 4-20 4-28 0z" fill="#1a0e05"/>
    <path class="eye" d="M120 106c8-7 20-7 28 0-8 4-20 4-28 0z" fill="#1a0e05"/>
  </g>
  <g class="hat-mouth">
    <path d="M78 140c18 -6 46 -6 64 2" fill="none" stroke="#24150a" stroke-width="4" stroke-linecap="round"/>
    <path class="mouth-open" d="M80 141c18 -5 44 -5 60 2c-6 14-20 20-30 20s-24-8-30-22z" fill="#140a03"/>
  </g>
</svg>`;
  }

  // ---------- 메시지 주고받기 ----------
  // role "host": 위(up)로 오는 답을 듣고, 아래(down)로 상태를 뿌림
  // role "player": 아래(down)를 듣고, 위(up)로 답을 보냄 (구독 없이 보내서 다른 참가자에게는 안 감)
  function net(pin, role, onMsg, onStatus = () => {}) {
    const up = `qz-${pin}-up`, down = `qz-${pin}-down`;
    const listen = role === "host" ? up : down, talk = role === "host" ? down : up;
    if (LOCAL) {
      const rx = new BroadcastChannel(listen), tx = new BroadcastChannel(talk);
      rx.onmessage = (e) => onMsg(e.data);
      setTimeout(() => onStatus("ok"), 50);
      return { send: (m) => tx.postMessage(m), local: true };
    }
    const sb = supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
      realtime: { params: { eventsPerSecond: 30 } },
    });
    const rx = sb.channel(listen, { config: { broadcast: { self: false } } });
    rx.on("broadcast", { event: "m" }, ({ payload }) => onMsg(payload));
    rx.subscribe((st) => onStatus(st === "SUBSCRIBED" ? "ok" : st === "CLOSED" || st === "CHANNEL_ERROR" || st === "TIMED_OUT" ? "lost" : "wait"));
    let tx = rx;
    if (role === "host") { tx = sb.channel(talk); tx.subscribe(); }
    else tx = sb.channel(talk); // 구독하지 않은 채널 → 자동으로 HTTP 전송
    const send = (m) => tx.send({ type: "broadcast", event: "m", payload: m }).catch(() => {});
    return { send, local: false };
  }

  // ---------- 문제 저장 (이 브라우저의 IndexedDB: 사진이 많아도 넉넉함) ----------
  const DBN = "hra-magic-quiz";
  function idb() {
    return new Promise((ok, no) => {
      const r = indexedDB.open(DBN, 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    });
  }
  async function kvGet(k) {
    const db = await idb();
    return new Promise((ok) => { const q = db.transaction("kv").objectStore("kv").get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); });
  }
  async function kvSet(k, v) {
    const db = await idb();
    return new Promise((ok, no) => { const t = db.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = ok; t.onerror = () => no(t.error); });
  }
  // 문제 묶음: 세트 1~5 (교수님별). { sets: [{ title, questions }, ...5개] }
  const SETS = 5;
  const emptySet = (i) => ({ title: `세트 ${i + 1}`, questions: [] });
  function toBook(d) {
    let sets;
    if (d && Array.isArray(d.sets)) sets = d.sets.slice(0, SETS);
    else if (d && Array.isArray(d.questions)) sets = [d]; // 예전 저장본(세트 하나) → 세트 1
    else sets = [{ ...structuredClone(window.SAMPLE_QUIZ), title: "세트 1" }];
    sets = sets.map((s, i) => ({ title: (s && s.title) || `세트 ${i + 1}`, questions: (s && Array.isArray(s.questions)) ? s.questions : [] }));
    while (sets.length < SETS) sets.push(emptySet(sets.length));
    return { sets };
  }
  const loadBook = async () => toBook(await kvGet("quiz").catch(() => null));
  const saveBook = (b) => kvSet("quiz", b);
  // 시간: 문제만 보여주기 10초 → 보기 고르기 15초 (모든 문제 같음)
  const READ_S = 10, ANS_S = 15;
  const qTime = () => ANS_S;

  // 사진 줄이기: 큰 화면용(1280px)과 참가자 전송용 작은 사진(480px)
  async function shrink(file, max, quality) {
    const url = typeof file === "string" ? file : URL.createObjectURL(file);
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    if (typeof file !== "string") URL.revokeObjectURL(url);
    return c.toDataURL("image/jpeg", quality);
  }
  const makeImages = async (file) => {
    const img = await shrink(file, 1280, 0.82);
    return { img, thumb: await shrink(img, 480, 0.62) };
  };

  // ---------- 운영단 잠금 (진행 화면 · 문제 편집) ----------
  // 비밀번호 원문 대신 SHA-256 값만 저장. 정적 사이트라 "가벼운 잠금"이에요 (참가자가 실수로 들어오는 것 방지용).
  const STAFF_HASH = "158a323a7ba44870f23d96f1516dd70aa48e9a72db4ebb026b0a89e212a208ab";
  const STAFF_KEY = "qz-staff-ok2", STAFF_HOURS = 12; // 비밀번호를 바꾸면 이 이름도 바꿔서 예전 통과 기록을 무효로
  async function sha256(s) {
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
  }
  function gate() {
    try { if (Date.now() - (+localStorage.getItem(STAFF_KEY) || 0) < STAFF_HOURS * 3600e3) return Promise.resolve(); } catch (e) {}
    return new Promise((done) => {
      const box = document.createElement("div");
      box.className = "gate";
      box.innerHTML = `<form class="gate-card" autocomplete="off">
        <div class="gate-hat">${hatSVG()}</div>
        <h2 class="title-deco">운영단 전용</h2>
        <p>마법 모자가 암호를 묻습니다…</p>
        <input type="password" placeholder="운영단 비밀번호" required autofocus>
        <p class="gate-err"></p>
        <button class="btn gold">들어가기</button>
        <a href="./" class="gate-back">← 처음 화면으로</a></form>`;
      document.body.appendChild(box);
      const f = box.querySelector("form"), inp = f.querySelector("input");
      setTimeout(() => inp.focus(), 50);
      f.onsubmit = async (e) => {
        e.preventDefault();
        if ((await sha256(inp.value.trim())) === STAFF_HASH) {
          try { localStorage.setItem(STAFF_KEY, Date.now()); } catch (er) {}
          box.remove(); done();
        } else {
          f.querySelector(".gate-err").textContent = "암호가 틀렸다! 다시 말해 보거라.";
          inp.value = ""; inp.focus();
          f.animate([{ transform: "translateX(-8px)" }, { transform: "translateX(8px)" }, { transform: "none" }], { duration: 250 });
        }
      };
    });
  }

  // ---------- 작은 도구들 ----------
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const rid = (n = 8) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  // 효과음 (파일 없이 소리 합성)
  let ac;
  function beep(freq = 660, dur = 0.12, type = "sine", vol = 0.15) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.value = freq; g.gain.value = vol;
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + dur);
    } catch (e) {}
  }
  const chime = (ok = true) => (ok ? [523, 659, 784, 1047] : [392, 311, 233]).forEach((f, i) => setTimeout(() => beep(f, 0.25, "triangle", 0.12), i * 110));

  // "점수 2배" 크게 한 번 (문제 시작할 때)
  function x2Splash() {
    const d = document.createElement("div");
    d.className = "x2splash";
    d.innerHTML = "<b>점수 2배!</b>";
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 2300);
  }

  // 마법 모자 대사
  const LINES = {
    intro: ["흠… 어려운 문제로군…", "머릿속을 들여다보니… 이건 알겠지?", "자, 집중하거라!", "이 문제로 너희의 지혜를 시험하겠다!", "음… 아주 흥미로운 문제야…"],
    right: ["훌륭하다! 래번클로도 감탄하겠군!", "역시! 내 눈은 틀리지 않았어.", "이 정도는 식은 버터맥주지!"],
    wrong: ["저런… 다음엔 맞힐 수 있을 거야.", "흠, 머릿속이 좀 복잡했나 보군.", "괜찮다, 용기가 더 중요하니까!"],
    board: ["순위를 보자꾸나…", "누가 앞서 나가고 있을까?", "아직 승부는 끝나지 않았다!"],
  };

  return { gate, CFG, LOCAL, CHOICES, icon, hatSVG, net, SETS, toBook, loadBook, saveBook, READ_S, ANS_S, qTime, makeImages, kvGet, kvSet, $, esc, rid, pick, beep, chime, x2Splash, LINES, params };
})();
