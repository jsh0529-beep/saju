'use strict';
// Run with node --test tests/challenge.test.cjs from hanjuno-play/. No npm dependencies.
const test = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');

function loadGame(random) {
  const read = name => readFileSync(join(__dirname, '..', name), 'utf8');
  const noop = () => {};
  const element = {setAttribute:noop, addEventListener:noop};
  const context = vm.createContext({
    window:{sound:{enable:noop}, addEventListener:noop},
    document:{getElementById:() => element, addEventListener:noop},
    location:{hash:''}, localStorage:{getItem:() => null},
    Math:Object.assign(Object.create(Math), {random})
  });
  vm.runInContext(read('questions.js'), context);
  // Return private functions only from the in-memory test copy of the IIFE.
  const code = read('game.js').replace(/\}\)\(\);\s*$/,
    'return {bank, readChallenge, reverse:typeof reverseDistractors === "function" && reverseDistractors}; })();');
  return vm.runInContext(code, context);
}

const {readChallenge, bank, reverse} = loadGame(() => 0);
const encode = ids => ids.map(id => id.toString(36).padStart(2, '0')).join('');
const old = '0001020304050607082r';
const link = (stats, ids = old) => '#play=1' + stats + '-' + ids;

test('무제한 415점과 연속 보너스 사이의 빈 점수 거부', () => {
  for (const score of [410,420]) assert.ok(readChallenge(link('u-' + score + '-4-2')));
  for (const score of [400,405,415,425,430,460]) assert.equal(readChallenge(link('u-' + score + '-4-2')), null);
  for (const score of [630,640,660]) assert.ok(readChallenge(link('u-' + score + '-6-3')));
  assert.equal(readChallenge(link('u-650-6-3')), null);
});

test('제한 시간에서 정답당 최소 1초, 최대 15초 반영', () => {
  for (const stats of ['t-0-0-0','t-105-1-1','t-175-1-1','t-430-4-2','t-720-4-2','t-1500-10-10','t-2200-10-10'])
    assert.ok(readChallenge(link(stats)), stats);
  for (const stats of ['t-5-0-0','t-100-1-1','t-425-4-2','t-431-4-2','t-725-4-2','t-1495-10-10','t-2205-10-10'])
    assert.equal(readChallenge(link(stats)), null, stats);
});

// Independent oracle: split binary answer strings into streaks, use triangular numbers,
// and add the possible clock bonuses one win at a time.
function oracle() {
  const bonuses = [new Set([0])];
  for (let n=1; n<=10; n++) {
    const values = new Set();
    for (const sum of bonuses[n-1]) for (let s=1; s<=15; s++) values.add(sum + 5*s);
    bonuses.push(values);
  }
  const expected = {u:new Map(), t:new Map()};
  for (let bits=0; bits<1024; bits++) {
    const streaks = (bits.toString(2).match(/1+/g) || []).map(s => s.length);
    const count = streaks.reduce((n,k) => n+k, 0);
    const key = count + '-' + Math.max(0, ...streaks);
    const base = streaks.reduce((n,k) => n + 100*k + 5*k*(k-1), 0);
    for (const mode of ['u','t']) {
      if (!expected[mode].has(key)) expected[mode].set(key, new Set());
      for (const bonus of bonuses[mode === 't' ? count : 0]) expected[mode].get(key).add(base+bonus);
    }
  }
  return expected;
}

test('정오답 배열 1,024가지로 도출한 결과와 도전 링크 2,420,000건 대조', t => {
  const expected = oracle();
  let errors = 0;
  for (const mode of ['u','t']) {
    assert.equal(expected[mode].size, 39);
    let good = 0, extra = 0, missing = 0, first;
    for (let count=0; count<=10; count++) for (let peak=0; peak<=10; peak++) {
      const key = count + '-' + peak;
      const allowed = expected[mode].get(key) || new Set();
      for (let score=0; score<=9999; score++) {
        const hash = link(mode + '-' + score + '-' + key);
        const accepted = Boolean(readChallenge(hash));
        if (accepted === allowed.has(score)) {
          if (accepted) good++;
        } else {
          first ||= hash;
          if (accepted) extra++;
          else missing++;
        }
      }
    }
    t.diagnostic(mode + ' valid=' + good + ' false_accept=' + extra + ' false_reject=' + missing);
    if (first) t.diagnostic('first mismatch ' + first);
    errors += extra+missing;
    assert.equal(good+missing, mode === 't' ? 3303 : 56);
  }
  assert.equal(errors, 0);
});

test('기존 100문항의 내용과 순서, 확장 150문항, 알바 50문항과 v1 ID', () => {
  // Original 100-question bank at 083c3f0c. Hash the array, independent of JS formatting.
  const digest = createHash('sha256').update(JSON.stringify(bank.slice(0,100))).digest('hex');
  assert.equal(digest, '4386338b893186b10746bd30e069af7afadfcea9757c2e0e7c63927a510be2dd');
  assert.equal(bank.length, 150);
  assert.equal(new Set(bank.map(q => q.job)).size, 150);
  bank.forEach((q,i) => assert.equal(!!q.alba, i>=100));
  assert.equal(readChallenge(link('u-0-0-0')).cards[9], bank[99]);
  for (let start=0; start<150; start+=10) {
    const ids = Array.from({length:10}, (_,i) => start+i);
    const game = readChallenge(link('t-105-1-1', encode(ids)));
    assert.equal(game.timed, true);
    assert.deepEqual(Array.from(game.cards, q => bank.indexOf(q)), ids);
  }
});

test('형식 오류, 중복·범위 밖 ID, 성립하지 않는 정답 수와 연속 기록 거부', () => {
  const valid = link('u-410-4-2');
  for (const hash of ['',valid+'0',valid.slice(0,-1),valid+'#',valid.replace('1u','2u'),
    valid.replace('1u','1x'),valid.replace('410','-10'),valid.replace('410','4.1'),
    valid.replace('2r','00'),valid.replace('2r','46'),valid.replace('2r','zz'),
    valid.replace('2r','2R'),link('u-0-0-1'),link('u-100-1-0'),link('t-1100-9-4'),
    link('t-2000-11-11'),link('u-9999-99-99'),link('u-10000-10-10')])
    assert.equal(readChallenge(hash), null, hash);
});

test('전체 150문항을 4·7·10번에 배치해 두 환경의 역방향 오답과 출제 범위 대조', () => {
  const other = loadGame(() => 0.99);
  const custom = {
    '아침밥 준비':['양말 짝 맞추기','단톡방 읽씹','엘리베이터 문 잡기','공유기 껐다 켜기'],
    '패스트푸드점 근무':['알람 5분 미루기','리모컨 찾기','이불 밖으로 발 빼기','새벽에 모기 잡기'],
    '물류센터 상하차':['노래방 간주 점프','양말 짝 맞추기','휴대폰 사진첩 정리','단톡방 읽씹']
  };
  for (let id=0; id<150; id++) for (const index of [3,6,9]) {
    const ids = Array.from({length:10}, (_,i) => (id+i-index+150)%150);
    const cards = ids.map(i => bank[i]);
    const replay = other.readChallenge(link('t-2200-10-10', encode(ids)));
    const wrong = Array.from(reverse(cards, index));
    assert.deepEqual(wrong, Array.from(other.reverse(replay.cards, index)));
    const card = bank[id];
    assert.equal(wrong.length, 2);
    assert.equal(new Set([card.job, ...wrong]).size, 3);
    const pool = custom[card.job] || bank.filter(q => q.alba === card.alba && q.icon !== card.icon).map(q => q.job);
    for (const choice of wrong) assert.ok(pool.includes(choice), card.job + ' / ' + choice);
  }
});
