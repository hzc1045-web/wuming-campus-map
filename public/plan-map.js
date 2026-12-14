import { layout, places } from './campus-layout.js';
import { createMapLabels } from './map-labels.js';

// Geometry stays in the sign's original coordinate system at every zoom level.
function rect(w, h, fill, radius = 2) {
  return `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${radius}" fill="${fill}"/>`;
}

function building([x, y, w, h, angle = 0], courtyard = false) {
  const roof = courtyard ? '#559fbf' : '#61aecb';
  return `<g transform="translate(${x} ${y}) rotate(${angle})">
    <g transform="translate(0 4)" stroke="none">${rect(w, h, '#38839f')}</g>
    ${rect(w, h, roof)}
    <g stroke="#b2dfe9" stroke-width="1.5">
      ${courtyard ? rect(w - 28, h - 28, '#c7e1bf') : rect(w - 8, h - 8, 'none')}
    </g>
  </g>`;
}

function footprint(p) {
  if (p.blocks) return p.blocks.map((block) => building(block)).join('');
  if (p.kind === 'lake' || p.kind === 'woods') {
    const points = layout[p.kind].map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    return `<polygon points="${points}" fill="url(#plan-${p.kind})"/>`;
  }
  const { x, y, w, d, angle = 0 } = p;
  let shape;
  if (p.kind === 'track') {
    shape =
      rect(w, d, '#e18266', w / 2) +
      `<g stroke="#ffdbb9" stroke-width="1">
      ${[8, 16, 24, 32].map((n) => rect(w - n, d - n, 'none', w / 2)).join('')}
      ${rect(96, 149, '#88be85')}<circle r="15" fill="none"/>
      <path d="M-48 0h96M-27 -74v22h54v-22M-27 74v-22h54v22" fill="none"/></g>`;
  } else if (p.kind === 'courts') {
    shape =
      rect(w, d, '#e7a680') +
      `<g stroke-width="1.5">
      ${[-29, 29]
        .map(
          (dy) => `<g transform="translate(0 ${dy})">
        ${rect(47, 52, 'none')}<path d="M-24 0h48"/><circle r="7" fill="none"/></g>`,
        )
        .join('')}
    </g>`;
  } else if (p.kind === 'plaza') {
    shape = rect(w, d, 'url(#plan-paving)');
  } else return building([x, y, w, d, angle], p.kind === 'courtyard');
  return `<g transform="translate(${x} ${y}) rotate(${angle})">${shape}</g>`;
}

function drawPlan(svg) {
  const roads = (edge) =>
    layout.roads
      .map(
        ({ points, width }) =>
          `<polyline points="${points.join(' ')}" stroke-width="${width + edge}"/>`,
      )
      .join('');
  svg.innerHTML = `<defs>
    <pattern id="plan-woods" width="36" height="34" patternUnits="userSpaceOnUse">
      <rect width="36" height="34" fill="#b4d8ad"/>
      <circle cx="9" cy="8" r="7" fill="#91c597"/><circle cx="27" cy="24" r="8" fill="#a1ce99"/>
    </pattern>
    <pattern id="plan-paving" width="18" height="18" patternUnits="userSpaceOnUse">
      <rect width="18" height="18" fill="#ede6da" stroke="#d9d5ca"/>
    </pattern>
    <linearGradient id="plan-lake" x2="0" y2="1">
      <stop stop-color="#8fd6db"/><stop offset="1" stop-color="#57b6cc"/>
    </linearGradient>
  </defs>
  <polygon points="${layout.boundary.join(' ')}" fill="#d5e9ca" stroke="#b2cfb4" stroke-width="4"/>
  <g fill="none" stroke-linejoin="round" stroke-linecap="round">
    <g stroke="#bcd7bb">${roads(5)}</g><g stroke="#fffefa">${roads(0)}</g>
  </g>
  <g stroke="white" stroke-width="2.5" stroke-linejoin="round" cursor="pointer">
    ${places.map((p, i) => `<g data-index="${i}">${footprint(p)}</g>`).join('')}
  </g>`;
  return svg.querySelectorAll('[data-index]');
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const xs = layout.boundary.map(([x]) => x);
const ys = layout.boundary.map(([, y]) => y);
const left = Math.min(...xs),
  right = Math.max(...xs),
  top = Math.min(...ys),
  bottom = Math.max(...ys);

export function createPlanMap(host, { onSelect, onMove }) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.style.cssText = 'display:block;width:100%;height:100%;cursor:grab';
  svg.setAttribute('aria-hidden', 'true');
  const shapes = drawPlan(svg);
  host.style.touchAction = 'none';
  host.append(svg);
  const labels = createMapLabels(host, onSelect);
  let state = { selected: null, filter: 'all', labelsVisible: true };
  let cx,
    cy,
    width,
    height,
    fit,
    scale,
    visibleLabels = 0;
  let selectedExtent = 0;
  function project(place) {
    const x = width / 2 + (place.x - cx) * scale;
    let y = height / 2 + (place.y - cy) * scale;
    if (place === state.selected) {
      // The shared active label already clears 21px. Leave room at the top on short screens.
      const clearance = Math.min(128, y - 62, selectedExtent * scale - 16);
      y -= Math.max(0, clearance);
    }
    return { x, y };
  }
  function render() {
    if (!width || !height) return;
    cx = clamp(cx, left, right);
    cy = clamp(cy, top, bottom);
    const w = width / scale,
      h = height / scale;
    svg.setAttribute('viewBox', `${cx - w / 2} ${cy - h / 2} ${w} ${h}`);
    visibleLabels = labels.layout({ ...state, zoomed: scale > fit * 1.45, project });
  }
  function resize() {
    width = host.clientWidth;
    height = host.clientHeight;
    if (!width || !height) return;
    const ratio = fit ? scale / fit : 1;
    fit = Math.min(width / (right - left), height / (bottom - top)) * 0.93;
    scale = fit * ratio;
    render();
  }
  function overview() {
    cx = (left + right) / 2;
    cy = (top + bottom) / 2;
    scale = fit;
    resize();
  }
  function focus(place) {
    cx = place.x;
    cy = place.y;
    scale = fit * (width < 720 ? 3.6 : 2.35);
    render();
  }
  function update(next) {
    const selectedShape = shapes[places.indexOf(next.selected)];
    selectedExtent = selectedShape ? next.selected.y - selectedShape.getBBox().y : 0;
    state = next;
    shapes.forEach((shape, i) => {
      const selected = places[i] === state.selected;
      shape.setAttribute('stroke', selected ? '#064c61' : '#fff');
      shape.setAttribute('stroke-width', selected ? 5 : 2.5);
    });
    render();
  }

  // Keep the same map point under the mouse or the midpoint of the touching fingers.
  function zoom(factor, anchor = { x: 0, y: 0 }, target = anchor) {
    const next = clamp(scale / factor, fit * 0.8, fit * 10);
    cx += anchor.x / scale - target.x / next;
    cy += anchor.y / scale - target.y / next;
    scale = next;
    onMove();
    render();
  }
  function point(e) {
    const bounds = host.getBoundingClientRect();
    return { x: e.clientX - bounds.left - width / 2, y: e.clientY - bounds.top - height / 2 };
  }
  host.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoom(Math.exp(clamp(e.deltaY * 0.002, -0.4, 0.4)), point(e));
    },
    { passive: false },
  );
  const pointers = new Map();
  let tap;
  function gesture() {
    const [a, b] = pointers.values();
    if (!b) return { ...a, distance: 1 };
    const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance };
  }
  host.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const pos = point(e);
    pointers.set(e.pointerId, pos);
    const index = e.target.closest('[data-index]')?.dataset.index;
    tap = pointers.size === 1 ? { ...pos, place: places[index] } : null;
    // Keep native button clicks on taps, but allow dragging or pinching from a label.
    if (pointers.size > 1) {
      for (const id of pointers.keys()) svg.setPointerCapture(id);
    } else (e.target.closest('button') || svg).setPointerCapture(e.pointerId);
    svg.style.cursor = 'grabbing';
  });
  host.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const pos = point(e);
    if (tap && Math.hypot(pos.x - tap.x, pos.y - tap.y) < 6) return;
    if (tap) svg.setPointerCapture(e.pointerId);
    tap = null;
    const start = gesture();
    pointers.set(e.pointerId, pos);
    const end = gesture();
    zoom(start.distance / end.distance, start, end);
  });
  function release(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (!pointers.size) svg.style.cursor = 'grab';
    if (e.type === 'pointerup' && tap?.place) onSelect(tap.place);
    tap = null;
  }
  host.addEventListener('pointerup', release);
  host.addEventListener('pointercancel', release);
  svg.addEventListener('lostpointercapture', release);
  overview();
  return {
    update,
    overview,
    focus,
    zoom,
    resize,
    get visibleLabels() {
      return visibleLabels;
    },
  };
}
