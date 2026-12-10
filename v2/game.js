'use strict';
// 끝말 경주 V2 — 입력한 단어가 고른 트랙(말발굽 / 말 옆모습)의 노드를 하나씩 채움.
// 끝말잇기 판정은 V1 과 같은 ../rules.js 를 그대로 씀.
// 제한 시간도 V1 과 같음: 마지막 단어 뒤 IDLE_LIMIT 초 안에 다음 단어를 못 이으면 실패.

// ---------- 트랙: 노드 좌표·연결은 tracks/*.js, 그리기는 track.js ----------
// 게임 규칙·입력·타이머·말은 하나로 같이 쓰고, 트랙 데이터만 고른 코스에 따라 바뀜.
const TRACK_ORDER = ['horseshoe', 'profile'];   // 선택 화면에 놓이는 순서
let trackKey = TRACK_ORDER[0];
let TRACK = window.TRACKS[trackKey];

// ---------- 말: V1 과 같은 그림·같은 프레임 간격 ----------
const HORSE_FRAMES = ['../assets/horse1.png', '../assets/horse2.png', '../assets/horse3.png'];
const FRAME_MS = 110;                       // V1 game.js 의 FRAME_MS 와 같음
const HORSE_W = 286;                        // 말 그림 너비(트랙 좌표 단위) — 시안과 같은 크기
const HORSE_H = HORSE_W * 219 / 320;        // 그림 비율 그대로 (horse1~3.png 는 320×219)
// 그림 안에서 말 몸통이 차지하는 부분(가로 21~317, 세로 2~173 px)의 가운데와 길이
const HORSE_CX = HORSE_W * 169 / 320;
const HORSE_CY = HORSE_H * 87.5 / 219;
const HORSE_BODY = HORSE_W * (317 - 21) / 320;  // 코끝~꼬리 길이
const HORSE_GAP = 6;                        // 노드에서 기다릴 때 코끝과 원 테두리 사이 틈

const form = document.getElementById('word-form');
const input = document.getElementById('word-input');
const hint = document.getElementById('hint');
const message = document.getElementById('message');
let track = null;  // renderTrack 이 돌려준 도구 (loadTrack 에서 정함)

// 말 그림: 몸통 가운데가 (0,0) 에 오게 놓고, 바깥 g 를 옮기고 돌림
const horseEl = document.getElementById('horse');
const horseImg = document.getElementById('horse-img');
horseImg.setAttribute('width', HORSE_W);
horseImg.setAttribute('height', HORSE_H);
horseImg.setAttribute('x', -HORSE_CX);
horseImg.setAttribute('y', -HORSE_CY);
const sprite = new HorseSprite(horseImg, HORSE_FRAMES, FRAME_MS);

let motion = null;  // 말이 달리는 길 (loadTrack 에서 정함)

// 트랙 바꾸기: 노드·연결선·깃발을 새로 그리고, 말이 달릴 길을 새 트랙 좌표로 만듦
function loadTrack(key) {
  trackKey = key;
  TRACK = window.TRACKS[key];
  track = renderTrack(
    document.getElementById('stage'),
    document.getElementById('links'),
    document.getElementById('nodes'),
    document.getElementById('flag'),
    TRACK,
  );
  // 말이 달리는 길: 출발점 → 노드 1 → … → 마지막 노드 → 도착점 (연결선 위를 그대로 지나감)
  motion = new HorseMotion([
    [TRACK.start.x, TRACK.start.y],
    ...TRACK.nodes.map((n) => [n.x, n.y]),
    [TRACK.finish.x, TRACK.finish.y],
  ], HORSE_BODY, TRACK.startAngle ?? null);
  document.body.dataset.track = key;
}
loadTrack(trackKey);

// 단어 n 개를 이었을 때 말이 기다릴 곳(경로 위 거리)
//  0개: 출발점 / 노드 수만큼: 깃발 앞 도착점
//  그 사이: n 번째 노드 바로 앞(코끝이 원 앞에서 멈춤).
//         단, 연결선이 짧아 그러면 꼬리가 앞 노드 글자를 덮게 되면, 두 원 사이 한가운데서 기다림
function horseStop(n) {
  if (n <= 0) return 0;
  if (n >= track.count) return motion.total;
  const segStart = motion.distanceTo(n - 1);
  const segEnd = motion.distanceTo(n);
  const beforeNode = segEnd - (TRACK.nodeRadius + HORSE_GAP + HORSE_BODY / 2);
  if (n === 1) return beforeNode;         // 출발점 쪽에는 노드가 없음
  const middle = (segStart + segEnd) / 2; // 두 원 크기가 같아서, 원 가운데끼리의 한가운데 = 두 원 테두리 사이 한가운데
  return Math.max(beforeNode, middle);
}

// ---------- 제한 시간 (V1 과 같음) ----------
const IDLE_LIMIT = 4;     // 마지막 단어 이후 이 시간(초) 안에 다음 단어를 못 이으면 실패 (V1 IDLE_LIMIT)
const WIN_HOLD_MS = 600;  // 말이 깃발 앞에 멈춘 뒤 결과 창이 뜨기까지 기다리는 시간(ms)
let started = false;      // 첫 단어를 이었는지 (V1 처럼 첫 단어 전에는 시간이 흐르지 않음)
let finished = false;     // 게임이 끝났는지 (완주 또는 실패)
let idle = 0;             // 마지막 단어 이후 지난 시간(초)

// 이은 단어들. 단어 하나 = 노드 하나 (i 번째 단어 → i 번째 노드). 글자 수는 노드 위치와 상관없음.
const words = [];

// ---------- 화면 그리기: words 에 맞춰 노드·연결선·말 ----------
function render() {
  const n = words.length;
  for (let i = 0; i < track.count; i++) track.setNode(i, i < n ? words[i] : null);
  motion.setTarget(horseStop(n));   // 새로 켜진 연결선을 따라 다음 노드로 달려감
  document.body.dataset.state = n === 0 ? 'start' : n >= track.count ? 'finish' : 'progress';
  updateHint();
  updateTestPanel();
}

// ---------- 말 움직이기: 이동(motion)이 정한 빠르기로 스톱모션(sprite)을 돌림 ----------
let lastTime = performance.now();
function tick(now) {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  const power = motion.update(dt);
  if (!finished) sprite.update(dt, power);   // 게임이 끝나면 다리도 멈춤
  horseEl.setAttribute('transform', motion.transform());

  if (started && !finished) {
    if (words.length >= track.count) {
      // 노드를 다 채우면 시간 제한 없이, 말이 깃발 앞에 도착하면 완주
      if (motion.d >= motion.total - 0.5) endGame(true);
    } else {
      idle += dt;
      if (idle >= IDLE_LIMIT) endGame(false);
    }
  }
  requestAnimationFrame(tick);
}

// ---------- 안내 문구 ----------
function updateHint() {
  const left = track.count - words.length;
  if (left <= 0) {
    hint.innerHTML = `<b>완주!</b> 노드 ${track.count}개를 모두 이었어요`;
    return;
  }
  const head = words.length === 0
    ? '첫 단어는 아무 단어나 · '
    : `다음 단어는 <b>${allowedStarts(words[words.length - 1].slice(-1)).join(' / ')}</b>(으)로 시작 · `;
  hint.innerHTML = `${head}도착까지 ${left}단어`;
}

// ---------- 입력 처리 (V1 addWord 와 같은 순서로 판정) ----------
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
  const shapeError = checkWordShape(word, words);
  if (shapeError) return reject(shapeError);
  if (words.length >= track.count) return reject('이미 도착 지점까지 이어졌어요!');
  if (words.length > 0) {
    const chainError = checkWordChain(word, words[words.length - 1]);
    if (chainError) return reject(chainError);
  }

  words.push(word);       // 통과한 단어만 다음 노드를 채움
  started = true;
  idle = 0;               // 제한 시간 다시 4초부터
  message.textContent = '';
  input.value = '';
  render();
  if (words.length >= track.count) {
    input.disabled = true;
    form.querySelector('button').disabled = true;
  }
}

// ---------- 게임 끝: 완주 / 실패 화면 ----------
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayText = document.getElementById('overlay-text');
const retryBtn = document.getElementById('retry');
const homeBtn = document.getElementById('home');
let overlayTimer = 0;

function endGame(win) {
  finished = true;
  input.disabled = true;
  form.querySelector('button').disabled = true;
  const count = words.length;
  if (win) {
    overlayTitle.textContent = '도착!';
    overlayText.textContent = `단어 ${count}개로 깃발까지 길을 이었어요.`;
  } else {
    overlayTitle.textContent = '게임 실패';
    overlayText.textContent = `${IDLE_LIMIT}초 안에 단어를 잇지 못해 말이 멈췄어요. (이은 단어 ${count}개)`;
  }
  overlay.classList.toggle('win', win);
  // 완주하면 바로 덮지 않고, 깃발 앞에 선 말과 완성된 말발굽을 잠깐 보여 준 뒤 띄움
  overlayTimer = setTimeout(showOverlay, win ? WIN_HOLD_MS : 0);
}

function showOverlay() {
  overlay.hidden = false;
  retryBtn.focus();
}

retryBtn.addEventListener('click', () => restart());   // 다시하기: 같은 코스로 바로 새 게임, 입력창에 커서
homeBtn.addEventListener('click', () => showSelect());  // 처음으로: 코스 선택 화면으로

function restart({ focus = true } = {}) {
  clearTimeout(overlayTimer);
  overlay.hidden = true;
  started = false;
  finished = false;
  idle = 0;
  words.length = 0;
  message.textContent = '';
  input.value = '';
  input.disabled = false;
  form.querySelector('button').disabled = false;
  render();
  motion.snap(0);      // 출발점으로 바로
  track.skipAnimation(); // 선도 바로 회색으로
  sprite.reset();      // 말1 그림으로 멈춤
  if (focus) input.focus();
  else input.blur();
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  addWord(input.value);
  input.focus();
});

// 한글 IME 조합 중 Enter 가 두 번 들어가는 문제 방지 (V1 과 같음)
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.isComposing) e.preventDefault();
});

// 아무 곳이나 키를 누르면 입력창으로 포커스 (V1 과 같음)
document.addEventListener('keydown', (e) => {
  if (!overlay.hidden || !selectScreen.hidden) return;
  if (!input.disabled && document.activeElement !== input && e.key.length === 1 && !e.metaKey && !e.ctrlKey) {
    input.focus();
  }
});

// ---------- 코스 선택 화면 ----------
// 카드는 tracks/*.js 데이터로 만듦: 미리보기는 그 트랙의 노드·연결선·깃발을 완주 모습으로 작게 그린 것
const selectScreen = document.getElementById('select');
const cardsEl = document.getElementById('cards');
const startBtn = document.getElementById('start');
let chosen = trackKey;

for (const key of TRACK_ORDER) {
  const t = window.TRACKS[key];
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'card';
  card.dataset.track = key;
  card.setAttribute('role', 'radio');
  const preview = document.createElementNS(SVG_NS, 'svg');
  preview.setAttribute('class', 'preview');
  preview.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  drawPreview(preview, t);
  const title = document.createElement('span');
  title.className = 'card-title';
  title.textContent = t.title;
  const name = document.createElement('span');
  name.className = 'card-name';
  name.textContent = `${t.name} 코스`;
  card.append(preview, title, name);
  card.addEventListener('click', () => choose(key));
  card.addEventListener('dblclick', () => { choose(key); startGame(); }); // 두 번 누르면 바로 시작
  cardsEl.appendChild(card);
}

function choose(key) {
  chosen = key;
  for (const c of cardsEl.children) {
    const on = c.dataset.track === key;
    c.classList.toggle('selected', on);
    c.setAttribute('aria-checked', on);
  }
}

// 카드 사이를 ← → 로도 고를 수 있게
cardsEl.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const i = TRACK_ORDER.indexOf(chosen) + (e.key === 'ArrowRight' ? 1 : -1);
  const key = TRACK_ORDER[(i + TRACK_ORDER.length) % TRACK_ORDER.length];
  choose(key);
  cardsEl.querySelector(`[data-track="${key}"]`).focus();
  e.preventDefault();
});

function showSelect() {
  restart({ focus: false });   // 뒤에서 진행 중이던 게임은 멈추고 비움
  input.disabled = true;       // 선택 화면에서는 단어 입력 안 됨
  form.querySelector('button').disabled = true;
  choose(trackKey);            // 방금 하던 코스가 골라진 채로
  selectScreen.hidden = false;
  startBtn.focus();
}

// 시작하기: 고른 코스로 바꾸고 기존 게임 시작(restart)으로 이어짐
function startGame() {
  if (chosen !== trackKey) loadTrack(chosen);
  selectScreen.hidden = true;
  restart();
}
startBtn.addEventListener('click', startGame);

// ---------- 임시: 상태 확인용 버튼 (테스트용) ----------
// 다 확인하면 index.html 의 #test-panel 과 이 구역을 지우면 됨.
// 예시 단어는 끝말잇기가 맞게 이어지는 순서라, 판정을 그대로 통과함.
const SAMPLE_WORDS = ['과자', '자연', '연기자', '자비', '비밀', '밀도', '도둑질', '질타', '타인', '인형'];
const testPanel = document.getElementById('test-panel');

function fillSamples(n) {
  restart();
  for (const w of SAMPLE_WORDS.slice(0, n)) addWord(w);
  motion.snap(horseStop(words.length)); // 테스트 버튼은 말을 바로 그 자리에
  track.skipAnimation();
  // 테스트 버튼으로 채운 뒤에는 시간이 흐르지 않음 (보기만 할 수 있게). 다음 단어를 직접 치면 다시 흐름.
  // 단, '완주'는 결과 화면까지 확인할 수 있게 그대로 둠
  if (words.length < track.count) started = false;
}
function updateTestPanel() {
  if (!testPanel) return;
  const state = document.body.dataset.state;
  testPanel.querySelector('[data-act="add"]').disabled = words.length >= track.count;
  testPanel.querySelector('.count').textContent = `${words.length} / ${track.count}`;
  for (const b of testPanel.querySelectorAll('[data-state]')) b.classList.toggle('on', b.dataset.state === state);
}
testPanel?.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.state === 'start') restart();
  else if (b.dataset.state === 'progress') fillSamples(5);
  else if (b.dataset.state === 'finish') fillSamples(track.count);
  else if (b.dataset.act === 'add') {
    // 다음 예시 단어를 실제 입력처럼 넣어 봄 (직접 친 단어와 안 이어지면 판정에서 걸림)
    addWord(SAMPLE_WORDS[words.length] ?? '');
  }
});

// ---------- 시작 ----------
// 처음에는 코스 선택 화면부터.
// 확인용: 주소 끝에 ?track=profile 을 붙이면 그 코스로 바로 시작, ?step=5 를 더 붙이면 예시 단어로 그만큼 채운 상태로 시작
const params = new URLSearchParams(location.search);
const step = Number(params.get('step'));
if (window.TRACKS[params.get('track')] || params.has('step')) {
  chosen = window.TRACKS[params.get('track')] ? params.get('track') : trackKey;
  startGame();
  if (params.has('step') && Number.isInteger(step) && step > 0) fillSamples(Math.min(track.count, step));
} else {
  render();
  showSelect();
}
requestAnimationFrame(tick);
