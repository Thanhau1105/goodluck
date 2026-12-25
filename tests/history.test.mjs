import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDataset, preferHistory } from '../history.mjs';

const now = Date.parse('2026-12-26T00:34:00+07:00');
const records = [
  { id:'01088', date:'2026-12-24', result:[1,4,5,9,20,9] },
  { id:'01089', date:'2026-12-25', result:[1,20,26,29,30,4] },
  { id:'01090', date:'2026-12-25', result:[5,7,12,28,34,12] },
];
const jsonl = rows => rows.map(row => JSON.stringify(row)).join('\n');

test('full history recovers three verified latest draws across a missed whole day', () => {
  const result = parseDataset(jsonl(records), 'lotto', now);
  assert.deepEqual(result.map(draw => draw.id), ['01090','01089','01088']);
  assert.deepEqual(result.map(draw => draw.drawTime), ['21:00','13:00','21:00']);
  assert.deepEqual(result[0].main, [5,7,12,28,34]);
  assert.equal(result[0].special, 12);
});

test('latest three are selected regardless of archive order or incomplete old Power records', () => {
  const rows = [
    {id:'00001',date:'2017-08-01',result:[]},
    {id:'01440',date:'2026-12-22',result:[5,18,19,21,44,45,34]},
    {id:'01441',date:'2026-12-24',result:[4,7,14,19,21,45,18]},
    {id:'01439',date:'2026-12-19',result:[2,6,9,10,27,51,14]},
  ];
  const result = parseDataset(jsonl(rows), 'power', now);
  assert.deepEqual(result.map(draw => draw.id), ['01441','01440','01439']);
  assert.equal(result[0].special,18);
});

test('incomplete, future, duplicate-conflicting or gapped newest records are not accepted', () => {
  for (const rows of [records.slice(0,2), [records[0],records[2]],
    [...records.slice(0,2), {...records[2],result:[5,7,12,28,34]}],
    [...records, {...records[2],result:[5,7,12,28,34,11]}],
    [...records.slice(0,2), {...records[2],date:'2026-12-27'}],
  ]) assert.throws(() => parseDataset(jsonl(rows),'lotto',now));
  assert.throws(() => parseDataset('<html>blocked</html>','lotto',now));
});

test('an older response cannot overwrite a recovered history, nor can conflicting overlaps', () => {
  const fresh = {draws:parseDataset(jsonl(records),'lotto',now)};
  const old = {draws:parseDataset(jsonl([
    {id:'01086',date:'2026-12-23',result:[1,13,14,26,31,5]},
    {id:'01087',date:'2026-12-24',result:[4,6,16,22,33,8]}, records[0],
  ]),'lotto',now)};
  assert.equal(preferHistory('lotto',fresh,old,now),fresh);
  assert.equal(preferHistory('lotto',old,fresh,now),fresh);
  const conflict = structuredClone(fresh);
  conflict.draws[2].special=10;
  assert.equal(preferHistory('lotto',old,conflict,now),old);
});
