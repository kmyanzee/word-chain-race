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
  for (const [a, b] of track.links) {
    if (!ids.has(a) || !ids.has(b)) throw new Error(`트랙 "${track.name}": 연결 ${a}→${b} 에 없는 노드가 있음`);
  }
}

// svg 안의 linksEl, nodesEl 에 트랙을 그리고, 노드를 켜고 끄는 도구를 돌려줌.
function renderTrack(svg, linksEl, nodesEl, track) {
  checkTrack(track);
  const { width, height } = track.viewBox;
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`); // 트랙 전체가 이 비율 그대로 확대·축소됨
  linksEl.replaceChildren();
  nodesEl.replaceChildren();

  const byId = new Map(track.nodes.map((n) => [n.id, n]));
  const nodeEls = new Map();
  const linkEls = []; // { el, from, to }

  for (const [from, to] of track.links) {
    const a = byId.get(from), b = byId.get(to);
    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('class', 'link');
    line.dataset.from = from;
    line.dataset.to = to;
    line.setAttribute('x1', a.x); line.setAttribute('y1', a.y);
    line.setAttribute('x2', b.x); line.setAttribute('y2', b.y);
    linksEl.appendChild(line);
    linkEls.push({ el: line, from, to });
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
    for (const { el, from, to } of linkEls) {
      el.classList.toggle('on', nodeEls.get(from).classList.contains('on') && nodeEls.get(to).classList.contains('on'));
    }
  };

  return {
    track,
    count: track.nodes.length,
    node: (i) => track.nodes[i],                 // 순서 i 번째 노드 데이터
    // 순서 i 번째 노드를 단어와 함께 켬. word 가 null 이면 끔.
    setNode(i, word) {
      const g = nodeEls.get(track.nodes[i].id);
      const on = word != null;
      g.classList.toggle('on', on);
      g.querySelector('text').textContent = on ? word : '';
      refreshLinks();
    },
  };
}
