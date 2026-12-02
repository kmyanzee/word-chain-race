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

  // 길이 들어갈 칸: 위아래는 길 바깥 테두리에서 화면 끝(아래는 입력창)까지 EDGE_GAP 만큼 똑같이 띄움
  const edgeHalf = BAND / 2 + EDGE;                  // 경로 중심선에서 바깥 테두리까지
  const top = EDGE_GAP + edgeHalf;
  const bottom = H - EDGE_GAP - edgeHalf;
  const right = W - MARGIN - edgeHalf;
  const horseLeft = START_X + HORSE_W;               // 출발점 왼쪽에 말이 설 자리
  const horseTop = MARGIN + HORSE_H - BAND / 2 + 6;  // 출발점이 이보다 아래여야 말이 다 보임
  const shapeW = maxX - minX, shapeH = maxY - minY;

  // 위아래 가운데에 놓았을 때 출발점(말이 서는 곳)이 horseTop 보다 아래에 오도록 크기를 제한
  //   가운데 정렬 시 출발점 높이 = H/2 - (minY+maxY)/2·s + startY·s  ≥ horseTop
  const startFromMid = startY - (minY + maxY) / 2;   // 실루엣 가운데에서 출발점까지(위쪽이면 음수)
  const fitHorse = startFromMid < 0 ? (H / 2 - horseTop) / -startFromMid : Infinity;

  const s = Math.max(0.05, SHAPE_SCALE * Math.min(
    (right - horseLeft) / shapeW,
    (bottom - top) / shapeH,
    fitHorse,
  ));
  // 실루엣을 화면 가운데에 놓음 → 위아래 여백이 같아짐
  // (가로는 출발점 왼쪽에 말이 설 자리가 모자라면 그만큼만 오른쪽으로 비켜 놓음)
  const ox = Math.max((W - shapeW * s) / 2, horseLeft) - minX * s;
  const oy = H / 2 - (minY + maxY) / 2 * s;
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

  // 4) 다듬으면서 모양이 조금 바뀌었으니, 실제 경로 기준으로 다시 화면 가운데에 맞춤
  const px = P.map((p) => p[0]), py = P.map((p) => p[1]);
  const cx = (Math.min(...px) + Math.max(...px)) / 2, cy = (Math.min(...py) + Math.max(...py)) / 2;
  const dx = Math.max(W / 2 - cx, horseLeft - P[0][0]);
  const dy = Math.max(H / 2 - cy, horseTop - P[0][1]);
  P = P.map(([x, y]) => [x + dx, y + dy]);

  // 촘촘한 점들을 그대로 직선으로 이음 (점 간격이 4px 라 매끄러운 곡선으로 보임)
  const f = (n) => n.toFixed(1);
  return 'M' + P.map(([x, y]) => `${f(x)},${f(y)}`).join(' L');
}

// ---------- 경로 다듬기 도구 ----------
const ROUTE_STEP = 4;                 // 경로 점 간격(px)
const EDGE_GAP = 40;                  // 길 바깥 테두리와 화면 위·아래(입력창) 사이 여백(px)
const SHAPE_SCALE = 0.94;             // 들어갈 수 있는 최대 크기보다 조금 작게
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
  // 완주하면 바로 어두워지지 않고, 먼저 빛이 길을 처음부터 끝까지 훑은 뒤 결과 창을 띄움
  if (win) playSweep(showOverlay);
  else showOverlay();
}

function showOverlay() {
  overlay.hidden = false;
  retryBtn.focus();
}

// ---------- 완주 효과: 주황 테두리 선과 글자 위로 빛이 훑고 지나감 ----------
// 테두리 선과 글자를 흰빛으로 칠한 층(#shine)을 하나 더 겹쳐 두고,
// 길을 따라 움직이는 빛 띠(#sweep-band) 모양으로만 보이게 가려서 빛이 지나가는 것처럼 보이게 함.
const shine = document.getElementById('shine');
const shineEdge = document.getElementById('shine-edge');
const sweepBand = document.getElementById('sweep-band');
const SWEEP_MS = 1730;          // 처음부터 끝까지 훑는 시간(ms) — 1300 의 0.75배 속도
const SWEEP_LEN = FONT * 5;     // 빛 띠의 길이(px)
const SWEEP_HOLD_MS = 400;      // 다 훑은 뒤 결과 창이 뜨기까지 기다리는 시간(ms)
let sweepRaf = 0, sweepTimer = 0;

function playSweep(done) {
  stopSweep();
  const big = routeLen * 2 + SWEEP_LEN * 2;
  // 테두리 선만 남기는 모양: 바깥 테두리 너비(흰색)에서 길 안쪽 너비(검은색)를 뺌
  document.getElementById('edge-mask-outer').style.strokeWidth = BAND + EDGE * 2 + 2;
  document.getElementById('edge-mask-inner').style.strokeWidth = BAND - 1;
  shineEdge.style.strokeWidth = BAND + EDGE * 2 + 2;
  sweepBand.style.strokeWidth = BAND + EDGE * 2 + 30;
  shine.style.opacity = 1;
  const t0 = performance.now();
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const frame = (now) => {
    const t = Math.min(1, (now - t0) / SWEEP_MS);
    // 빛 띠가 길 앞쪽 바깥에서 들어와 길 끝 바깥으로 빠져나감
    const from = ease(t) * (routeLen + SWEEP_LEN * 2) - SWEEP_LEN * 1.5;
    sweepBand.style.strokeDasharray = `${SWEEP_LEN} ${big}`;
    sweepBand.style.strokeDashoffset = -from;
    if (t < 1) { sweepRaf = requestAnimationFrame(frame); return; }
    shine.style.opacity = 0;
    sweepTimer = setTimeout(done, SWEEP_HOLD_MS);
  };
  sweepRaf = requestAnimationFrame(frame);
}

function stopSweep() {
  cancelAnimationFrame(sweepRaf);
  clearTimeout(sweepTimer);
  shine.style.opacity = 0;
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
  stopSweep();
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

// 길이 그려지는 영역 크기가 바뀌면(창 크기 변경, 아래 입력창 높이 변화 등) 길을 다시 맞춤 (단어는 그대로 따라감)
let resizeTimer;
let lastBoardSize = '';
new ResizeObserver(() => {
  const size = board.clientWidth + 'x' + board.clientHeight;
  if (size === lastBoardSize) return;
  lastBoardSize = size;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { setupRoute(); updateHint(); }, 150);
}).observe(board);

// ---------- 임시: 자동 진행 (테스트용) ----------
// 버튼을 누르면 국어사전에 있는 낱말(아래 목록)을 끝말잇기 규칙대로 1.5초마다 자동으로 이어 완주까지 달립니다.
// 다 확인하면 이 부분과 index.html 의 auto-play 버튼, style.css 의 #auto-play 를 지우면 돼요.
const autoBtn = document.getElementById('auto-play');
const AUTO_MS = 1500;   // 단어를 잇는 간격(ms) — IDLE_LIMIT(4초)보다 짧아야 멈추지 않음
let autoTimer = null;

// 국어사전에 올라 있는 일반 명사 모음 (자동 진행 전용)
const AUTO_WORDS = `
가방 가수 가위 가족 가구 가지 가로수 가습기 가을 가게 가요 가마 가시 가치 가사 가루 가오리 가야금 가정 가격 가재 가로등 가면 가뭄 가슴 거미 거울 거리 거북이 거인 거실
거지 거품 거름 거위 고구마 고래 고무 고양이 고추 고기 고모 고향 고리 고드름 고치 고사리 고수 고속도로 고슴도치 고개 고등어 고무줄 고깔 고릴라 구두 구름 구리 구멍 구슬 구조
구이 구기자 구역 구급차 구렁이 구더기 구슬비 기차 기린 기자 기러기 기술 기도 기분 기사 기타 기저귀 기계 기억 기와 기지 기후 기름 기둥 기온 기침 기적 나무 나비 나라 나이
나사 나침반 나그네 나루 나팔 나들이 나머지 나물 나방 나이테 나뭇잎 너구리 너비 너울 노래 노루 노트 노을 노인 노동 노력 노예 노선 노랑 노른자 노천 누나 누에 누리 누룽지
누각 누명 다리 다람쥐 다리미 다시마 다락방 다도 다과 다수 다슬기 다이어트 다짐 도로 도시 도토리 도자기 도마 도서관 도끼 도구 도장 도미 도사 도깨비 도화지 도라지 도둑 도마뱀
도시락 도넛 두부 두더지 두루미 두유 두꺼비 두리안 두레박 두건 두뇌 드럼 드레스 드라마 드릴 드라이버 라면 라디오 라이터 라일락 라벤더 레몬 레슬링 레이스 로봇 로켓 로션 리본
리어카 리듬 리모컨 마차 마술 마늘 마루 마을 마녀 마스크 마당 마부 마우스 마이크 마개 마라톤 마중 마법사 머리 머리띠 머루 머플러 모자 모기 모래 모니터 모서리 모이 모과 모델
모습 모양 모험 모닥불 모내기 모퉁이 무지개 무릎 무사 무게 무기 무대 무늬 무궁화 무리 무덤 무료 무화과 무용 무지 미소 미술 미로 미역 미나리 미래 미끄럼틀 미숫가루 미용사
미꾸라지 미역국 미닫이 바다 바지 바나나 바람 바위 바구니 바퀴 바느질 바둑 바이올린 바보 바가지 바닥 바람개비 바자회 보리 보물 보자기 보석 보라 보름달 보리차 보초 보도 보호
보험 보따리 보조개 보일러 부채 부엌 부모 부자 부리 부두 부부 부록 부츠 부엉이 부침개 부싯돌 부지런 비누 비둘기 비행기 비빔밥 비서 비옷 비녀 비타민 비디오 비자 비버 비밀
비계 비눗방울 비석 비단 사과 사자 사슴 사탕 사진 사다리 사막 사랑 사이다 사이렌 사촌 사기 사료 사우나 사회 사리 사냥 사계절 사마귀 사슬 서랍 서점 서류 서리 서커스 서재
서기 서해 소리 소나무 소금 소주 소파 소년 소녀 소라 소매 소시지 소포 소수 소개 소고기 소스 소화기 소나기 소문 소망 소쿠리 수박 수영 수건 수저 수레 수첩 수도 수리 수수
수학 수제비 수염 수족관 수표 수다 수라 수화기 수국 수채화 수달 수선화 수세미 수증기 스키 스케이트 스웨터 스펀지 스님 스승 스카프 스위치 스포츠 스케치북 시계 시장 시소 시금치
시루 시인 시간 시골 시냇물 시조 시래기 시민 시누이 시합 시치미 아기 아이 아버지 아내 아침 아파트 아리랑 아카시아 아저씨 아주머니 아빠 아욱 아마 아궁이 아이스크림 아가미 야구
야자수 야채 야경 야식 야시장 야단법석 어머니 어부 어항 어깨 어린이 어묵 어제 어휘 어금니 어른 어리광 여우 여름 여자 여행 여권 여왕 여드름 여울 여주 여객선 오이 오리 오징어
오소리 오디 오두막 오후 오렌지 오토바이 오르간 오미자 오빠 오누이 오카리나 오아시스 오동나무 오솔길 요리 요정 요일 요구르트 요가 요트 요술 요람 우유 우주 우산 우체국 우비
우물 우리 우동 우표 우엉 우박 우정 우체통 우주선 유리 유령 유자 유치원 유모차 유행 유리병 유채꽃 유니폼 이마 이불 이사 이야기 이리 이빨 이유 이슬 이웃 이자 이모 이발소
이삭 이구아나 이름 이끼 이쑤시개 자동차 자전거 자석 자두 자리 자연 자라 자루 자갈 자세 자유 자수 자물쇠 자녀 자정 자작나무 자주 자랑 자판기 자장가 저녁 저울 저고리 저금통
저수지 저장고 조개 조각 조끼 조기 조카 조리개 조미료 조수 조랑말 조약돌 조회 조사 조명 조롱박 주사 주머니 주스 주전자 주소 주인 주차 주먹 주부 주말 주걱 주사위 주름 주황색
주춧돌 지구 지도 지붕 지우개 지하철 지네 지렁이 지게 지혜 지갑 지팡이 지느러미 지리 지구본 지하수 지름길 차도 차표 차고 차례 차이 차림표 차멀미 치마 치즈 치약 치과 치료
치아 치킨 치타 치어리더 카메라 카드 카레 카누 카페 카네이션 카스텔라 코끼리 코트 코피 코뿔소 코너 코스모스 코알라 코치 쿠키 쿠션 크레파스 크림 크기 크리스마스 크레인 키위
키보드 키다리 타조 타자기 타이어 타일 타악기 타월 타이머 터널 터미널 터전 터줏대감 토끼 토마토 토요일 토스트 토란 토지 토성 트럭 트럼펫 트로피 트랙터 트램펄린 투수 투구 투표
투호 파도 파리 파티 파일 파자마 파스타 파마 파수꾼 파랑새 파인애플 파이프 파래 파전 포도 포크 포장 포수 포옹 포대기 포스터 포구 포도주 프라이팬 프린터 프로그램 피아노 피자
피리 피부 피구 피망 피라미드 피서 하마 하늘 하루 하모니카 하품 하키 하수도 하이에나 하숙 하인 호랑이 호두 호박 호수 호미 호떡 호루라기 호텔 호주머니 호기심 호롱불 후추 후배
후보 후식 후회 휴지 휴가 휴게소 휴일 개미 개구리 개나리 개울 개인 개구쟁이 게임 게시판 계단 계란 계절 계곡 과자 과일 과학 과녁 과수원 교실 교회 교사 교복 교과서 국수 국자
국어 국화 군인 군고구마 군만두 그네 그림 그릇 그물 그림자 금요일 금고 금붕어 김치 김밥 김장 까치 까마귀 까치발 꼬리 꼬마 꼬투리 꿀벌 꿀단지 날개 날씨 날짜 낙타 낙엽 낙지
남자 남편 낭만 내일 내복 내기 냉장고 냄비 눈사람 눈썹 눈사태 달걀 달팽이 달력 달리기 대나무 대문 대추 대장 대포 돼지 동물 동생 동전 동화 동굴 등대 등산 등잔 딸기 딸꾹질
떡볶이 떡국 만두 만화 만세 막대기 막내 매미 매듭 메뚜기 메아리 메기 메밀 문어 문제 문고리 물고기 물감 물개 물방울 박수 박쥐 박물관 반지 반찬 반딧불이 발가락 발자국 발레
밥상 밥그릇 방석 방울 방패 방귀 방송 방아깨비 배추 배구 배꼽 배낭 배드민턴 버스 버섯 버터 버드나무 벌레 벌집 별자리 별똥별 병아리 병원 봉투 봉지 봉숭아 빗자루 빗방울 빨래
빨대 뻐꾸기 산책 산호 산딸기 상자 상추 상어 상장 새우 새싹 새장 생선 생일 생쥐 선물 선생님 선풍기 선인장 세수 세탁기 세배 송아지 송편 송이버섯 숟가락 신문 신발 신호등
실내화 실수 실타래 안경 안개 안마 양말 양파 양초 양치기 역사 역도 역할 연필 연못 연기 연어 연꽃 열쇠 열매 열기구 염소 염색 영화 영양 예술 예절 예보 예약 옥수수 옥상 왕자
왕관 운동화 운동장 원숭이 원두막 은행 은하수 의자 의사 인형 인사 인어 잠자리 잠옷 장갑 장미 장난감 장화 장구 장독대 전화 전기 전구 정원 정거장 정글 정자 젓가락 종이 종소리
줄넘기 줄기 진달래 진주 참새 참외 참기름 창문 창고 책상 책가방 책갈피 청소기 청개구리 초콜릿 초가집 초승달 축구 축제 침대 침낭 콩나물 콩국수 탁자 탁구 탕수육 택시 텔레비전
통조림 통나무 팽이 편지 편의점 풍선 풍차 풍뎅이 필통 한복 할머니 할아버지 해바라기 해적 해파리 해님 햄버거 허수아비 허리띠 화분 화가 화장실 화산 황소 황금
`.trim().split(/\s+/);

// 첫 글자별로 묶어 두기
const AUTO_BY_START = {};
for (const w of AUTO_WORDS) (AUTO_BY_START[w[0]] ||= []).push(w);

// w 다음에 이을 수 있는(아직 안 쓴) 낱말들
function autoNexts(w, used) {
  const out = [];
  for (const s of allowedStarts(w.slice(-1))) {
    for (const x of AUTO_BY_START[s] || []) if (!used.has(x) && x !== w) out.push(x);
  }
  return out;
}

// 막다른 길로 가지 않게 두 수 앞까지 보고, 다음에 이어 갈 길이 많은 낱말 중에서 고름
function autoWord() {
  const used = new Set(words);
  const cands = autoNexts(words[words.length - 1], used);
  if (cands.length === 0) return null;
  const score = (w) => {
    const u = new Set(used).add(w);
    return autoNexts(w, u).filter((x) => autoNexts(x, new Set(u).add(x)).length > 0).length;
  };
  const scored = cands.map((w) => ({ w, s: score(w) + Math.random() * 0.5 })).sort((a, b) => b.s - a.s);
  const good = scored.filter((c) => c.s >= 1).slice(0, 3);
  const pick = good.length ? good : scored.slice(0, 1);
  return pick[Math.floor(Math.random() * pick.length)].w;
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
  else { stopAuto(); message.textContent = '자동 진행: 이어 갈 낱말이 목록에 없어 멈췄어요.'; }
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
