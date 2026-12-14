const categories = {
  study: '教学与公共服务',
  life: '学生生活',
  sport: '运动场地',
  gate: '出入口',
  land: '校园景观',
};

// Search hints only. Results always use the original place and its name on the map.
const aliases = {
  校大门: ['南大门', '南门', '校门'],
  礼堂: ['大礼堂'],
  图文中心: ['图书馆'],
  '8号教职工公寓': ['8号教师公寓'],
  '一食堂 / 学生活动中心': ['1食堂', '1饭', '1饭堂'],
  二食堂: ['2饭', '2饭堂'],
  田径场: ['操场', '跑道'],
  校前广场: ['中轴广场'],
};

function normalize(value) {
  const digits = '〇一二三四五六七八九';
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s·/]/g, '')
    .replace(/^(?:学生)?(?:宿舍|宿|寝室)([\d一二三四五六七八九十]+)(?:号楼?|栋)?$/, '$1宿舍')
    .replace(/^第?([一二三四五六七八九十]+)/, (_, number) => {
      if (number.length === 1 && number !== '十') return digits.indexOf(number);
      if (!/^[一二三四五六七八九]?十[一二三四五六七八九]?$/.test(number)) return number;
      const [tens, units] = number.split('十');
      return 10 * (tens ? digits.indexOf(tens) : 1) + digits.indexOf(units);
    });
}

function queryKey(query) {
  return normalize(query)
    .replace(/^第?(\d+)(?:号楼?|栋|幢|#)?(.*)$/, (_, n, suffix) => {
      if (/^[饭食]/.test(suffix)) return n + suffix;
      return n + '号' + suffix.replace(/^(?:学生)?(?:宿舍楼?|宿|寝室)$/, '学生宿舍');
    })
    .replace(/公共?(?=教|实)/, '')
    .replace(/教(?:学楼?)?([ab])(?:区|座)?$/, '教学楼$1')
    .replace(/实(?:验楼?)?([ab])(?:区|座)?$/, '实验楼$1');
}

function rank(place, key) {
  const name = normalize(place.name);
  const keys = [...(aliases[place.name] || [])];
  if (place.short) keys.push(place.short);
  if (name.includes('公共')) keys.push(name.replace('公共', ''));
  const variants = keys.map(normalize);
  if (name === key) return 0;
  if (variants.includes(key)) return 1;
  if (name.startsWith(key) || variants.some((s) => s.startsWith(key))) return 2;
  // Only a complete leading building number counts. 9号 must never match 19号.
  if (/^\d/.test(key)) return Infinity;
  if (name.includes(key) || variants.some((s) => s.includes(key))) return 3;
  if (key.length < 2) return Infinity;

  // Only index named departments and services, not neighbouring landmarks in the prose.
  const description = place.description || '';
  const colleges = description.match(/（([^（）]*学院)）/)?.[1].split('、') || [];
  const services = ['校友服务中心', '大学生素质拓展中心'].filter((s) => description.includes(s));
  if ([...colleges, ...services].some((s) => s.includes(key))) return 4;
  const category = place.typeName || categories[place.type];
  return category?.includes(key) ? 5 : Infinity;
}

export function searchPlaces(places, query) {
  const key = queryKey(query);
  if (!key) return [];
  return places
    .map((place) => ({ place, rank: rank(place, key) }))
    .filter((result) => Number.isFinite(result.rank))
    .sort((a, b) => a.rank - b.rank)
    .map(({ place }) => place);
}
