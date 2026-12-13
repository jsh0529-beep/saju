(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const bank = window.QUESTIONS;
  const partTime = bank.filter(card => card.alba);
  const graphic = window.graphic;
  const sound = window.sound;
  const rounds = 10;
  const duration = 15000;
  const storageKey = 'hanjuno.v1';
  const maxScore = (count, timed) =>
    count * (100 + (timed ? duration / 1000 * 5 : 0)) + count * (count - 1) * 5;
  const modeKey = ({alba, timed}) => (alba ? 'alba' : 'normal') + (timed ? 'Timed' : 'Untimed');
  const modeName = ({alba, timed}) => (alba ? '알바 특집' : '일반') + (timed ? ' · 시간제한' : ' · 무제한');
  const homeLines = [
    '수중 세라믹 기술자 모집 중! 고무장갑 지참이다냥.',
    '제 특기는 박스권 경제 분석이다냥.',
    '공백기는 일광욕 연구 기간이었다냥.',
    'I am 면사예요. 라면 물은 정확히 550mL!',
    '어제도 야근했다냥. 새벽 세 시에 우다다.'
  ];
  let lineIndex = 0, bubbleTimer, toastTimer;
  const saved = readSave();
  const bestByMode = {};
  let best = 0, legacyBest = 0;
  let audioOn = saved.sound !== false;
  let timed = saved.timed !== false;
  const unlocked = new Set();
  mergeProgress(saved);
  let run, question, mode = 'home', modal = '', page = 0;

  function readSave() {
    try {
      const data = JSON.parse(localStorage.getItem(storageKey));
      if (data && typeof data === 'object' && !Array.isArray(data)) return data;
    } catch { /* Storage may be unavailable or contain invalid JSON. */ }
    return {};
  }

  // Older saves have no mode information. Retain the original score separately,
  // even when a later game raises the all-time best.
  function mergeProgress(data) {
    const previous = data.bestByMode ? data.legacyBest : data.best;
    if (Number.isSafeInteger(previous)) legacyBest = Math.max(legacyBest, previous);
    best = Math.max(best, legacyBest, Number.isSafeInteger(data.best) ? data.best : 0);
    for (const alba of [false, true]) {
      for (const timed of [true, false]) {
        const key = modeKey({alba, timed});
        const score = data.bestByMode?.[key];
        if (!Number.isSafeInteger(score) || score < 0 || score > maxScore(rounds, timed)) continue;
        bestByMode[key] = Math.max(bestByMode[key] ?? 0, score);
        best = Math.max(best, score);
      }
    }
    if (Array.isArray(data.jobs)) {
      const jobs = new Set(data.jobs);
      for (const card of bank) if (jobs.has(card.job)) unlocked.add(card.job);
    }
  }

  function save(completed = null) {
    // Another tab may have earned records or titles since this game started.
    const latest = readSave();
    mergeProgress(latest);
    let record = '';
    if (completed) {
      const key = modeKey(completed);
      const previous = bestByMode[key] ?? 0;
      if (completed.score > previous) record = completed.score > best ? '통합 신기록!' : '모드 신기록!';
      bestByMode[key] = Math.max(previous, completed.score);
      best = Math.max(best, completed.score);
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        ...latest, best, legacyBest, bestByMode, sound: audioOn, timed, jobs: [...unlocked]
      }));
    } catch { /* Play through even when the browser disables storage. */ }
    return record;
  }

  function shuffle(items) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; --i) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // Lead with the original meme, then give uncollected titles priority.
  function deck(alba) {
    const source = alba ? partTime : bank;
    const fresh = q => !unlocked.has(q.job);
    const opening = fresh(source[0]) ? source[0] : shuffle(source.slice(0, alba ? 3 : 6).filter(fresh))[0];
    const others = source.filter(q => q !== opening);
    const cards = shuffle(others).sort((a, b) => Number(fresh(b)) - Number(fresh(a)));
    return (opening ? [opening, ...cards] : cards).slice(0, rounds);
  }

  const points = n => n.toLocaleString('ko-KR') + '점';
  const button = (action, label, cls = 'pixel gold go') =>
    '<button class="' + cls + '" data-action="' + action + '">' + label + '</button>';
  function updateHeader() {
    const playing = mode === 'quiz';
    const result = mode === 'result';
    $('records').disabled = playing;
    $('recordLabel').textContent = playing ? '점수' : result ? '모드 최고' : '통합 최고';
    $('record').textContent = points(playing ? run.score : result ? bestByMode[modeKey(run)] : best);
    $('bookCount').textContent = unlocked.size + '/' + bank.length;
    $('hold').hidden = !playing;
    $('how').hidden = playing;
    $('sound').setAttribute('aria-pressed', String(audioOn));
    $('sound').title = audioOn ? '소리 끄기' : '소리 켜기';
  }

  function view(next) {
    stopClock();
    $('bubble').hidden = $('toast').hidden = true;
    mode = next;
    $('game').dataset.view = mode;
    for (const id of ['home','quiz','result']) $(id).hidden = mode !== id;
    updateHeader();
    sound.scene(mode);
    window.scrollTo(0,0);
  }

  function start(challenge = null, alba = false) {
    closeDialog(false);
    run = {
      cards:challenge?.cards ?? deck(alba), log:[], score:0, combo:0, peak:0, discovered:0,
      alba:challenge?.alba ?? alba,
      timed:challenge?.timed ?? timed, challenge
    };
    view('quiz');
    sound.play('start');
    ask();
  }

  function ask() {
    const index = run.log.length;
    const card = run.cards[index];
    // Every third round after the opening three flips the direction of the joke.
    const reverse = index > 0 && index % 3 === 0;
    const correct = reverse ? card.job : card.title;
    // Broad job titles need distractors that cannot also fit the description.
    const alternatives = {
      '아침밥 준비':['양말 짝 맞추기','단톡방 읽씹','엘리베이터 문 잡기','공유기 껐다 켜기'],
      '패스트푸드점 근무':['알람 5분 미루기','리모컨 찾기','이불 밖으로 발 빼기','새벽에 모기 잡기'],
      '물류센터 상하차':['노래방 간주 점프','양말 짝 맞추기','휴대폰 사진첩 정리','단톡방 읽씹']
    };
    const pool = alternatives[card.job] || bank
      .filter(q => q.icon !== card.icon && q.alba === card.alba).map(q => q.job);
    const wrong = reverse
      ? shuffle(pool).slice(0,2)
      : card.wrong;
    question = {card, reverse, correct, choices:shuffle([correct, ...wrong]), answered:false,
      left:duration, lastSecond:null, frame:0, deadline:0};
    $('round').textContent = (run.alba ? '알바 특집 ' : '문제 ') + (index+1) + ' / ' + rounds;
    showCombo();
    $('ask').textContent = reverse ? '청문회! 이 직함의 실제 업무는?' : '자소서에 쓸 그럴듯한 직함은?';
    $('task').innerHTML = '<img src="' + graphic('icons/' + (reverse ? 'office' : card.icon)) + '" alt="">' +
      (reverse ? card.title : card.job);
    $('options').replaceChildren();
    question.choices.forEach((label, i) => {
      const item = document.createElement('button');
      item.className = 'option';
      item.innerHTML = '<span class="key">' + (i+1) + '</span>' + label;
      item.addEventListener('click', () => answer(i));
      $('options').append(item);
    });
    $('afterAnswer').hidden = true;
    $('response').className = 'idle';
    $('response').innerHTML = '<img src="assets/cat.png" alt="스펙냥이">' +
      (reverse ? '포장지를 벗겨 볼 시간이다냥!' : '셋 중 하나를 골라 보라냥!');
    $('task').focus({preventScroll:true});
    window.scrollTo(0,0);
    resumeClock();
  }

  function showCombo() {
    $('combo').textContent = run.combo >= 2 ? run.combo + '연속!' : '';
  }

  function stopClock() {
    if (!question?.frame) return;
    cancelAnimationFrame(question.frame);
    question.frame = 0;
    question.left = Math.max(0,question.deadline - performance.now());
  }

  function resumeClock() {
    if (!question || question.answered || mode !== 'quiz' || modal) return;
    $('quiz').classList.toggle('urgent', run.timed && question.left <= 5000);
    if (!run.timed) {
      $('time').textContent = '시간 무제한';
      $('bar').style.transform = 'scaleX(1)';
      return;
    }
    question.deadline = performance.now() + question.left;
    tick();
  }

  function tick() {
    if (mode !== 'quiz' || modal || question.answered) return;
    question.left = Math.max(0, question.deadline - performance.now());
    const seconds = Math.ceil(question.left / 1000);
    if (question.lastSecond !== seconds) {
      $('time').textContent = seconds + '초';
      $('quiz').classList.toggle('urgent', seconds <= 5);
      if (seconds <= 3 && seconds > 0) sound.play('tick');
      question.lastSecond = seconds;
    }
    $('bar').style.transform = 'scaleX(' + question.left/duration + ')';
    if (question.left <= 0) answer(-1);
    else question.frame = requestAnimationFrame(tick);
  }

  function answer(index) {
    if (mode !== 'quiz' || modal || question.answered) return;
    stopClock();
    question.answered = true;
    const {card, choices, correct, left} = question;
    if (run.timed && !left) index = -1;
    const win = choices[index] === correct;
    const found = win && !unlocked.has(card.job);
    run.combo = win ? run.combo+1 : 0;
    run.peak = Math.max(run.peak,run.combo);
    const speed = run.timed ? Math.ceil(left/1000)*5 : 0;
    const reward = win ? 100 + speed + (run.combo-1)*10 : 0;
    run.score += reward;
    run.log.push({card, win, reward, chosen:choices[index]});
    if (found) {
      run.discovered++;
      unlocked.add(card.job);
      save();
    }
    updateHeader();
    showCombo();
    const options = [...$('options').children];
    for (const [i,item] of options.entries()) {
      item.disabled = true;
      const right = choices[i] === correct;
      if (right || i === index) {
        item.classList.add(right ? 'right' : 'wrong');
        item.firstElementChild.textContent = right ? 'O' : 'X';
        item.setAttribute('aria-label',(right ? '정답 ' : '오답 ') + choices[i]);
      }
    }
    const verdict = win ? '정답! +' + points(reward) + (found ? ' · 새 직함' : '')
      : (index === -1 ? '시간 초과!' : '아쉽다냥!');
    $('response').className = '';
    $('response').innerHTML = '<img src="' + graphic(win ? 'cathappy' : 'catoops') + '" alt="스펙냥이">' +
      '<div><b class="' + (win ? '' : 'sad') + '">' + verdict + '</b>' +
      (win ? '' : '<span class="sr-only">정답은 ' + correct + '입니다. </span>') + card.quip + '</div>';
    $('next').textContent = run.log.length === rounds ? '청문회 결과 보기 ▶' : '다음 문제 ▶';
    $('afterAnswer').hidden = false;
    $('next').focus({preventScroll:true});
    if ($('next').getBoundingClientRect().bottom > window.innerHeight - 8) $('next').scrollIntoView({block:'center'});
    sound.play(win ? 'right' : index === -1 ? 'timeout' : 'wrong');
  }

  const ranks = [
    [10,'행안장관 임명!','만장일치다냥! 첫 결재는 간식 예산 두 배.'],
    [8,'장관 후보자','청문회 통과! 이제 증빙 서류만 내면 된다냥.'],
    [6,'스펙 포장 실장','일상에 금박을 입히는 솜씨가 제법이다냥.'],
    [4,'자소서 주무관','경력보다 수식어가 빨리 자란다냥.'],
    [0,'정직한 시민','너무 솔직해서 자소서에 쓸 게 없다냥.']
  ];

  const rankFor = count => ranks.find(([threshold]) => count >= threshold);

  function finish() {
    const count = run.log.filter(entry => entry.win).length;
    const [,rank,comment] = rankFor(count);
    const record = save(run);
    view('result');
    $('resultMode').textContent = modeName(run);
    $('rank').textContent = rank;
    $('resultCat').src = graphic(count >= 6 ? 'cathappy' : count < 4 ? 'catoops' : 'cat');
    $('comment').textContent = comment;
    if (run.challenge) {
      const diff = run.score - run.challenge.score;
      const verdict = diff === 0 ? '무승부다냥!' : points(Math.abs(diff)) + (diff > 0 ? ' 차로 이겼다냥!' : ' 차로 졌다냥!');
      $('comment').textContent = '친구 ' + points(run.challenge.score) + ' · ' + verdict;
    }
    $('total').textContent = points(run.score);
    $('solved').textContent = count + '/' + rounds;
    $('bestCombo').textContent = run.peak + '문제';
    $('prize').textContent = (record ? record + ' · ' : '') + '새 직함 ' + run.discovered + '개 획득';
    $('rank').focus({preventScroll:true});
    sound.play(record ? 'record' : 'finish');
    if (record || count >= 8) celebrate();
  }

  function celebrate() {
    const colors = ['#ffcc2d','#f65449','#4adebb','#fff6dc','#4d96ff'];
    for (let i=0;i<50;i++) {
      const bit = document.createElement('i');
      bit.style.cssText = 'left:' + (Math.random()*110-10) + '%;width:9px;height:15px;background:' +
        colors[i%colors.length] + ';animation-delay:' + Math.random()*.8 + 's';
      $('confetti').append(bit);
      setTimeout(() => bit.remove(),2600);
    }
  }

  function closeDialog(resume = true) {
    if (!modal) return;
    $('modal').close();
    modal = '';
    if (resume && mode === 'quiz') {
      sound.scene('quiz');
      resumeClock();
    }
  }

  function openDialog(name, title, html) {
    stopClock();
    if (mode === 'quiz') sound.scene('pause');
    modal = name;
    $('modalTitle').textContent = title;
    $('content').innerHTML = html;
    if (!$('modal').open) $('modal').showModal();
    $('modal').scrollTop = 0;
  }

  function showRecords() {
    if (mode === 'quiz') return;
    mergeProgress(readSave());
    updateHeader();
    const current = mode === 'result' ? modeKey(run) : null;
    const cell = (alba, timed) => {
      const key = modeKey({alba, timed});
      const score = bestByMode[key];
      return '<td data-mode="' + key + '"' + (current === key ? ' aria-current="true"' : '') + '>' +
        (score === undefined ? '<span>미도전</span>' : points(score)) + '</td>';
    };
    const column = timed => '<th scope="col">' + (timed ? '시간제한' : '무제한') +
      '<small>만점 ' + points(maxScore(rounds, timed)) + '</small></th>';
    openDialog('records', '모드별 최고 기록',
      '<div class="overall"><svg aria-hidden="true"><use href="#trophy"/></svg>통합 최고 <strong>' + points(best) + '</strong></div>' +
      '<table class="scores" aria-label="모드별 최고 점수"><thead><tr><th scope="col">모드</th>' +
      column(true) + column(false) + '</tr></thead><tbody>' +
      '<tr><th scope="row">일반</th>' + cell(false, true) + cell(false, false) + '</tr>' +
      '<tr><th scope="row">알바 특집</th>' + cell(true, true) + cell(true, false) + '</tr></tbody></table>' +
      (legacyBest ? '<p class="fine">업데이트 전 최고 기록은 ' + points(legacyBest) + '이에요.<br>통합 기록에만 반영돼요.</p>' : '') +
      '<p class="fine">10문제를 끝까지 풀면 기록이 남아요.<br>시간 설정은 오른쪽 위 물음표에서 바꿔요.</p>' +
      button('close', '확인'));
  }

  function howTo() {
    openDialog('help','게임 방법',
      '<div class="example"><img src="assets/icons/dish.png" alt="">설거지 → 수중 세라믹 기술자</div>' +
      '<ol class="rules"><li>게임 시작은 전체 ' + bank.length + '문제, 알바 특집은 새로 추가한 ' + partTime.length + '문제 중에서 출제해요.</li>' +
      '<li>세 보기 중 일상과 어울리는 직함을 고르세요. 청문회 문제에서는 직함의 실제 업무를 맞혀요.</li>' +
      '<li>한 판에 10문제, 한 문제에 15초! 정답은 100점, 남은 시간은 초당 5점, 연속 정답은 한 번마다 10점씩 더 받아요.</li>' +
      '<li>직함 ' + bank.length + '개를 도감에 모아 보세요. 한 판에 10문제 모두 맞히면 행안장관 임명!</li>' +
      '<li>시작 또는 결과 화면 왼쪽 위의 트로피를 누르면 네 가지 모드의 최고 기록을 볼 수 있어요.</li></ol>' +
      '<p class="fine">숫자 1~3 선택 · Enter 다음 · Esc 일시 정지</p>' +
      '<label class="setting"><input type="checkbox" id="relaxed" ' + (timed ? '' : 'checked') + '>시간 무제한으로 플레이</label>' +
      '<p class="fine">무제한 모드에는 시간 보너스가 없어요.</p>' +
      button('close','확인'));
    $('relaxed').onchange = e => {timed = !e.target.checked; save();};
  }

  function pause() {
    if (mode !== 'quiz' || modal) return;
    openDialog('pause','일시 정지',
      '<p class="description">지금까지 ' + run.log.length + '문제를 풀었어요.<br>처음으로 가면 이번 판은 종료돼요.</p>' +
      button('close','계속하기') + button('home','처음으로','text-link'));
  }

  function book(review = false) {
    const entries = review ? run.log : bank.map(card => ({card, win:unlocked.has(card.job)}));
    const perPage = 5;
    const pages = Math.ceil(entries.length / perPage);
    page = Math.max(0,Math.min(pages-1,page));
    const pageControl = review
      ? '<span>' + (page+1) + ' / ' + pages + '</span>'
      : '<select id="bookPage" aria-label="직함 도감 쪽 선택">' +
        Array.from({length:pages}, (_, i) => '<option value="' + i + '"' +
          (page === i ? ' selected' : '') + '>' + (i+1) + ' / ' + pages + '</option>').join('') +
        '</select>';
    const rows = entries.slice(page*perPage,(page+1)*perPage).map(({card,win,reward,chosen},index) => {
      if (!win && !review) return '<div class="entry locked"><span class="item lock">?</span><div><small>' +
        (page*perPage+index+1) + ' · ' + card.job + '</small>아직 잠긴 직함</div></div>';
      const mark = !review ? '' : win ? 'O +' + points(reward) + ' · ' : chosen ? 'X · ' : '시간 초과 · ';
      return '<div class="entry ' + (!review ? '' : win ? 'win' : 'lose') + '"><img class="item" src="' +
        graphic('icons/' + card.icon) + '" alt=""><div><small>' + mark + card.job + '</small>' + card.title + '</div>' +
        '<button class="entry-write" data-action="writer" data-card="' + bank.indexOf(card) +
        '" aria-label="' + card.job + ' 자소서 멘트 보기">멘트</button></div>';
    }).join('');
    openDialog(review ? 'review' : 'book',review ? '내 자소서' : '직함 도감 ' + unlocked.size + '/' + bank.length,
      '<p class="fine">' + (review ? '이번 판에 나온 경력과 정답이에요.' :
        unlocked.size === bank.length ? '모든 직함을 모았어요!' : '퀴즈에서 맞힌 직함이 여기에 등록돼요.') + '</p>' +
      (review ? button('card','자소서 이미지 만들기') : '') +
      '<div class="book-grid">' + rows + '</div><div class="pagination">' + button('prevPage','◀ 이전','pixel dark') +
      pageControl + button('nextPage','다음 ▶','pixel dark') + '</div>');
    if (!review) {
      $('bookPage').onchange = event => {
        page = Number(event.target.value);
        sound.play('page');
        book();
        $('bookPage').focus({preventScroll:true});
      };
    }
    document.querySelector('[data-action=prevPage]').disabled = page === 0;
    document.querySelector('[data-action=nextPage]').disabled = page === pages-1;
  }

  async function cardPreview() {
    const current = run;
    openDialog('card','나의 초특급 자소서','이미지를 만드는 중이에요.');
    try {
      current.image ||= await window.makeCard({
        rank:$('rank').textContent, score:$('total').textContent,
        solved:$('solved').textContent, log:current.log
      });
      if (modal !== 'card' || current !== run) return;
      $('content').innerHTML = '<img class="preview" alt="이번 판의 청문회 결과와 대표 경력 최대 5개">' +
        '<a class="pixel gold go" download="한주노-자소서.png">이미지 저장</a>' +
        button('back','내 자소서로 돌아가기','text-link');
      $('content').querySelector('img').src = current.image;
      $('content').querySelector('a').href = current.image;
    } catch {
      if (modal === 'card' && current === run) {
        $('content').innerHTML = '이 브라우저에서는 이미지를 만들 수 없어요. 결과 화면에서 공유를 이용해 주세요.' +
          button('back','돌아가기');
      }
    }
  }

  function toast(text) {
    $('toast').textContent = text;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').hidden = true,2200);
  }

  // Version 1 uses two base-36 characters per question. Only game data goes in the fragment.
  function challengeURL() {
    const url = new URL(document.querySelector('meta[property="og:url"]').content);
    const ids = run.cards.map(card => bank.indexOf(card).toString(36).padStart(2,'0')).join('');
    const count = run.log.filter(entry => entry.win).length;
    url.hash = 'play=' + [run.timed ? '1t' : '1u', run.score, count, run.peak, ids].join('-');
    // An ordinary deck can also contain ten part-time jobs. Disambiguate
    // just that case while keeping old links and all other v1 URLs intact.
    if (!run.alba && run.cards.every(card => card.alba)) url.hash += '-n';
    return url.href;
  }

  function readChallenge(hash) {
    const match = /^#play=1([tu])-(\d{1,4})-(\d{1,2})-(\d{1,2})-([0-9a-z]{20})(-n)?$/.exec(hash);
    if (!match) return null;
    const [,timer,scoreText,countText,peakText,ids,normal] = match;
    const [score,count,peak] = [scoreText,countText,peakText].map(Number);
    const cards = ids.match(/../g).map(id => bank[parseInt(id,36)]);
    const timed = timer === 't';
    const upper = maxScore(count, timed);
    if (cards.includes(undefined) || new Set(cards).size !== rounds ||
        count > rounds || peak > count || count > peak * (rounds - count + 1) ||
        score % 5 || score < count * 100 + peak * (peak-1) * 5 || score > upper) return null;
    const allAlba = cards.every(card => card.alba);
    if (normal && !allAlba) return null;
    return {score,count,peak,timed,cards,alba:allAlba && !normal};
  }

  function showChallenge() {
    if (mode !== 'home' || (modal && modal !== 'challenge')) return;
    const challenge = readChallenge(location.hash);
    if (!challenge) {
      if (modal === 'challenge') closeDialog();
      return;
    }
    const {score,count,peak,timed} = challenge;
    openDialog('challenge','친구의 도전장',
      '<div class="invite"><img src="assets/cathappy.png" alt="스펙냥이">' +
      '<p>친구의 청문회 결과</p><strong>' + rankFor(count)[1] + '</strong>' +
      '<b>' + points(score) + '</b></div>' +
      '<p class="invite-stats">정답 ' + count + '/' + rounds + ' · 최대 연속 ' + peak + '문제</p>' +
      '<p class="fine">' + (challenge.alba ? '알바 특집' : '일반') + ' · 친구와 같은 10문제 · ' + (timed ? '문제당 15초' : '시간 무제한') + '</p>' +
      button('challenge','같은 문제로 도전 ▶') + button('close','일반 게임으로 가기','text-link'));
    $('content').querySelector('[data-action=challenge]').focus({preventScroll:true});
  }

  function resultText() {
    const sample = run.log.find(item => item.win)?.card;
    return '🐾 한주노 놀이 | ' + $('rank').textContent + ' · ' + $('total').textContent +
      '\n' + modeName(run) + ' · 정답 ' + $('solved').textContent + ' · 최대 연속 ' + $('bestCombo').textContent +
      (sample ? '\n내 대표 경력은 ' + sample.job + ' → ' + sample.title + '!' : '\n경력 포장에 실패했다냥!') +
      '\n\n같은 10문제, 너는 몇 점? 👇\n' + challengeURL();
  }

  async function copyResult(text) {
    const current = run;
    try {
      await navigator.clipboard.writeText(text);
      if (mode === 'result' && current === run) toast('결과와 링크를 복사했어요! 카톡에 붙여넣으세요.');
    } catch {
      if (mode !== 'result' || current !== run || modal) return;
      openDialog('share','카톡으로 결과 공유',
        '<p class="description">선택된 문장을 길게 눌러 복사한 뒤 카카오톡 대화방에 붙여넣으세요. PC에서는 Ctrl+C 또는 ⌘C로 복사하세요.</p>' +
        '<textarea readonly aria-label="게임 결과와 도전 링크"></textarea>' + button('close','닫기'));
      const area = $('content').querySelector('textarea');
      area.value = text;
      area.focus();
      area.select();
      area.setSelectionRange(0,text.length);
    }
  }

  async function share() {
    const current = run;
    const text = resultText();
    // A single text field preserves the score and link together in messaging apps.
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({title:document.title,text});
        return;
      } catch (error) {
        if (error?.name === 'AbortError' || mode !== 'result' || current !== run) return;
      }
    }
    await copyResult(text);
  }

  function openWriter(target) {
    const source = modal;
    const card = target.dataset.card !== undefined ? bank[Number(target.dataset.card)] :
      mode === 'quiz' ? question.card : null;
    const back = ['review','book'].includes(source) ? () => {
      book(source === 'review');
      $('content').querySelector('[data-card="' + bank.indexOf(card) + '"]')?.focus();
    } : null;
    openDialog('writer', '자소서 멘트 도우미', '');
    $('content').append($('writerTemplate').content.cloneNode(true));
    window.mountWriter(card, source, back);
    $('modal').querySelector('[data-action="close"]').focus({preventScroll:true});
  }

  function action(name, target) {
    if (!['start','alba','next','sound','prevPage','nextPage'].includes(name)) sound.play('tap');
    switch(name) {
      case 'start':
        if (mode === 'result') start(run.challenge,run.alba);
        else start();
        break;
      case 'alba': start(null,true); break;
      case 'challenge': start(readChallenge(location.hash)); break;
      case 'next':
        if (!question?.answered || mode !== 'quiz') return;
        if (run.log.length === rounds) finish();
        else { sound.play('page'); ask(); }
        break;
      case 'home':
        closeDialog(false);
        view('home');
        run = question = null;
        $('start').focus({preventScroll:true});
        break;
      case 'help': howTo(); break;
      case 'records': showRecords(); break;
      case 'writer': openWriter(target); break;
      case 'pause': pause(); break;
      case 'close': closeDialog(); break;
      case 'book': case 'review': page = 0; book(name === 'review'); break;
      case 'prevPage': case 'nextPage':
        page += name === 'prevPage' ? -1 : 1;
        sound.play('page');
        book(modal === 'review');
        const pager = document.querySelector('[data-action="' + name + '"]');
        (pager.disabled ? document.querySelector('.pagination button:enabled') : pager).focus();
        break;
      case 'sound':
        audioOn = !audioOn;
        sound.enable(audioOn);
        sound.play('tap');
        updateHeader();
        save();
        break;
      case 'cat':
        $('bubble').textContent = homeLines[lineIndex++ % homeLines.length];
        $('bubble').hidden = false;
        clearTimeout(bubbleTimer);
        bubbleTimer = setTimeout(() => $('bubble').hidden = true,3000);
        break;
      case 'card': cardPreview(); break;
      case 'back': book(true); break;
      case 'share': share(); break;
      case 'copyResult': copyResult(resultText()); break;
    }
  }

  document.addEventListener('click',event => {
    const target = event.target.closest('[data-action]');
    if (target && !target.disabled) action(target.dataset.action, target);
  });
  $('modal').addEventListener('cancel',event => {event.preventDefault(); closeDialog();});
  document.addEventListener('visibilitychange',() => { if (document.hidden) pause(); });
  document.addEventListener('keydown',event => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
    if (modal === 'writer' && event.target.matches('input,textarea,select')) return;
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
    if (event.repeat) return;
    if (modal) {
      if (event.target.id !== 'bookPage' && ['book','review'].includes(modal) && ['ArrowLeft','ArrowRight'].includes(event.key)) {
        event.preventDefault();
        action(event.key === 'ArrowLeft' ? 'prevPage' : 'nextPage');
      }
      return;
    }
    if (mode === 'quiz' && /^[1-3]$/.test(event.key)) {
      event.preventDefault();
      answer(Number(event.key)-1);
    } else if (mode === 'quiz' && event.key === 'Escape') {
      event.preventDefault();pause();
    } else if (event.key === 'Enter' && !event.target.closest('button')) {
      if (mode === 'home') start();
      else if (mode === 'quiz' && question.answered) action('next');
    }
  });
  sound.enable(audioOn);
  updateHeader();
  window.addEventListener('hashchange',showChallenge);
  showChallenge();
})();
