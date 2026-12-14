import { places } from './campus-layout.js';

const landmarks = [
  '校大门', '图文中心', '田径场', '二食堂', '一食堂 / 学生活动中心', '校园湖', '体育馆',
  '信息综合楼', '校医院', '1号公共教学楼A', '19号学生宿舍', '7号学生宿舍',
  '1号公共实验楼A', '2号学院楼', '北侧球场', '中央林地', '13号学生宿舍',
];

export function shortName(place) {
  return (place.short || place.name).replace('号学生宿舍', '号宿舍').replace('公共', '');
}

// Both maps project the same buttons. Measure only when the viewport changes.
export function createMapLabels(host, onSelect) {
  const layer = document.createElement('div');
  layer.className = 'map-labels';
  host.append(layer);
  const entries = places.map((place) => {
    const button = document.createElement('button');
    button.className = 'map-label';
    button.dataset.type = place.type;
    button.setAttribute('aria-label', place.name);
    const dot = document.createElement('span');
    dot.className = 'dot';
    button.append(dot, shortName(place));
    button.addEventListener('click', () => onSelect(place));
    layer.append(button);
    const index = landmarks.indexOf(place.name);
    return { place, button, rank: index < 0 ? Infinity : index };
  }).sort((a, b) => a.rank - b.rank);
  let lastWidth;
  function layout({ selected, filter, labelsVisible, zoomed, project }) {
    layer.hidden = !labelsVisible;
    if (!labelsVisible) return 0;
    const width = host.clientWidth, height = host.clientHeight;
    if (!width || !height) return 0;
    if (lastWidth !== width) {
      for (const entry of entries) entry.width = entry.button.offsetWidth;
      lastWidth = width;
    }
    const boxes = [];
    const limit = zoomed ? 24 : width < 520 ? 6 : width < 830 ? 10 : 16;
    const priority = entries.find((entry) => entry.place === selected);
    function placeLabel({ place, button, rank, width: w }) {
      const active = selected === place;
      button.classList.toggle('selected', active);
      let point = null;
      if (active || (boxes.length < limit && (filter === 'all' ? zoomed || Number.isFinite(rank) : place.type === filter))) {
        point = project(place);
      }
      if (point) {
        const x = Math.round(point.x - w / 2), y = Math.round(point.y - (active ? 53 : 33));
        const r = x + w, b = y + 32;
        if (x < 3 || r > width - 3 || y < 3 || b > height - 3 ||
          boxes.some(box => x < box.r + 5 && r > box.x - 5 && y < box.b + 3 && b > box.y - 3)) {
          point = null;
        } else {
          boxes.push({ x, y, r, b });
          button.style.transform = 'translate(' + x + 'px,' + y + 'px)';
        }
      }
      button.style.visibility = point ? 'visible' : 'hidden';
      button.tabIndex = point ? 0 : -1;
    }
    if (priority) placeLabel(priority);
    for (const entry of entries) if (entry !== priority) placeLabel(entry);
    return boxes.length;
  }
  return { layout };
}
