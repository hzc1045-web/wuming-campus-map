import { test } from 'node:test';
import assert from 'node:assert/strict';
import { places } from '../public/campus-layout.js';
import { searchPlaces } from '../public/place-search.js';

const names = (query) => searchPlaces(places, query).map((p) => p.name);

test('every full name and map label ranks its original place first', () => {
  const original = [...places];
  for (const place of places) {
    for (const label of [place.name, place.short].filter(Boolean)) {
      assert.equal(searchPlaces(places, label)[0], place, label);
    }
  }
  assert.deepEqual(places, original);
});

test('building numbers match as a whole and respect gaps in the map', () => {
  for (let i = 1; i <= 20; i++) {
    const expected = places.filter((p) => p.name.startsWith(i + '号')).map((p) => p.name);
    assert.deepEqual(names(String(i)), expected);
    assert.deepEqual(names(i + '号楼'), expected);
  }
  for (const query of ['8宿', '十一宿舍', '14栋', '18号', '0', '  ', '未知地点']) {
    assert.deepEqual(names(query), [], query);
  }
});

test('Chinese numerals, reversed dorm numbers, letter suffixes and legacy names', () => {
  for (const [query, name] of [
    ['１９ 宿', '19号学生宿舍'],
    ['十九号宿舍', '19号学生宿舍'],
    ['宿舍19栋', '19号学生宿舍'],
    ['宿舍十九', '19号学生宿舍'],
    ['十号', '10号学生宿舍'],
    ['一教Ａ', '1号公共教学楼A'],
    ['1 号教学楼 b', '1号公共教学楼B'],
    ['一实验B', '1号公共实验楼B'],
    ['1公教A', '1号公共教学楼A'],
    ['公教A座', '1号公共教学楼A'],
    ['8号教', '8号教职工公寓'],
    ['一实B', '1号公共实验楼B'],
    ['二饭', '二食堂'],
    ['1食堂', '一食堂 / 学生活动中心'],
    ['南大门', '校大门'],
    ['大礼堂', '礼堂'],
    ['8号教师公寓', '8号教职工公寓'],
    ['2号公共教学楼', '2号教学楼'],
    ['图书馆', '图文中心'],
  ]) assert.deepEqual(names(query), [name], query);
  assert.deepEqual(names('一教').sort(), ['1号公共教学楼A', '1号公共教学楼B']);
});

test('finds departments and services without matching incidental descriptions', () => {
  assert.deepEqual(names('商学院'), ['信息综合楼']);
  assert.deepEqual(names('校友服务'), ['信息综合楼']);
  assert.deepEqual(names('建筑工程学院'), ['1号公共实验楼A']);
  assert.deepEqual(names('材料与环境'), ['2号学院楼']);
  assert.deepEqual(names('图文中心'), ['图文中心']);
  assert.deepEqual(names('7号学生宿舍'), ['7号学生宿舍']);
  assert.deepEqual(names('参考图'), []);
});

test('category matching works before the scene loads and ranks building names first', () => {
  const types = { 教学: 'study', 生活: 'life', 运动: 'sport', 出入口: 'gate', 景观: 'land' };
  for (const [key, type] of Object.entries(types)) {
    const expected = places.filter((p) => p.type === type);
    assert.deepEqual(new Set(searchPlaces(places, key)), new Set(expected));
  }
  assert.ok(names('教学')[0].includes('教学楼'));
});
