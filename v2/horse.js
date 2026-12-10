'use strict';
// 말 — 두 부분으로 나눠 관리
//  1) HorseSprite: 그림 3장을 번갈아 보여 주는 스톱모션 (V1 game.js 의 프레임 전환 방식 그대로)
//  2) HorseMotion: 트랙 연결선을 따라 위치·방향을 정하는 이동
// 둘은 "빠르기(power)" 하나로만 이어짐: 빨리 달릴수록 다리도 제 속도로, 멈추면 다리도 멈춤.

// ---------- 1) 스톱모션 ----------
// V1 과 같은 그림, 같은 FRAME_MS, 같은 계산(frameTimer += dt × 1000 × power).
class HorseSprite {
  constructor(imageEl, frames, frameMs) {
    this.el = imageEl;
    this.frames = frames;
    this.frameMs = frameMs;
    this.frame = 0;
    this.timer = 0;
    frames.forEach((src) => { new Image().src = src; }); // 미리 불러와 깜빡임 방지
    this.el.setAttribute('href', frames[0]);
  }
  // power: 다리 움직임 빠르기 (1 = 제 속도, 0 = 멈춤)
  update(dt, power) {
    this.timer += dt * 1000 * power;
    if (this.timer >= this.frameMs) {
      this.timer = 0;
      this.frame = (this.frame + 1) % this.frames.length;
      this.el.setAttribute('href', this.frames[this.frame]);
    }
  }
  // 처음 그림(말1)으로 되돌림 — V1 처럼 출발 전에는 말1 로 멈춰 있음
  reset() {
    this.frame = 0;
    this.timer = 0;
    this.el.setAttribute('href', this.frames[0]);
  }
}

// ---------- 2) 연결선 따라 이동 ----------
// 경로는 꺾은선(점 목록). 말 몸통 가운데가 선 위를 지나가고,
// 방향은 코끝 앞쪽 점과 꼬리 뒤쪽 점을 이은 방향(V1 과 같은 방식)이라 꺾이는 곳에서 자연스럽게 돎.
// 빠르기는 V1 과 같은 방식: 단어를 이을 때마다 "지금 위치 → 새 목표" 구간을 HORSE_RUN_TIME 초 동안 달림.
//  - 처음 HORSE_SLOW_START 초는 일정한 제 속도로 달리고
//  - 그 뒤로 점점 느려져 HORSE_RUN_TIME 초에 딱 목표에서 멈춤
// 그래서 다음 단어를 치는 동안에도 말이 계속 달리고, 빨리 이을수록 말도 더 빨리 달림.
const HORSE_RUN_TIME = 4;      // V1 IDLE_LIMIT(4초)와 같음
const HORSE_SLOW_START = 1.2;  // V1 SLOW_START 와 같음
const HORSE_TURN_RATE = 10;  // 클수록 빨리 돎 (V1 TURN_RATE 와 같음)
const HORSE_FLIP_TIME = 0.18;                            // 뒤집히는 데 걸리는 시간(초) (V1 과 같음)
const HORSE_FLIP_ON = Math.cos(110 * Math.PI / 180);     // 이보다 왼쪽을 향하면 좌우 뒤집음 (V1 과 같음)
const HORSE_FLIP_OFF = Math.cos(70 * Math.PI / 180);     // 이보다 오른쪽을 향하면 되돌림

class HorseMotion {
  // points: [[x,y], ...] 경로, bodyLen: 코끝~꼬리 길이
  // startAngle(선택): 출발 전 서 있는 방향(라디안). 없으면 첫 연결선 방향.
  constructor(points, bodyLen, startAngle = null) {
    this.P = points;
    this.body = bodyLen;
    this.startAngle = startAngle;
    this.cum = [0];
    for (let i = 1; i < points.length; i++) {
      this.cum.push(this.cum[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    }
    this.total = this.cum[this.cum.length - 1];
    this.d = 0;        // 지금 위치(경로 처음부터 거리)
    this.target = 0;   // 가야 할 위치
    this.segFrom = 0;  // 이번 구간 시작 위치
    this.cruise = 0;   // 이번 구간의 제 속도
    this.elapsed = 0;  // 이번 구간을 달린 시간(초)
    this.speed = 0;
    this.ang = 0;
    this.flip = 1;     // 1 = 그대로, -1 = 위아래 뒤집음(왼쪽을 향할 때)
    this.flipTarget = 1;
    this.snapAngle();
  }

  // 경로 위 거리 d 의 점. 처음·끝 바깥은 첫·끝 구간을 그대로 늘려서 계산
  pointAt(d) {
    const P = this.P, cum = this.cum;
    let i = 1;
    if (d >= this.total) i = P.length - 1;
    else while (i < P.length - 1 && cum[i] < d) i++;
    const [ax, ay] = P[i - 1], [bx, by] = P[i];
    const len = cum[i] - cum[i - 1] || 1;
    const t = (d - cum[i - 1]) / len;
    return [ax + (bx - ax) * t, ay + (by - ay) * t];
  }

  // 경로 위에서 점 index 번째 점까지의 거리
  distanceTo(index) { return this.cum[index]; }

  // 새 목표: 지금 자리에서 다시 제 속도로 출발 (V1 startSegment 와 같은 계산)
  setTarget(d) {
    const to = Math.max(0, Math.min(this.total, d));
    if (to === this.target) return;
    this.target = to;
    this.segFrom = this.d;
    this.elapsed = 0;
    this.cruise = (to - this.d) / (HORSE_SLOW_START + (HORSE_RUN_TIME - HORSE_SLOW_START) / 2);
  }

  // 바로 그 자리로 (다시하기, 테스트 버튼)
  snap(d) {
    this.d = this.target = this.segFrom = Math.max(0, Math.min(this.total, d));
    this.speed = this.cruise = 0;
    this.snapAngle();
  }

  chordAngle() {
    const [nx, ny] = this.pointAt(this.d + this.body / 2);
    const [tx, ty] = this.pointAt(this.d - this.body / 2);
    return Math.atan2(ny - ty, nx - tx);
  }
  // 지금 향해야 할 방향: 출발점에 서 있을 때는 startAngle, 달리기 시작하면 연결선 방향
  wantAngle() {
    if (this.startAngle != null && this.d <= 0 && this.target <= 0) return this.startAngle;
    return this.chordAngle();
  }
  snapAngle() {
    this.ang = this.wantAngle();
    this.flipTarget = this.flip = Math.cos(this.ang) < 0 ? -1 : 1;
  }

  // dt 초 진행. 돌려주는 값: 다리 움직임 빠르기(0~1)
  update(dt) {
    // 이번 구간에서 지난 시간만큼 나아감 (V1 segmentAt 과 같은 계산)
    if (this.cruise > 0 && this.d < this.target) {
      this.elapsed += dt;
      const T = HORSE_RUN_TIME, t1 = HORSE_SLOW_START, v = this.cruise;
      let dist;
      if (this.elapsed <= t1) {
        dist = v * this.elapsed;
        this.speed = v;
      } else {
        const u = Math.min(this.elapsed, T) - t1, slow = T - t1;
        dist = v * t1 + v * (u - (u * u) / (2 * slow));
        this.speed = v * (1 - u / slow);
      }
      this.d = Math.min(this.target, this.segFrom + dist);
      if (this.d >= this.target) this.speed = 0;
    } else {
      this.speed = 0;
    }

    // 방향: 목표 각도 쪽으로 부드럽게 돎
    const want = this.wantAngle();
    const diff = Math.atan2(Math.sin(want - this.ang), Math.cos(want - this.ang));
    this.ang += diff * (1 - Math.exp(-HORSE_TURN_RATE * dt));

    // 왼쪽을 향하면 말이 거꾸로 서지 않게 위아래 뒤집음 (경계에서 왔다 갔다 하지 않게 여유를 둠)
    const c = Math.cos(this.ang);
    if (this.flipTarget === 1 && c < HORSE_FLIP_ON) this.flipTarget = -1;
    else if (this.flipTarget === -1 && c > HORSE_FLIP_OFF) this.flipTarget = 1;
    const step = (2 / HORSE_FLIP_TIME) * dt;
    this.flip += Math.max(-step, Math.min(step, this.flipTarget - this.flip));

    return this.cruise > 0 ? this.speed / this.cruise : 0; // V1 처럼: 제 속도면 1, 멈추면 0
  }

  // SVG transform: 몸통 가운데를 경로 위에, 진행 방향으로 돌림
  transform() {
    const [x, y] = this.pointAt(this.d);
    const deg = (this.ang * 180) / Math.PI;
    return `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${deg.toFixed(2)}) scale(1 ${this.flip.toFixed(3)})`;
  }
}
