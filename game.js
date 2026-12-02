// 끝말잇기 경주로 — 입력한 단어가 구불구불 이어져 말이 달릴 길이 됩니다.

// ---------- 설정 ----------
const FIRST_WORD = '과자';   // 시작 단어
const FONT = 36;             // 길 글자 크기(px)
const BAND = Math.round(FONT * 1.4); // 길 폭: 위아래 테두리 선 사이 거리(px), 글자 크기에 맞춰 줄어듦
const EDGE = 3;              // 테두리 선 두께(px)
const HORSE_W = 252;         // 말 그림 너비(px) — style.css 의 .horse img 와 맞출 것
const HORSE_H = Math.round(HORSE_W * 219 / 320);
const START_X = 30;          // 말 꼬리가 시작하는 화면 왼쪽 여백
const MARGIN = 24;           // 화면 가장자리 여백
const FRAME_MS = 110;        // 제 속도로 달릴 때 말 그림 한 장이 보이는 시간(ms)
const IDLE_LIMIT = 4;        // 마지막 단어 이후 이 시간(초) 안에 다음 단어를 못 이으면 실패
const SLOW_START = 1.2;      // 마지막 단어 이후 이 시간(초)까지는 제 속도, 그 뒤로 점점 느려져 IDLE_LIMIT 에 길 끝에서 멈춤
const HORSE_FRAMES = ['assets/horse1.png', 'assets/horse2.png', 'assets/horse3.png'];

const board = document.getElementById('board');
const route = document.getElementById('route');
const edgeOuter = document.getElementById('edge-outer');
const edgeInner = document.getElementById('edge-inner');
const roadText = document.getElementById('road-text');
const goal = document.getElementById('goal');
const horse = document.getElementById('horse');
const horseImg = document.getElementById('horse-img');
const form = document.getElementById('word-form');
const input = document.getElementById('word-input');
const hint = document.getElementById('hint');
const message = document.getElementById('message');

const words = [];

// ---------- 한글 처리 ----------
const HANGUL_START = 0xac00;
const isHangulWord = (w) => /^[가-힣]+$/.test(w);

function decompose(ch) {
  const code = ch.charCodeAt(0) - HANGUL_START;
  return { cho: Math.floor(code / 588), jung: Math.floor((code % 588) / 28), jong: code % 28 };
}
function compose({ cho, jung, jong }) {
  return String.fromCharCode(HANGUL_START + cho * 588 + jung * 28 + jong);
}

// 두음법칙: 녀→여, 력→역, 라→나 등
function dueum(ch) {
  const d = decompose(ch);
  const iyVowels = [2, 6, 7, 12, 17, 20]; // ㅑ ㅕ ㅖ ㅛ ㅠ ㅣ
  if (d.cho === 5) return compose({ ...d, cho: iyVowels.includes(d.jung) ? 11 : 2 }); // ㄹ
  if (d.cho === 2 && iyVowels.includes(d.jung)) return compose({ ...d, cho: 11 });     // ㄴ
  return null;
}

function allowedStarts(lastChar) {
  const alt = dueum(lastChar);
  return alt ? [lastChar, alt] : [lastChar];
}

// ---------- 실루엣 경로 만들기 ----------
// assets/route-shape.png 에 그린 말 머리 선을 따라가는 길.
// 왼쪽 위로 튀어나온 선 끝에서 출발해 귀 → 코 → 턱 → 목 아래 → 등을 지나 안쪽 선 끝에서 끝납니다.
// 아래 좌표는 그 그림(1340×728)의 선을 순서대로 따라 찍은 점들이에요. 화면 크기에 맞춰 늘리고 줄입니다.
const SHAPE = [[183,178], [219,181], [434,181], [539,171], [684,148], [714,141], [740,128], [753,113], [774,78], [787,69], [795,67], [803,68], [818,76], [832,88], [851,110], [872,130], [920,161], [938,176], [952,193], [963,212], [969,233], [977,278], [988,312], [1034,397], [1050,436], [1050,457], [1043,477], [1031,496], [1016,511], [1006,516], [987,519], [969,514], [954,500], [936,472], [912,445], [843,398], [824,389], [815,388], [808,390], [803,395], [799,403], [798,412], [801,433], [842,565], [845,586], [841,618], [832,635], [825,642], [808,650], [776,655], [441,656], [418,654], [408,651], [392,641], [382,624], [377,603], [378,568], [382,548], [402,491], [436,428], [487,354], [556,280], [619,229]];

function buildRoute() {
  const W = board.clientWidth;
  const H = board.clientHeight;
  const xs = SHAPE.map((p) => p[0]);
  const ys = SHAPE.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const startY = SHAPE[0][1];

  // 길이 들어갈 칸: 왼쪽은 출발점 뒤에 말이 설 자리, 위쪽은 말이 화면 위로 잘리지 않을 높이
  const left = START_X + HORSE_W;
  const right = W - MARGIN - BAND / 2;
  const top = MARGIN + BAND / 2;
  const bottom = H - MARGIN - BAND / 2;
  const horseTop = MARGIN + HORSE_H - BAND / 2 + 6;   // 출발점이 이보다 아래여야 말이 다 보임

  const s = Math.max(0.05, Math.min(
    (right - left) / (maxX - minX),
    (bottom - top) / (maxY - minY),
    (bottom - horseTop) / (maxY - startY),
  ));
  // 남는 공간은 가운데 정렬 (단, 출발점이 horseTop 위로 올라가지 않게)
  const ox = left + ((right - left) - (maxX - minX) * s) / 2 - minX * s;
  let oy = top + ((bottom - top) - (maxY - minY) * s) / 2 - minY * s;
  oy = Math.max(oy, horseTop - startY * s);
  let P = SHAPE.map(([x, y]) => [ox + x * s, oy + y * s]);

  // 1) 손으로 따라 찍은 점들은 간격이 들쭉날쭉하고 미세하게 떨려서, 일정한 간격으로 다시 찍고 살짝 다듬음
  P = resample(P, ROUTE_STEP);
  for (let i = 0; i < 8; i++) P = relax(P, 0.5);

  // 2) 너무 급하게 꺾이는 곳(귀 끝, 입 안쪽, 턱 등)은 길 폭보다 좁게 돌면 테두리가 꼬이고 글자가 겹쳐요.
  //    회전 반경이 MIN_RADIUS 보다 작은 곳만 골라 반복해서 둥글게 펴 줌 (나머지 모양은 그대로)
  for (let iter = 0; iter < 400; iter++) {
    const tight = tightMask(P, MIN_RADIUS);
    if (!tight) break;
    P = relax(P, 0.5, tight);
    if (iter % 10 === 9) P = resample(P, ROUTE_STEP);
  }
  P = resample(P, ROUTE_STEP);

  // 3) 안쪽 선 끝은 위쪽 길(등선)과 가까워서, 화면이 작으면 길이 겹칩니다.
  //    겹치는 만큼 끝부분을 잘라 내어 길 사이가 항상 띄워지게 해요.
  const segDist = ([px, py], [ax, ay], [bx, by]) => {
    const vx = bx - ax, vy = by - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1)));
    return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
  };
  const clearance = BAND + EDGE * 2 + 8;
  const skip = Math.ceil((clearance * 2) / ROUTE_STEP);   // 바로 옆(같은 굽이) 점은 비교하지 않음
  const tooClose = (i) => {
    for (let j = 0; j < i - skip; j++) if (segDist(P[i], P[j], P[j + 1]) < clearance) return true;
    return false;
  };
  while (P.length > skip * 2 && tooClose(P.length - 1)) P.pop();

  // 촘촘한 점들을 그대로 직선으로 이음 (점 간격이 4px 라 매끄러운 곡선으로 보임)
  const f = (n) => n.toFixed(1);
  return 'M' + P.map(([x, y]) => `${f(x)},${f(y)}`).join(' L');
}

// ---------- 경로 다듬기 도구 ----------
const ROUTE_STEP = 4;                 // 경로 점 간격(px)
const MIN_RADIUS = BAND * 0.9;        // 길이 이보다 좁게 돌지 않게 (테두리가 꼬이지 않는 최소 회전 반경)

// 선을 따라 일정한 간격으로 점을 다시 찍음
function resample(P, h) {
  const out = [P[0].slice()];
  let carry = 0;
  for (let i = 1; i < P.length; i++) {
    const [ax, ay] = P[i - 1], [bx, by] = P[i];
    const len = Math.hypot(bx - ax, by - ay);
    let t = h - carry;
    while (t <= len) {
      out.push([ax + (bx - ax) * t / len, ay + (by - ay) * t / len]);
      t += h;
    }
    carry = len - (t - h);
  }
  const last = P[P.length - 1];
  if (Math.hypot(last[0] - out[out.length - 1][0], last[1] - out[out.length - 1][1]) > h * 0.3) out.push(last.slice());
  else out[out.length - 1] = last.slice();
  return out;
}

// 각 점을 양옆 점의 가운데 쪽으로 조금 당김 (양 끝점은 고정). mask 가 있으면 표시된 점만
function relax(P, lam, mask) {
  return P.map((p, i) => {
    if (i === 0 || i === P.length - 1 || (mask && !mask[i])) return p;
    const mx = (P[i - 1][0] + P[i + 1][0]) / 2, my = (P[i - 1][1] + P[i + 1][1]) / 2;
    return [p[0] + (mx - p[0]) * lam, p[1] + (my - p[1]) * lam];
  });
}

// 회전 반경이 r 보다 작은 점(과 그 주변)을 표시. 하나도 없으면 null
function tightMask(P, r) {
  const k = Math.max(2, Math.round(r / 3 / ROUTE_STEP));   // 반경을 잴 때 앞뒤로 볼 점 수
  const mask = new Array(P.length).fill(false);
  let any = false;
  for (let i = k; i < P.length - k; i++) {
    const [ax, ay] = P[i - k], [bx, by] = P[i], [cx, cy] = P[i + k];
    const cross = Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
    const R = (Math.hypot(bx - ax, by - ay) * Math.hypot(cx - bx, cy - by) * Math.hypot(cx - ax, cy - ay)) / (2 * cross || 1e-9);
    if (R < r) {
      any = true;
      for (let j = Math.max(1, i - 2 * k); j <= Math.min(P.length - 2, i + 2 * k); j++) mask[j] = true;
    }
  }
  return any ? mask : null;
}

let routeLen = 0;

function setupRoute() {
  route.setAttribute('d', buildRoute());
  routeLen = route.getTotalLength();
  horseSnap = true;      // 길이 새로 그려지면 말 방향도 바로 맞춤
  edgeOuter.style.strokeWidth = BAND + EDGE * 2;
  edgeInner.style.strokeWidth = BAND;
  roadText.style.fontSize = FONT + 'px';
  const end = route.getPointAtLength(routeLen);
  // 결승 깃발은 길 끝의 오른쪽 옆(말 머리 안쪽 빈 곳)에 세움
  const back = route.getPointAtLength(Math.max(0, routeLen - 20));
  const len = Math.hypot(end.x - back.x, end.y - back.y) || 1;
  const nx = -(end.y - back.y) / len, ny = (end.x - back.x) / len;   // 진행 방향의 오른쪽
  goal.setAttribute('x', end.x + nx * (BAND / 2 + 26));
  goal.setAttribute('y', end.y + ny * (BAND / 2 + 26) + 12);
  findCorners();
  layoutWords();          // 길 모양이 바뀌었으니 단어 위치도 다시 계산
}

// ---------- 길이 휘는 정도 ----------
// 길이 휘는 곳에서는 글자의 안쪽 가장자리끼리 가까워져 겹칩니다.
// 길을 따라 "여기까지 얼마나 돌았나"를 미리 쌓아 두고, 휘는 정도만큼 그 자리의 글자 간격을 넓혀요.
// 그래서 모서리에서도 단어를 비워 두지 않고, 겉으로는 곧은 곳과 비슷한 간격으로 보이게 이어집니다.
const TURN_STEP = 2;        // 휘는 정도를 재는 간격(px)
let turnSum = [];           // turnSum[i] = 길 처음부터 i*TURN_STEP 까지 돈 각도의 합(라디안)

function findCorners() {
  turnSum = [0];
  let prev = null;
  for (let d = 0; d <= routeLen; d += TURN_STEP) {
    const a = route.getPointAtLength(d);
    const b = route.getPointAtLength(Math.min(routeLen, d + TURN_STEP));
    const h = Math.atan2(b.y - a.y, b.x - a.x);
    if (prev !== null) {
      const t = h - prev;
      turnSum.push(turnSum[turnSum.length - 1] + Math.abs(Math.atan2(Math.sin(t), Math.cos(t))));
    }
    prev = h;
  }
}

// d 근처에서 길이 휘는 정도(곡률, 1/반경)
function curvatureAt(d) {
  const half = FONT * 0.5;
  const i0 = Math.max(0, Math.min(turnSum.length - 1, Math.floor((d - half) / TURN_STEP)));
  const i1 = Math.max(0, Math.min(turnSum.length - 1, Math.ceil((d + half) / TURN_STEP)));
  return i1 > i0 ? (turnSum[i1] - turnSum[i0]) / ((i1 - i0) * TURN_STEP) : 0;
}

// 휜 곳에서 간격을 얼마나 넓힐지: 길 중심에서 half 만큼 떨어진 곳(글자 안쪽)이
// 곧은 길에서와 같은 간격이 되도록 길 중심에서는 그만큼 더 띄움
// 글자 사이는 살짝만(안쪽 끝이 닿을락 말락), 단어 사이는 넉넉히 넓혀서 단어 구분이 흐려지지 않게
const spreadAt = (d, half = FONT * 0.25) => 1 / Math.max(0.5, 1 - half * curvatureAt(d));

// ---------- 단어 깔기 ----------
// 글자 하나하나를 따로 길 위에 놓아서(가운데 정렬), 자리마다 간격을 다르게 줄 수 있게 함
const ROAD_START = 14;           // 첫 글자 앞 여백(px)
const WORD_GAP = FONT * 0.5;     // 단어 사이 간격(px): 글자 반 칸
const wordEls = [];              // 단어마다 글자 <text> 들의 배열
let laidEnd = 0;                 // 마지막 단어 끝 위치(길 위 거리)

function layWord(word) {
  const chars = [];
  for (const ch of word) {
    const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t.setAttribute('dy', '0.34em');
    t.setAttribute('text-anchor', 'middle');
    const tp = document.createElementNS('http://www.w3.org/2000/svg', 'textPath');
    tp.setAttribute('href', '#route');
    tp.textContent = ch;
    t.appendChild(tp);
    roadText.appendChild(t);
    chars.push(t);
  }
  wordEls.push(chars);
  words.push(word);
  layoutWords();
}

// 단어를 앞에서부터 차례로 이어 놓되, 휘는 곳에서는 글자와 단어 사이를 그만큼 넓힘
function layoutWords() {
  let cursor = ROAD_START;
  laidEnd = 0;
  for (const chars of wordEls) {
    for (const t of chars) {
      const w = t.getComputedTextLength();
      const adv = w * spreadAt(cursor + w / 2);
      t.firstChild.setAttribute('startOffset', (cursor + adv / 2).toFixed(1));
      cursor += adv;
    }
    laidEnd = cursor;
    cursor += WORD_GAP * spreadAt(cursor + WORD_GAP / 2, FONT * 0.5);
  }
  updateEdges();
}

// 지금까지 깔린 길 길이(마지막 단어 끝 + 여백), 경로 끝을 넘지 않게
function roadLength() {
  return Math.min(routeLen, laidEnd + 10);
}

// 테두리 선은 글자가 있는 곳까지만 보이게
function updateEdges() {
  const dash = `${roadLength()} ${routeLen + 100}`;
  edgeOuter.style.strokeDasharray = dash;
  edgeInner.style.strokeDasharray = dash;
}

// ---------- 말 ----------
HORSE_FRAMES.forEach((src) => { new Image().src = src; }); // 미리 불러와 깜빡임 방지

let progress = 0;        // 말 코끝이 길 위에서 나아간 거리(px)
let horseFrame = 0;
let frameTimer = 0;
let started = false;     // 첫 단어를 이으면 출발
let finished = false;    // 도착 또는 실패로 게임이 끝남
let idle = 0;            // 마지막 단어를 이은 뒤 지난 시간(초)

// 말 방향 정하기
//  1) 코끝과 몸길이만큼 뒤쪽, 두 점을 모두 길 위에 올리고 그 두 점을 잇는 방향으로 기울임
//     → 커브에서도 몸통이 길 위에 얹혀 따라감 (기차 한 칸이 레일을 따라가듯)
//  2) 그 방향으로 바로 돌지 않고 매 프레임 조금씩 다가감 → 급한 꺾임에서도 부드럽게
//  3) 왼쪽으로 달릴 때 뒤집기는 여유를 두고(110°/70°), 짧게 접히듯 바뀜 → 수직 구간에서 깜빡이지 않음
const BODY = HORSE_W * 0.75;   // 코끝에서 뒷다리까지 길이(px)
const TURN_RATE = 10;          // 클수록 빨리 돎
const FLIP_TIME = 0.18;        // 뒤집히는 데 걸리는 시간(초)
const FLIP_ON = Math.cos(110 * Math.PI / 180);   // 이보다 왼쪽을 향하면 뒤집음
const FLIP_OFF = Math.cos(70 * Math.PI / 180);   // 이보다 오른쪽을 향하면 되돌림

let horseAng = 0;      // 지금 말이 향한 방향(라디안)
let horseFlip = 1;     // 1 = 그대로, -1 = 뒤집힘(왼쪽으로 달림), 그 사이 = 뒤집히는 중
let flipTarget = 1;
let horseSnap = true;  // 다음 프레임에 각도를 바로 맞춤 (시작·다시하기·화면 크기 변경)

// 길 위의 점. 출발점보다 뒤(음수)면 출발 방향으로 곧게 늘려서 계산
function pointOnRoute(d) {
  if (d >= 0) return route.getPointAtLength(Math.min(routeLen, d));
  const p0 = route.getPointAtLength(0);
  const p1 = route.getPointAtLength(Math.min(routeLen, 2));
  const len = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
  return { x: p0.x + (p1.x - p0.x) / len * d, y: p0.y + (p1.y - p0.y) / len * d };
}

function placeHorse(dt = 0) {
  const s = Math.max(0, Math.min(routeLen, progress));
  const nose = pointOnRoute(s);
  const tail = pointOnRoute(s - BODY);
  const target = Math.atan2(nose.y - tail.y, nose.x - tail.x);

  if (horseSnap) {
    horseAng = target;
  } else {
    let diff = target - horseAng;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));   // -180°~180° 사이로
    horseAng += diff * (1 - Math.exp(-TURN_RATE * dt));
    horseAng = Math.atan2(Math.sin(horseAng), Math.cos(horseAng));   // 각도가 계속 쌓이지 않게
  }

  const c = Math.cos(horseAng);
  if (c < FLIP_ON) flipTarget = -1;
  else if (c > FLIP_OFF) flipTarget = 1;
  if (horseSnap) horseFlip = flipTarget;
  else {
    const step = (2 / FLIP_TIME) * dt;
    horseFlip += Math.max(-step, Math.min(step, flipTarget - horseFlip));
  }
  horseSnap = false;

  // 진행 방향으로 돌린 뒤 위아래로 뒤집으면, 왼쪽으로 달릴 때 좌우 반전 + 바로 선 모습과 같음.
  // 뒤집히는 중에는 길 위로 납작하게 접혔다 펴지는 모양이 됨
  horse.style.transform =
    `translate(${nose.x}px, ${nose.y}px) rotate(${horseAng}rad) scaleY(${horseFlip}) ` +
    `translate(${-HORSE_W + 8}px, ${-HORSE_H + BAND / 2 - 8}px)`;
}

// ---------- 말 속도 ----------
// 단어를 이을 때마다 "지금 위치 → 새 길 끝" 구간을 IDLE_LIMIT 초 동안 달리도록 속도를 정합니다.
//  - 처음 SLOW_START 초는 일정한 속도(cruise)로 달리고
//  - 그 뒤로 점점 느려져 IDLE_LIMIT 초에 딱 길 끝에서 멈춥니다.
// 단어를 빨리 이을수록 남은 길이 길어지니 말도 더 빨리 달려요.
let segFrom = 0;   // 구간 시작 위치
let segTo = 0;     // 구간 끝(길 끝)
let cruise = 0;    // 이번 구간의 제 속도(px/초)

function startSegment() {
  segFrom = progress;
  segTo = roadLength();
  idle = 0;
  cruise = (segTo - segFrom) / (SLOW_START + (IDLE_LIMIT - SLOW_START) / 2);
}

// t초 지났을 때 구간에서 나아간 거리와 그때 속도
function segmentAt(t) {
  const T = IDLE_LIMIT, t1 = SLOW_START, v = cruise;
  if (t <= t1) return { dist: v * t, speed: v };
  const u = Math.min(t, T) - t1;
  const slow = T - t1;
  return { dist: v * t1 + v * (u - (u * u) / (2 * slow)), speed: v * (1 - u / slow) };
}

let lastTime = performance.now();
function tick(now) {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;

  if (!finished) {
    let power = 0;   // 다리 움직임 빠르기 (1 = 제 속도, 0 = 멈춤) — 첫 단어 전에는 말1 그림으로 정지
    if (started) {
      idle += dt;
      const { dist, speed } = segmentAt(idle);
      progress = Math.min(segTo, segFrom + dist);
      power = cruise > 0 ? speed / cruise : 0;

      if (progress >= routeLen - 1) endGame(true);
      else if (idle >= IDLE_LIMIT) endGame(false);
    }

    // 스톱모션: 말1 → 말2 → 말3 반복. 느려질수록 다리도 느리게
    frameTimer += dt * 1000 * power;
    if (frameTimer >= FRAME_MS) {
      frameTimer = 0;
      horseFrame = (horseFrame + 1) % HORSE_FRAMES.length;
      horseImg.src = HORSE_FRAMES[horseFrame];
    }
  }

  placeHorse(dt);
  requestAnimationFrame(tick);
}

// ---------- 게임 끝 / 다시하기 ----------
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayText = document.getElementById('overlay-text');
const retryBtn = document.getElementById('retry');

function endGame(win) {
  finished = true;
  input.disabled = true;
  form.querySelector('button').disabled = true;
  const count = words.length - 1;
  if (win) {
    overlayTitle.textContent = '🏁 도착!';
    overlayText.textContent = `단어 ${count}개로 결승점까지 길을 이었어요.`;
  } else {
    overlayTitle.textContent = '게임 실패';
    overlayText.textContent = `${IDLE_LIMIT}초 안에 단어를 잇지 못해 말이 멈췄어요. (이은 단어 ${count}개)`;
  }
  overlay.classList.toggle('win', win);
  overlay.hidden = false;
  retryBtn.focus();
}

function restart() {
  words.length = 0;
  roadText.textContent = '';
  wordEls.length = 0;
  laidEnd = 0;
  progress = 0;
  idle = 0;
  segFrom = segTo = cruise = 0;
  started = false;
  finished = false;
  horseFrame = 0;
  horseImg.src = HORSE_FRAMES[0];
  overlay.hidden = true;
  message.textContent = '';
  input.value = '';
  input.disabled = false;
  form.querySelector('button').disabled = false;
  setupRoute();          // 길 다시 그리기
  layWord(FIRST_WORD);
  updateHint();
  input.focus();
}

retryBtn.addEventListener('click', restart);

// ---------- 안내 문구 ----------
function updateHint() {
  if (finished) return;
  const lastChar = words[words.length - 1].slice(-1);
  const starts = allowedStarts(lastChar);
  const lead = started ? '' : '단어를 이으면 말이 출발해요! · ';
  const left = Math.max(0, Math.round((routeLen - roadLength()) / FONT));
  const tail = roadLength() >= routeLen ? '길 완성! 결승점까지 달려요' : `결승점까지 약 ${left}글자`;
  hint.innerHTML = `${lead}다음 단어는 <b>${starts.join(' / ')}</b>(으)로 시작 · ${tail}`;
}

// ---------- 입력 처리 ----------
function reject(msg) {
  message.textContent = msg;
  input.classList.remove('shake');
  void input.offsetWidth;
  input.classList.add('shake');
}

function addWord(raw) {
  if (finished) return;
  const word = raw.trim();
  if (!word) return;
  if (!isHangulWord(word)) return reject('한글 단어만 입력할 수 있어요.');
  if (word.length < 2) return reject('두 글자 이상 입력해 주세요.');
  if (words.includes(word)) return reject(`'${word}'는 이미 사용한 단어예요.`);
  if (roadLength() >= routeLen) return reject('길이 이미 결승점까지 이어졌어요!');

  const starts = allowedStarts(words[words.length - 1].slice(-1));
  if (!starts.includes(word[0])) {
    return reject(`'${starts.join("' 또는 '")}'(으)로 시작해야 해요.`);
  }

  layWord(word);
  started = true;
  startSegment();         // 새 길 끝을 향해 다시 제 속도로
  message.textContent = '';
  input.value = '';
  updateHint();
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  addWord(input.value);
  input.focus();
});

// 한글 IME 조합 중 Enter 가 두 번 들어가는 문제 방지
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.isComposing) e.preventDefault();
});

// 아무 곳이나 키를 누르면 입력창으로 포커스
document.addEventListener('keydown', (e) => {
  if (!overlay.hidden) return;
  if (document.activeElement !== input && e.key.length === 1 && !e.metaKey && !e.ctrlKey) {
    input.focus();
  }
});

// 화면 크기가 바뀌면 길을 화면에 맞춰 다시 그림 (단어는 그대로 따라감)
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { setupRoute(); updateHint(); }, 200);
});

// ---------- 임시: 자동 진행 (테스트용) ----------
// 버튼을 누르면 규칙에 맞는 가짜 단어(앞 단어 끝 글자 + 아무 글자)를 1.5초마다 자동으로 이어 완주까지 달립니다.
// 다 확인하면 이 부분과 index.html 의 auto-play 버튼, style.css 의 #auto-play 를 지우면 돼요.
const autoBtn = document.getElementById('auto-play');
const AUTO_MS = 1500;   // 단어를 잇는 간격(ms) — IDLE_LIMIT(4초)보다 짧아야 멈추지 않음
const AUTO_SYLLABLES = '가나다라마바사아자차카타파하고노도로모보소오조호구누두루무부수우주후기니디리미비시이지치';
let autoTimer = null;

function autoWord() {
  const starts = allowedStarts(words[words.length - 1].slice(-1));
  for (let tries = 0; tries < 50; tries++) {
    let w = starts[0];
    const n = 1 + Math.floor(Math.random() * 2);   // 2~3글자
    for (let i = 0; i < n; i++) w += AUTO_SYLLABLES[Math.floor(Math.random() * AUTO_SYLLABLES.length)];
    if (!words.includes(w)) return w;
  }
  return null;
}

function stopAuto() {
  clearInterval(autoTimer);
  autoTimer = null;
  autoBtn.classList.remove('on');
  autoBtn.textContent = '▶ 자동 진행(테스트)';
}

function autoStep() {
  if (finished || roadLength() >= routeLen) return stopAuto();
  const w = autoWord();
  if (w) addWord(w);
}

autoBtn.addEventListener('click', () => {
  if (autoTimer) return stopAuto();
  if (finished) restart();
  autoBtn.classList.add('on');
  autoBtn.textContent = '■ 자동 진행 멈추기';
  autoStep();
  autoTimer = setInterval(autoStep, AUTO_MS);
});

// ---------- 시작 ----------
setupRoute();
layWord(FIRST_WORD);
updateHint();
// 글꼴이 늦게 불러와지면 글자 폭이 바뀌므로 다시 계산
document.fonts && document.fonts.ready.then(() => { layoutWords(); updateHint(); });
requestAnimationFrame(tick);
