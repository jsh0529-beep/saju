// Run with node --test tests/hanjuno-play/records.test.cjs (no dependencies).
// Exercise the actual deferred scripts through their input handlers, with a
// deterministic clock and a minimal DOM. Browser layout is tested separately.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const dir = path.join(__dirname, '../../hanjuno-play');
const read = file => fs.readFileSync(path.join(dir, file), 'utf8');
const html = read('index.html');
const scripts = [...html.matchAll(/<script defer src="([^"?]+)(?:\?[^"]*)?"/g)]
  .map(([,file]) => new vm.Script(read(file), {filename:file}));
const base = html.match(/property="og:url" content="([^"]+)"/)[1];
const key = 'hanjuno.v1';
const noop = () => {};

function element() {
  return {
    children:[], dataset:{}, style:{}, classList:{toggle:noop, add:noop},
    firstElementChild:{}, content:{cloneNode:element}, value:'',
    focus:noop, remove:noop, querySelector:element, getBoundingClientRect:() => ({bottom:0}),
    append(child) { this.children.push(child); },
    add(child) { this.append(child); },
    replaceChildren() { this.children = []; },
    addEventListener(type, fn) { this['on' + type] = fn; },
    setAttribute(name, value) { this[name] = value; },
    showModal() { this.open = true; },
    close() { this.open = false; }
  };
}

function load(initial = {}, hash = '', store = new Map([[key, JSON.stringify(initial)]])) {
  const nodes = Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(([,id]) => [id,element()]));
  const doc = Object.assign(element(), {
    getElementById:id => nodes[id] ??= element(),
    createElement:element,
    querySelector:s => s.includes('og:url') ? {content:base} : element()
  });
  let now = 0, frame, text;
  const context = vm.createContext({
    URL, location:{hash}, document:doc, innerHeight:800, scrollTo:noop,
    setTimeout:noop, clearTimeout:noop, clearInterval:noop, addEventListener:noop, Option:class {},
    navigator:{clipboard:{writeText:async value => { text = value; }}},
    performance:{now:() => now}, requestAnimationFrame:cb => { frame = cb; return 1; },
    cancelAnimationFrame:() => { frame = null; },
    localStorage:{getItem:k => store.get(k), setItem:(k,v) => store.set(k,v)}
  });
  context.window = context;
  for (const script of scripts) script.runInContext(context);
  const click = action => doc.onclick({target:{closest:() => ({dataset:{action}})}});
  const bank = Array.from(context.QUESTIONS);
  function answer(win) {
    const prompt = nodes.task.innerHTML.split('>').at(-1);
    const card = bank.find(q => q.job === prompt || q.title === prompt);
    const correct = prompt === card.job ? card.title : card.job;
    const options = nodes.options.children;
    assert.equal(options.length, 3);
    const index = options.findIndex(o => o.innerHTML.endsWith('</span>' + correct));
    assert.notEqual(index, -1);
    options[win ? index : (index + 1) % 3].onclick();
    click('next');
    return card.job;
  }
  function play(action, wins) {
    click(action);
    assert.equal(nodes.game.dataset.view, 'quiz');
    assert.equal(nodes.records.disabled, true);
    const jobs = Array.from({length:10}, (_,i) => answer(i < wins));
    assert.equal(nodes.game.dataset.view, 'result');
    assert.equal(nodes.solved.textContent, wins + '/10');
    return jobs;
  }
  return {
    nodes, bank, store, click, answer, play,
    state:() => JSON.parse(store.get(key)),
    advance:ms => { now += ms; frame?.(); },
    share:() => { click('copyResult'); return new URL(text.split('\n').at(-1)).hash; },
    timer:enabled => {
      click('help');
      nodes.relaxed.onchange({target:{checked:!enabled}});
      click('close');
    }
  };
}

test('legacy best stays unassigned and all 150 titles and preferences survive', () => {
  const jobs = load().bank.map(c => c.job);
  assert.equal(new Set(jobs).size, 150);
  const g = load({best:1875, sound:false, timed:false, jobs});
  assert.equal(g.nodes.bookCount.textContent, '150/150');
  assert.equal(g.nodes.record.textContent, '1,875점');
  g.click('records');
  assert.equal(g.nodes.content.innerHTML.match(/미도전/g).length, 4);
  assert.match(g.nodes.content.innerHTML, /2,200점.*1,450점/);
  g.click('close');
  g.play('start',10);
  assert.equal(g.nodes.record.textContent, '1,450점');
  assert.match(g.nodes.prize.textContent, /모드 신기록/);
  assert.deepEqual(g.state(), {best:1875, legacyBest:1875, bestByMode:{normalUntimed:1450},
    sound:false, timed:false, jobs});
  g.click('home');
  g.timer(true);
  g.play('start',10);
  assert.equal(g.state().legacyBest, 1875);
  assert.equal(g.state().best, 2200);
  assert.match(g.nodes.prize.textContent, /통합 신기록/);
});

test('four independent boards survive reloads, including ties, lower scores and retries', () => {
  const scores = {};
  let g = load();
  for (const [action, timed, id, wins, score] of [
    ['start',true,'normalTimed',10,2200], ['alba',true,'albaTimed',4,760],
    ['start',false,'normalUntimed',5,600], ['alba',false,'albaUntimed',10,1450]
  ]) {
    g.timer(timed);
    g.play(action,wins);
    scores[id] = score;
    assert.match(g.nodes.prize.textContent,/신기록/);
    assert.equal(g.nodes.record.textContent, score.toLocaleString('ko-KR') + '점');
    g.click('records');
    assert.ok(g.nodes.content.innerHTML.includes('data-mode="' + id + '" aria-current="true"'));
    g.click('close');
    for (const attempt of [wins, wins-1]) {
      g.play('start',attempt);
      assert.doesNotMatch(g.nodes.prize.textContent,/신기록/);
      assert.deepEqual(g.state().bestByMode,scores);
    }
    g = load(g.state());
    assert.equal(g.nodes.record.textContent,'2,200점');
  }
  g.timer(true);
  g.play('alba',10);
  assert.deepEqual(g.state().bestByMode,{...scores,albaTimed:2200});
  assert.match(g.nodes.prize.textContent,/모드 신기록/);
});

test('abandoning a run keeps newly earned jobs without awarding a record', () => {
  const g = load({best:2000, timed:false});
  g.click('start');
  g.answer(true);
  assert.equal(g.nodes.record.textContent,'100점');
  g.click('pause');
  g.click('home');
  assert.equal(g.state().best,2000);
  assert.deepEqual(g.state().jobs,['설거지']);
  assert.deepEqual(g.state().bestByMode,{});
  g.play('alba',0);
  assert.deepEqual(g.state().bestByMode,{albaUntimed:0});
  assert.doesNotMatch(g.nodes.prize.textContent,/신기록/);
  g.click('records');
  assert.match(g.nodes.content.innerHTML,/aria-current="true">0점/);
});

test('countdown affects actual rewards and timeout awards no title', () => {
  const g = load();
  g.click('start');
  g.advance(15000);
  assert.match(g.nodes.response.innerHTML,/시간 초과/);
  g.click('next');
  g.advance(3000);
  g.answer(true);
  for (let i=2; i<10; i++) g.answer(false);
  assert.equal(g.state().jobs.length,1);
  assert.equal(g.state().bestByMode.normalTimed,160);
});

test('v1 timed challenge overrides a local untimed preference without importing a friend score', () => {
  const g = load({timed:false},'#play=1t-2200-10-10-00010203040506070809');
  assert.equal(g.nodes.modalTitle.textContent,'친구의 도전장');
  g.play('challenge',1);
  assert.match(g.nodes.comment.textContent,/2,025점/);
  assert.deepEqual(g.state().bestByMode,{normalTimed:175});
  assert.equal(g.state().best,175);
  assert.equal(g.state().timed,false);
  assert.deepEqual(g.state().jobs,['설거지']);
  g.play('start',2);
  assert.deepEqual(g.state().bestByMode,{normalTimed:360});
});

test('challenge round-trips all four modes and distinguishes an all-alba ordinary deck', () => {
  const collected = load().bank.filter(q => !q.alba).map(q => q.job);
  assert.equal(collected.length,100);
  for (const [action,timed,id,allAlba] of [
    ['start',true,'normalTimed',false], ['start',false,'normalUntimed',false],
    ['alba',true,'albaTimed',true], ['alba',false,'albaUntimed',true],
    ['start',true,'normalTimed',true], ['start',false,'normalUntimed',true]
  ]) {
    const host = load({timed,jobs:allAlba ? collected : []});
    const tasks = host.play(action,10);
    const hash = host.share();
    assert.equal(hash.endsWith('-n'), allAlba && action === 'start');
    const player = load({timed:!timed},hash);
    assert.deepEqual(player.play('challenge',2), tasks);
    assert.deepEqual(player.state().bestByMode,{[id]:timed ? 360 : 210});
    assert.equal(player.state().timed,!timed);
    assert.deepEqual(player.play('start',1), tasks);
    assert.equal(player.share().endsWith('-n'),hash.endsWith('-n'));
  }
});

test('invalid links cannot set scores or open a challenge', () => {
  for (const hash of ['#play=1u-1455-10-10-00010203040506070809',
    '#play=1t-2205-10-10-00010203040506070809', '#play=1t-0-0-0-00010203040506070809-n',
    '#play=1t-0-0-0-00010203040506070808', '#play=1t-0-0-0-000102030405060708zz']) {
    const g = load({},hash);
    assert.ok(!g.nodes.modal.open);
    assert.deepEqual(g.state(),{});
  }
});

test('stale tab does not overwrite another tab’s jobs or scores', () => {
  const a = load();
  const b = load({},'',a.store);
  a.play('start',10);
  b.play('alba',2);
  assert.deepEqual(b.state().bestByMode,{normalTimed:2200,albaTimed:360});
  assert.equal(b.state().best,2200);
  assert.ok(b.state().jobs.includes('설거지'));
  assert.ok(b.state().jobs.includes(b.bank[100].job));
});

test('invalid or blocked storage does not stop play', () => {
  const bad = load({best:-2,bestByMode:{normalTimed:-1,albaUntimed:1600,albaTimed:'4'},
    jobs:{includes:7}});
  bad.play('start',1);
  assert.deepEqual(bad.state().bestByMode,{normalTimed:175});
  const corrupt = load({},'',new Map([[key,'{broken']]));
  corrupt.play('alba',10);
  assert.equal(corrupt.state().best,2200);
  const deny = () => { throw Error('blocked'); };
  const blocked = load({},'',{get:deny,set:deny});
  blocked.play('start',2);
  blocked.click('home');
  assert.equal(blocked.nodes.record.textContent,'360점');
  blocked.click('records');
  assert.match(blocked.nodes.content.innerHTML,/data-mode="normalTimed">360점/);
});

test('both writer tones work and drafts stay out of scores and challenge URLs', () => {
  const g = load();
  g.click('writer');
  assert.equal(g.nodes.experience.children.length,150);
  const real = g.nodes.draft.value;
  g.nodes.memeTone.onclick();
  assert.ok(real && g.nodes.draft.value && g.nodes.draft.value !== real);
  g.nodes.draft.value = 'private draft';
  g.nodes.draft.oninput();
  g.click('close');
  g.play('start',3);
  assert.doesNotMatch(g.share(),/private/);
  assert.doesNotMatch(JSON.stringify(g.state()),/private/);
  g.click('review');
  assert.match(g.nodes.content.innerHTML,/자소서 이미지 만들기/);
});
