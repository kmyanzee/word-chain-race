'use strict';
// 트랙 그리기: tracks/*.js 의 데이터(노드 좌표·연결)를 SVG 로 그림.
// 트랙 모양을 모르는 채로 데이터만 읽으므로, 어떤 트랙 파일이든 그대로 쓸 수 있음.

const SVG_NS = 'http://www.w3.org/2000/svg';

// 데이터가 잘못되면 바로 알 수 있게 검사
function checkTrack(track) {
  const ids = new Set();
  for (const n of track.nodes) {
    if (ids.has(n.id)) throw new Error(`트랙 "${track.name}": 노드 id "${n.id}" 가 겹침`);
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) throw new Error(`트랙 "${track.name}": 노드 "${n.id}" 좌표가 숫자가 아님`);
    ids.add(n.id);
  }
  for (const key of ['start', 'finish']) {
    const p = track[key];
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) throw new Error(`트랙 "${track.name}": ${key} 좌표가 없음`);
  }
  const f = track.flag;
  if (!f || !Number.isFinite(f.x) || !Number.isFinite(f.y) || Math.abs(f.dir) !== 1) throw new Error(`트랙 "${track.name}": 깃발(flag) 정보가 없음`);
  for (const [a, b] of track.links) {
    if (!ids.has(a) || !ids.has(b)) throw new Error(`트랙 "${track.name}": 연결 ${a}→${b} 에 없는 노드가 있음`);
  }
}

// 도착 깃발: (x, y) = 깃대 꼭대기 동그라미 중심. dir 1 이면 깃발이 오른쪽, -1 이면 왼쪽을 향함.
// 모양·크기는 말발굽 시안 깃발 그대로 (깃대 4×168, 동그라미 반지름 7.5, 깃발 75×43)
function drawFlag(g, { x, y, dir }) {
  const el = (tag, attrs) => {
    const e = document.createElementNS(SVG_NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    g.appendChild(e);
  };
  g.replaceChildren();
  el('rect', { x: x - 2, y, width: 4, height: 168 });
  el('circle', { cx: x, cy: y, r: 7.5 });
  el('polygon', { points: `${x + dir},${y + 11} ${x + 76 * dir},${y + 33} ${x + dir},${y + 54}` });
}

// 트랙 선택 화면의 미리보기: 노드·연결선·깃발을 모두 켠 완주 모습으로 작게 그림
function drawPreview(svg, track) {
  checkTrack(track);
  const { width, height } = track.viewBox;
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.replaceChildren();
  const byId = new Map(track.nodes.map((n) => [n.id, n]));
  for (const [from, to] of track.links) {
    const a = byId.get(from), b = byId.get(to);
    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('class', 'preview-link');
    line.setAttribute('x1', a.x); line.setAttribute('y1', a.y);
    line.setAttribute('x2', b.x); line.setAttribute('y2', b.y);
    svg.appendChild(line);
  }
  for (const n of track.nodes) {
    const c = document.createElementNS(SVG_NS, 'circle');
    c.setAttribute('class', 'preview-node');
    c.setAttribute('cx', n.x); c.setAttribute('cy', n.y); c.setAttribute('r', track.nodeRadius);
    svg.appendChild(c);
  }
  const flag = document.createElementNS(SVG_NS, 'g');
  flag.setAttribute('class', 'preview-flag');
  drawFlag(flag, track.flag);
  svg.appendChild(flag);
}

// 글꼴이 늦게 불러와지면 글자 모양이 바뀌므로, 지금 화면에 그려진 트랙의 단어를 다시 가운데 맞춤
let recenterCurrent = () => {};
if (document.fonts) {
  document.fonts.ready.then(() => recenterCurrent());
  document.fonts.addEventListener('loadingdone', () => recenterCurrent()); // Adobe 글꼴은 나중에 따로 불러와짐
}

// svg 안의 linksEl, nodesEl 에 트랙을 그리고, 노드를 켜고 끄는 도구를 돌려줌.
// 다른 트랙을 고르면 다시 불러서 통째로 새로 그림.
function renderTrack(svg, linksEl, nodesEl, flagEl, track) {
  checkTrack(track);
  const { width, height } = track.viewBox;
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`); // 트랙 전체가 이 비율 그대로 확대·축소됨
  linksEl.replaceChildren();
  nodesEl.replaceChildren();
  drawFlag(flagEl, track.flag);

  const byId = new Map(track.nodes.map((n) => [n.id, n]));
  const nodeEls = new Map();
  const linkEls = []; // { el, from, to }

  // 연결선마다 두 줄: 늘 보이는 회색 선(.link) 위에, 켜질 때 앞 노드 → 새 노드 쪽으로 채워지는 검은 선(.link-ink)
  for (const [from, to] of track.links) {
    const a = byId.get(from), b = byId.get(to);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const make = (cls) => {
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('class', cls);
      line.dataset.from = from;
      line.dataset.to = to;
      line.setAttribute('x1', a.x); line.setAttribute('y1', a.y);
      line.setAttribute('x2', b.x); line.setAttribute('y2', b.y);
      linksEl.appendChild(line);
      return line;
    };
    const base = make('link');
    const ink = make('link-ink');
    ink.style.strokeDasharray = `${len} ${len}`;
    ink.style.setProperty('--len', len);
    linkEls.push({ el: base, ink, from, to });
  }

  track.nodes.forEach((n, i) => {
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('class', 'node');
    g.dataset.id = n.id;
    g.dataset.i = i;
    const c = document.createElementNS(SVG_NS, 'circle');
    c.setAttribute('cx', n.x); c.setAttribute('cy', n.y); c.setAttribute('r', track.nodeRadius);
    const t = document.createElementNS(SVG_NS, 'text');
    t.setAttribute('x', n.x); t.setAttribute('y', n.y);
    g.append(c, t);
    nodesEl.appendChild(g);
    nodeEls.set(n.id, g);
  });

  // 선은 양 끝 노드가 둘 다 켜졌을 때만 켜짐
  const refreshLinks = () => {
    for (const { el, ink, from, to } of linkEls) {
      const on = nodeEls.get(from).classList.contains('on') && nodeEls.get(to).classList.contains('on');
      el.classList.toggle('on', on);
      ink.classList.toggle('on', on);
    }
  };

  // 단어를 원 한가운데에 맞춤: 글꼴 기준선이 아니라 실제 글자 모양(잉크)의 위·아래·좌·우 끝을 재서,
  // 그 가운데가 원 중심에 오도록 위치를 옮김 → 글자마다 높낮이가 달라 보이지 않음
  const measureCtx = document.createElement('canvas').getContext('2d');
  const centerText = (t, n) => {
    const word = t.textContent;
    if (!word) return;
    const cs = getComputedStyle(t);
    measureCtx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    measureCtx.textAlign = 'center';
    measureCtx.textBaseline = 'alphabetic';
    const m = measureCtx.measureText(word);
    const dx = (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2;
    const dy = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    t.setAttribute('x', (n.x + dx).toFixed(2));
    t.setAttribute('y', (n.y + dy).toFixed(2));
  };
  const recenterAll = () => {
    track.nodes.forEach((n) => centerText(nodeEls.get(n.id).querySelector('text'), n));
  };
  recenterCurrent = recenterAll;

  return {
    track,
    count: track.nodes.length,
    node: (i) => track.nodes[i],                 // 순서 i 번째 노드 데이터
    // 순서 i 번째 노드를 단어와 함께 켬. word 가 null 이면 끔.
    setNode(i, word) {
      const g = nodeEls.get(track.nodes[i].id);
      const on = word != null;
      g.classList.toggle('on', on);
      const t = g.querySelector('text');
      if (t.textContent !== (on ? word : '')) {
        t.textContent = on ? word : '';
        centerText(t, track.nodes[i]);
      }
      refreshLinks();
    },
    // 선 채우기 애니메이션을 건너뛰고 바로 끝난 모습으로 (다시하기, 테스트 버튼)
    skipAnimation() {
      linksEl.classList.add('instant');
      void linksEl.getBoundingClientRect();
      requestAnimationFrame(() => linksEl.classList.remove('instant'));
    },
  };
}
