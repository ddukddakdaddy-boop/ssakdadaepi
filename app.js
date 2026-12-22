"use strict";
const VERSION = "1.1.0";
const DATA_DATE = "2026-12";
const $ = id => document.getElementById(id);
const store = {
  get: k => { try { return JSON.parse(localStorage.getItem("dp." + k)); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem("dp." + k, JSON.stringify(v)); } catch {} },
};

const STEPS = [
  { title: "비상등을 켜세요", desc: "뒤에서 오는 차가 멀리서도 알아보게 합니다.", say: "비상등을 켜세요.",
    actions: [["켰어요", "next", "primary"]] },
  { title: "차가 움직이면\n갓길로 옮기세요", desc: "가까운 졸음쉼터·휴게소도 좋아요. 차가 안 움직이면 그대로 두세요.",
    say: "차가 움직이면 갓길이나 가까운 안전지대로 옮기세요. 차가 안 움직이면 그대로 두세요.",
    actions: [["옮겼어요", "next", "primary"], ["차가 안 움직여요", "next", ""]] },
  { title: "트렁크를 열어 두세요", desc: "멈춘 차라는 걸 뒤차가 알아보기 쉬워져요.", say: "트렁크를 열어 두세요.",
    actions: [["열었어요", "next", "primary"]] },
  { title: "가드레일 밖으로\n나가세요", desc: "동승자와 함께, 차보다 뒤쪽으로 가세요. 차 근처나 갓길에 서 있지 마세요.",
    say: "가드레일 밖으로 나가세요. 차 근처나 갓길에 서 있지 마세요.",
    actions: [["대피했어요", "done", "ok"]] },
];

const S = { kind: "", hurt: "", data: null, step: 0, route: null, dir: "", fix: null, torch: null, wake: null, est: false };

// ---------- 움직이는 장면: scene/{이름}_{day|night} ----------
// 정지 그림(webp)을 먼저 깔고, 영상은 통째로 받아진 뒤에 얹는다. 영상이 없거나 안 나와도 그림만으로 뜻이 통한다
let sky = document.documentElement.dataset.sky;
const clips = {};
const clip = key => clips[key] = clips[key] || fetch(`scene/${key}.mp4`).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(b => URL.createObjectURL(b)).catch(() => { delete clips[key]; return null; });
async function playScene(box, name) {
  const key = `${name}_${sky}`;
  if (box.dataset.key === key) { const v = box.querySelector("video"); if (v && v.paused) v.play().catch(() => {}); return; }
  box.dataset.key = key;
  box.style.backgroundImage = `url(scene/${key}.webp)`;
  box.replaceChildren();
  if (matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  const src = await clip(key);
  if (!src || box.dataset.key !== key) return; // 그사이 다음 단계로 넘어갔으면 버림
  const v = document.createElement("video");
  v.muted = v.loop = v.playsInline = v.autoplay = true;
  v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("aria-hidden", "true");
  v.onplaying = () => v.classList.add("on");
  v.src = src; box.replaceChildren(v);
  v.play().catch(() => {});
}
function applySky() {
  const next = skyAt(new Date()), changed = next !== document.documentElement.dataset.sky;
  sky = document.documentElement.dataset.sky = next;
  document.querySelector("meta[name=theme-color]").content = sky === "night" ? "#0d1525" : "#f3f0e6";
  if (changed) refreshScenes();
}
function refreshScenes() {
  document.querySelectorAll(".screen.on [data-scene]").forEach(b => playScene(b, b.dataset.scene));
  if ($("s-steps").classList.contains("on")) playScene($("step-scene"), "s" + (S.step + 1));
  $("sign-stage").style.backgroundImage = `url(scene/s4_${sky}.webp)`;
}

// ---------- 화면 전환 (뒤로가기 = 이전 화면) ----------
function show(name) {
  document.querySelectorAll(".screen").forEach(s => s.classList.toggle("on", s.id === "s-" + name));
  $("photo-sheet").hidden = name !== "photo";
  if (name === "photo") $("s-where").classList.add("on");
  if (name !== "where" && name !== "photo") torchOff();
  if (name === "steps") renderStep();
  if (name === "where" || name === "photo") renderWhere();
  if (name === "call") renderCall();
  if (name === "prep") renderPrep();
  if (name === "routes") renderRoutes();
  if (name === "home") { $("prep-hint").hidden = !!store.get("prepped"); homeWhere(); }
  refreshScenes();
  // 화면 밖 영상은 멈춰 배터리를 아낀다
  document.querySelectorAll(".screen:not(.on) video").forEach(v => v.pause());
  window.scrollTo(0, 0);
}
let depth = 0;
function go(name) { history.pushState({ s: name, i: ++depth }, ""); show(name); }
window.addEventListener("popstate", e => { depth = (e.state && e.state.i) || 0; if (e.state && e.state.s === "steps") S.step = e.state.n || 0; else if (window.speechSynthesis) speechSynthesis.cancel(); show((e.state && e.state.s) || home()); });
const home = () => (store.get("consent") ? "home" : "consent");

function toast(msg, ms = 2200) {
  const t = $("toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), ms);
}

// ---------- 음성 ----------
function speak(text) {
  if (store.get("voiceOff") || !("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "ko-KR"; u.rate = 1;
  const v = speechSynthesis.getVoices().find(v => v.lang && v.lang.startsWith("ko"));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}

// ---------- 대피 단계 ----------
function renderStep() {
  const st = STEPS[S.step];
  $("step-progress").setAttribute("aria-label", `${STEPS.length}단계 중 ${S.step + 1}단계`);
  [...$("step-progress").children].forEach((e, i) => e.classList.toggle("on", i <= S.step));
  $("step-title").innerText = st.title;
  $("step-desc").textContent = st.desc;
  $("step-actions").replaceChildren(...st.actions.map(([label, act, cls]) => {
    const b = document.createElement("button");
    b.className = "btn " + cls; b.textContent = label; b.dataset.act = "step-" + act;
    return b;
  }));
  speak(st.say);
}
function stepNext() {
  if (S.step < STEPS.length - 1) { S.step++; history.pushState({ s: "steps", i: ++depth, n: S.step }, ""); renderStep(); refreshScenes(); }
}

// ---------- 위치 ----------
async function loadData() {
  if (S.data) return S.data;
  S.data = await (await fetch("routes.json")).json();
  return S.data;
}
function locateNow() {
  if (!("geolocation" in navigator)) return setStatus("이 휴대폰에서는 위치를 쓸 수 없어요. 노선을 골라 주세요.");
  navigator.geolocation.getCurrentPosition(async pos => {
    const { latitude: lat, longitude: lng, accuracy } = pos.coords;
    const data = await loadData();
    const c = Geo.locate(data, lat, lng, Math.max(0.6, Math.min(accuracy / 1000, 1.5)));
    S.fix = { c, accuracy, lat, lng };
    applyFix();
  }, err => {
    setStatus(err.code === 1 ? "위치 권한이 꺼져 있어요. 노선을 직접 골라 주세요." : "위치를 못 찾았어요. 노선을 직접 골라 주세요.");
  }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 20000 });
}
function setStatus(msg, good) { const s = $("gps-status"); s.textContent = msg; s.classList.toggle("good", !!good); }

function applyFix() {
  if (!S.fix || !$("s-where").classList.contains("on")) return;
  const c = S.fix.c;
  if (!c.length) return setStatus("고속도로 위가 아니거나 이 구간 자료가 없어요. 노선을 직접 골라 주세요.");
  if (!S.route) setRoute(c[0].route);
  const top = c.find(x => x.route === S.route);
  if (top && top.km != null && !$("km-int").value && !$("km-dec").value) {
    const [i, d] = top.km.toFixed(1).split(".");
    $("km-int").value = i; $("km-dec").value = d; S.est = true;
    $("km-int").classList.add("est"); $("km-dec").classList.add("est");
    $("est-note").hidden = false;
    $("est-note").textContent = "GPS로 계산한 추정값이에요. 표지판 숫자를 보고 고쳐 주세요.";
  }
  setStatus(top && top.km != null ? "위치를 찾았어요" : "노선을 찾았어요. km는 표지판을 보고 넣어 주세요.", true);
  const alts = c.filter(x => x.route !== S.route).slice(0, 2);
  $("route-alts").replaceChildren(...alts.map(a => {
    const b = document.createElement("button");
    b.textContent = a.route + "인가요?"; b.dataset.act = "alt"; b.dataset.route = a.route;
    return b;
  }));
  sentence();
}

function setRoute(name) {
  if (S.route !== name) { S.dir = ""; $("dir-text").value = ""; }
  S.route = name;
  $("route-name").textContent = name;
  renderDirs(); sentence();
}
function renderDirs() {
  const r = S.data && S.data.routes[S.route];
  const seg = $("dir-seg");
  if (r && r.up && r.down) {
    seg.hidden = false; $("dir-text").hidden = true;
    seg.replaceChildren(...[r.up, r.down].map(d => {
      const b = document.createElement("button");
      b.textContent = d + "방향"; b.dataset.act = "dir"; b.dataset.dir = d;
      b.classList.toggle("on", S.dir === d);
      return b;
    }));
  } else {
    seg.hidden = true; $("dir-text").hidden = !S.route;
  }
}
function sentence() {
  const i = $("km-int").value.replace(/\D/g, ""), d = $("km-dec").value.replace(/\D/g, "");
  const dir = S.dir || $("dir-text").value.trim().replace(/방향$/, "");
  const km = i ? `${+i}${d ? "." + d : ""}km 부근` : "";
  const parts = [S.route, dir && dir + "방향", km].filter(Boolean);
  const html = parts.length ? parts.map(esc).join(" ") : "";
  const missing = !S.route ? "노선을 골라 주세요" : !km ? "표지판 숫자를 넣어 주세요" : "";
  $("sentence").innerHTML = (html || "") + (missing ? `<div class="muted">${missing}</div>` : "");
  S.text = parts.join(" ");
  return S.text;
}
const esc = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

async function renderWhere() {
  await loadData();
  if (S.route) setRoute(S.route);
  if (!S.fix) locateNow(); else applyFix();
  sentence();
}
function renderRoutes() {
  const q = $("route-q");
  const draw = () => {
    const names = [...Object.keys(S.data.routes), ...Object.keys(S.data.anchors)];
    const k = q.value.trim();
    const list = names.filter(n => !k || n.includes(k)).sort((a, b) => a.localeCompare(b, "ko"));
    $("route-list").replaceChildren(...list.map(n => {
      const li = document.createElement("li"), b = document.createElement("button");
      b.dataset.act = "pick"; b.dataset.route = n; b.textContent = n;
      if (!S.data.routes[n]) { const s = document.createElement("small"); s.textContent = "km 자동 계산 없음"; b.append(s); }
      li.append(b); return li;
    }));
  };
  loadData().then(draw);
  q.oninput = draw;
}

// ---------- 손전등 ----------
// 뒤 카메라가 여러 개인 폰(갤럭시 등)은 플래시가 붙은 카메라를 찾아야 켜진다
async function openTorchStream(deviceId) {
  const st = await navigator.mediaDevices.getUserMedia({ video: deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: "environment" } } });
  const tr = st.getVideoTracks()[0];
  const caps = tr.getCapabilities ? tr.getCapabilities() : {};
  if (caps.torch) return { st, tr };
  st.getTracks().forEach(t => t.stop());
  return null;
}
async function torchOn() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return torchFail("이 브라우저는 카메라를 쓸 수 없어요.");
  let found = null;
  try {
    const saved = store.get("torchCam");
    if (saved) found = await openTorchStream(saved).catch(() => null);
    if (!found) found = await openTorchStream();
    if (!found) {
      const cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "videoinput");
      const back = cams.filter(d => /back|rear|후면|environment/i.test(d.label));
      for (const d of (back.length ? back : cams)) {
        found = await openTorchStream(d.deviceId).catch(() => null);
        if (found) { store.set("torchCam", d.deviceId); break; }
      }
    }
  } catch (e) {
    if (e.name === "NotAllowedError") return torchFail("카메라 권한이 꺼져 있어요. 주소창 왼쪽 아이콘이나 휴대폰 설정에서 카메라를 허용해 주세요.");
    if (e.name === "NotReadableError") return torchFail("다른 앱이 카메라를 쓰고 있어요. 그 앱을 닫고 다시 눌러 주세요.");
    return torchFail("손전등을 켜지 못했어요 (" + e.name + ").");
  }
  if (!found) return torchFail("플래시가 연결된 카메라를 찾지 못했어요. 휴대폰 빠른 설정의 손전등을 쓰세요.");
  try {
    await found.tr.applyConstraints({ advanced: [{ torch: true }] });
    S.torch = found.st; $("torch").classList.add("on"); store.set("camOk", true);
  } catch (e) {
    found.st.getTracks().forEach(t => t.stop());
    torchFail("플래시를 켜지 못했어요 (" + e.name + "). 휴대폰 빠른 설정의 손전등을 쓰세요.");
  }
}
function torchFail(msg) { torchOff(); toast(msg, 4500); }
function torchOff() {
  if (S.torch) S.torch.getTracks().forEach(t => t.stop());
  S.torch = null; $("torch").classList.remove("on");
}

// ---------- 전화·문자 ----------
function renderCall() {
  $("sentence2").textContent = S.text || "위치 문장이 아직 없어요";
  const ins = store.get("ins") || {};
  const a = $("ins-call");
  if (ins.tel) {
    a.href = "tel:" + ins.tel.replace(/[^\d+]/g, ""); delete a.dataset.go;
    $("ins-name").textContent = (ins.name || "내 보험") + " 긴급출동";
    $("ins-sub").textContent = "안전지대에서 정비소까지 · " + ins.tel;
  } else {
    a.href = "#"; a.dataset.go = "prep";
    $("ins-name").textContent = "내 보험 긴급출동";
    $("ins-sub").textContent = "번호를 등록해 두면 여기서 바로 걸 수 있어요";
  }
}
function reportText() {
  const lines = [`[고속도로 신고] ${S.text || "위치 확인 중"}`];
  const st = [S.kind && "상황: " + S.kind, S.hurt && "부상자: " + S.hurt].filter(Boolean).join(" / ");
  if (st) lines.push(st);
  lines.push("가드레일 밖으로 대피함");
  if (S.fix && S.fix.lat) lines.push(`GPS ${S.fix.lat.toFixed(5)}, ${S.fix.lng.toFixed(5)}`);
  return lines.join("\n");
}
const familyText = () => `고속도로에서 사고·고장으로 차를 세우고 가드레일 밖으로 대피했어요. 위치: ${S.text || "확인 중"}`;

async function share() {
  const text = familyText();
  if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === "AbortError") return; } }
  try { await navigator.clipboard.writeText(text); toast("문장을 복사했어요. 메신저에 붙여 넣으세요."); }
  catch { location.href = "sms:?body=" + encodeURIComponent(text); }
}

// ---------- 준비 ----------
async function permState(name) {
  try { return (await navigator.permissions.query({ name })).state; } catch { return "unknown"; }
}
async function renderPrep() {
  const ins = store.get("ins") || {};
  $("ins-name-in").value = ins.name || ""; $("ins-tel-in").value = ins.tel || "";
  $("voice-on").checked = !store.get("voiceOff");
  const label = { granted: "허용됨", denied: "꺼져 있음 · 휴대폰 설정에서 켜 주세요", prompt: "아직 허용 안 함" };
  const g = await permState("geolocation"), c = await permState("camera");
  setPerm("perm-geo", label[g] || "허용 버튼을 눌러 확인", g === "granted");
  setPerm("perm-cam", label[c] || (store.get("camOk") ? "허용됨" : "허용 버튼을 눌러 확인"), c === "granted" || (c === "unknown" && store.get("camOk")));
  $("data-date").textContent = "데이터 기준 " + DATA_DATE;
  $("app-ver").textContent = "버전 " + VERSION;
}
function setPerm(id, text, good) { $(id).textContent = text; $(id).classList.toggle("good", good); }

// ---------- 홈: 지금 고속도로 위인지 (권한이 이미 있을 때만, 새 권한 창은 띄우지 않음) ----------
async function homeWhere() {
  const el = $("here");
  if ((await permState("geolocation")) !== "granted") return;
  navigator.geolocation.getCurrentPosition(async pos => {
    const { latitude: lat, longitude: lng, accuracy } = pos.coords;
    if (accuracy > 300) return;
    const c = Geo.locate(await loadData(), lat, lng, 0.3);
    el.hidden = false;
    el.classList.toggle("on", !!c.length);
    el.innerHTML = c.length
      ? `<svg><use href="#i-road"/></svg><span>지금 <b>${esc(c[0].route)}</b> 위에 있어요</span>`
      : `<svg><use href="#i-map-pin"/></svg><span>지금은 고속도로가 아니에요 · 일반 도로에서는 112·119로 신고하세요</span>`;
  }, () => {}, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
}

// ---------- 화면 켜 두기 ----------
async function keepAwake() {
  try { if ("wakeLock" in navigator && !S.wake) S.wake = await navigator.wakeLock.request("screen"); } catch {}
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  applySky(); refreshScenes();
  if (S.wake) { S.wake = null; keepAwake(); }
  if ($("s-home").classList.contains("on")) homeWhere();
});

// ---------- 이벤트 ----------
document.addEventListener("click", async e => {
  const el = e.target.closest("[data-act],[data-go],[data-back]");
  if (!el) return;
  if (el.hasAttribute("data-back")) return history.back();
  if (el.dataset.go) { e.preventDefault(); return go(el.dataset.go); }
  const act = el.dataset.act;
  if (act === "consent") { store.set("consent", true); history.replaceState({ s: "home", i: 0 }, ""); show("home"); }
  else if (act === "start") { S.step = 0; keepAwake(); loadData(); locateNow(); go("steps"); }
  else if (act === "jump-where") { keepAwake(); go("where"); }
  else if (act === "speak-step") speak(STEPS[S.step].say);
  else if (act === "step-next") stepNext();
  else if (act === "step-done") { window.speechSynthesis && speechSynthesis.cancel(); history.replaceState({ s: "where", i: depth }, ""); show("where"); speak("잘하셨어요. 이제 녹색 표지판 숫자를 확인해서 신고하세요."); }
  else if (act === "dir") { S.dir = el.dataset.dir; renderDirs(); sentence(); }
  else if (act === "alt") { setRoute(el.dataset.route); applyFix(); }
  else if (act === "pick") { $("km-int").value = ""; $("km-dec").value = ""; S.est = false; $("est-note").hidden = true; setRoute(el.dataset.route); history.back(); }
  else if (act === "photo") go("photo");
  else if (act === "torch") S.torch ? torchOff() : torchOn();
  else if (act === "sms") location.href = "sms:112?body=" + encodeURIComponent(reportText());
  else if (act === "chip") {
    const key = el.parentElement.dataset.key, v = S[key] === el.dataset.v ? "" : el.dataset.v;
    S[key] = v;
    el.parentElement.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.v === v));
  }
  else if (act === "share") share();
  else if (act === "home") { if (depth) history.go(-depth); else show("home"); }
  else if (act === "perm-geo") navigator.geolocation.getCurrentPosition(() => renderPrep(), () => renderPrep(), { timeout: 15000 });
  else if (act === "perm-cam") {
    try { const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }); st.getTracks().forEach(t => t.stop()); store.set("camOk", true); }
    catch { toast("카메라 권한을 받지 못했어요"); }
    renderPrep();
  }
  else if (act === "voice-test") { const off = store.get("voiceOff"); store.set("voiceOff", false); speak("비상등을 켜세요."); store.set("voiceOff", off); }
  else if (act === "save-prep") {
    store.set("ins", { name: $("ins-name-in").value.trim(), tel: $("ins-tel-in").value.trim() });
    store.set("voiceOff", !$("voice-on").checked); store.set("prepped", true);
    toast("저장했어요");
  }
});
["km-int", "km-dec"].forEach(id => $(id).addEventListener("input", e => {
  const el = e.target;
  el.value = el.value.replace(/\D/g, "").slice(0, +el.maxLength);
  if (S.est) { S.est = false; $("km-int").classList.remove("est"); $("km-dec").classList.remove("est"); $("est-note").hidden = true; }
  if (id === "km-int" && el.value.length === 3) $("km-dec").focus();
  sentence();
}));
$("km-int").addEventListener("focus", e => { if (S.est) e.target.select(); });
$("dir-text").addEventListener("input", sentence);

// ---------- 시작 ----------
history.replaceState({ s: home(), i: 0 }, "");
show(home());
applySky();
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js");
  // 화면이 다 뜬 뒤, 장면 파일을 미리 저장해 통신이 안 되는 곳에서도 나오게 한다
  navigator.serviceWorker.ready.then(r => setTimeout(() => r.active && r.active.postMessage("scenes"), 3000));
}
if ("speechSynthesis" in window) speechSynthesis.getVoices();
