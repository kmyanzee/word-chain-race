'use strict';
// 끝말 경주 V2 — 정적 비주얼 시안.
// 아직 게임 로직(../game.js)과 연결하지 않음. 단어는 보여 주기용 예시.

// ---------- 트랙: 노드 좌표·연결은 tracks/*.js, 그리기는 track.js ----------
const TRACK = window.TRACKS.horseshoe;

// 보여 주기용 예시 단어 (실제 입력과 연결하지 않음)
const SAMPLE_WORDS = ['과자', '자연', '연기자', '자비', '비밀', '밀도', '도둑질', '질타', '타인', '인형'];

// ---------- 말: V1 과 같은 그림·같은 프레임 간격 ----------
const HORSE_FRAMES = ['../assets/horse1.png', '../assets/horse2.png', '../assets/horse3.png'];
const FRAME_MS = 110;             // V1 game.js 의 FRAME_MS 와 같음
const HORSE_START = [68, 102];    // 시작 화면: 첫 노드 왼쪽 (그림 왼쪽 위 좌표)
const HORSE_FINISH = [1514, 116]; // 완주 화면: 깃발 앞

const horseEl = document.getElementById('horse');
const track = renderTrack(
  document.getElementById('stage'),
  document.getElementById('links'),
  document.getElementById('nodes'),
  TRACK,
);

// 앞에서부터 n 개 노드가 채워진 모습
function showFilled(n) {
  for (let i = 0; i < track.count; i++) track.setNode(i, i < n ? SAMPLE_WORDS[i] : null);
  const [x, y] = n === 0 ? HORSE_START
    : n >= track.count ? HORSE_FINISH
    : [track.node(n - 1).x - 143, track.node(n - 1).y - 180]; // 중간 단계: 마지막 노드 위 (임시)
  horseEl.setAttribute('x', x);
  horseEl.setAttribute('y', y);
  runHorse(n > 0); // V1 처럼 시작 전에는 첫 그림에 멈춰 있음
}

// ---------- 말 프레임 바꾸기 ----------
HORSE_FRAMES.forEach((src) => { new Image().src = src; }); // 미리 불러와 깜빡임 방지
let horseFrame = 0;
let frameTimer = null;
function runHorse(on) {
  clearInterval(frameTimer);
  horseFrame = 0;
  horseEl.setAttribute('href', HORSE_FRAMES[0]);
  if (!on) return;
  frameTimer = setInterval(() => {
    horseFrame = (horseFrame + 1) % HORSE_FRAMES.length;
    horseEl.setAttribute('href', HORSE_FRAMES[horseFrame]);
  }, FRAME_MS);
}

// 기본은 완주 화면(10개 모두 채움). 확인용: 주소 끝에 ?step=0 (시작), ?step=5 (진행) 처럼 붙이면 그만큼만 채움.
const step = Number(new URLSearchParams(location.search).get('step'));
showFilled(Number.isInteger(step) && location.search.includes('step') ? Math.max(0, Math.min(track.count, step)) : track.count);
