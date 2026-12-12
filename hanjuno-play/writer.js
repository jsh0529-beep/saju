// Everything typed here stays in this tab. Only the requested text goes to the clipboard.
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const bank = window.QUESTIONS;
  const drafts = new Map();
  const state = {index:0, custom:false, tone:'real', focus:'', job:'', action:'', result:''};
  const focusLines = {
    detail: {
      real:'앞으로도 실수가 생기기 쉬운 지점을 먼저 찾고, 일을 마치기 전에 한 번 더 확인하겠습니다.',
      meme:'제 꼼꼼함을 검증하기 위해 이 문장의 마침표까지 전수 조사했습니다.'
    },
    team: {
      real:'팀에서도 각자 맡은 일과 도움이 필요한 부분을 일찍 공유해, 동료가 다음 일을 제때 시작할 수 있게 하겠습니다.',
      meme:'팀워크를 중시하는 만큼 공은 모두에게, 회식 메뉴 결정권은 제게 돌리겠습니다.'
    },
    solve: {
      real:'업무에서 문제가 생기면 원인을 하나씩 좁혀 가고, 해결한 뒤에는 같은 문제가 다시 생기지 않는지 살피겠습니다.',
      meme:'해결하기 어려운 문제는 우선 이름을 ‘중장기 과제’로 바꿔 당장 급한 문제부터 없애겠습니다.'
    },
    duty: {
      real:'제가 맡은 일은 마감까지 진행 상황을 확인하고, 일정에 차질이 생기면 대안과 함께 알리겠습니다.',
      meme:'마지막까지 자리를 지키는 책임감으로 퇴근 후에도 단체 대화방의 불을 끄겠습니다.'
    },
    talk: {
      real:'상대가 중요하게 생각하는 점을 먼저 묻고, 제가 이해한 내용을 다시 말해 서로의 기대를 맞추겠습니다.',
      meme:'앞으로도 열린 소통을 위해 제 의견에 반대할 분들의 말씀을 사전에 신청받겠습니다.'
    }
  };

  // Suggestions for common experiences outside the game. User-supplied details take precedence.
  const roles = [
    [/카페|바리스타|커피숍/, '음료를 내기 전 주문표와 컵에 적힌 옵션을 대조하고, 비슷한 음료는 손님에게 한 번 더 확인했습니다.', '카페인 공급망을 총괄하며 얼음 한 조각의 차이로 갈라진 고객 여론을 조율했습니다.'],
    [/편의점|마트|계산원/, '교대할 때는 품절된 상품과 아직 처리하지 못한 요청을 따로 적어 다음 근무자에게 전달했습니다.', '지역 경제의 최전선에서 거스름돈을 배분하고 마지막 삼각김밥의 유통 시한을 감독했습니다.'],
    [/서빙|식당|음식점|홀 알바/, '주문을 받을 때 알레르기와 재료 변경 요청을 구분해 적고, 음식을 내기 전에 주방과 다시 확인했습니다.', '주방과 홀을 잇는 외교 특사로서 반찬 추가 협상을 성사시켰습니다.'],
    [/고객|상담|콜센터|민원/, '상대가 겪은 불편을 제 말로 요약해 확인한 뒤, 바로 처리할 수 있는 일과 추가 확인이 필요한 일을 나눠 설명했습니다.', '수화기 하나로 전국의 민심을 살피며 보류 음악의 적정 재생 시간을 연구했습니다.'],
    [/과외|학원|수업|교육|멘토/, '학생이 어느 단계에서 막히는지 직접 풀이를 설명해 달라고 한 뒤, 그 부분에 맞춰 예시를 바꿨습니다.', '미래 인재의 성장을 위해 매시간 칠판에 지식 인프라를 구축하고 수업 직후 전면 철거했습니다.'],
    [/개발|코딩|프로그래밍|소프트웨어|웹사이트/, '오류가 생기는 조건을 기록하고, 수정한 뒤에는 같은 조건과 다른 입력값으로 다시 시험했습니다.', '오류 메시지와의 장기 협상 끝에 세미콜론 한 개로 서비스 정상화를 이끌었습니다.'],
    [/디자인|편집|콘텐츠|마케팅|홍보/, '누가 어떤 상황에서 볼 자료인지 먼저 정리한 뒤, 가장 중요한 정보가 먼저 보이도록 순서를 바꿨습니다.', '최종본과 진짜최종본의 통합을 지휘한 끝에 최종본의 최종본을 출범시켰습니다.'],
    [/택배|창고|물류|포장|배달/, '물품을 구역별로 나누고, 이동 전에는 수량과 도착지를 목록과 대조했습니다.', '국내 물류 흐름을 양손으로 직접 통제하며 상자 한 칸의 빈 공간까지 국가 자원으로 활용했습니다.'],
    [/기획|행사|축제|동아리|봉사|학생회/, '참여자가 길을 헤매기 쉬운 구간을 미리 걸어 본 뒤, 그 위치에 안내를 맡을 사람을 배치했습니다.', '현장 혼선을 줄이기 위해 양팔을 활용한 실시간 방향 안내 시스템을 도입했습니다.'],
    [/사무|인턴|행정|문서|엑셀|데이터/, '여러 사람이 수정하는 자료에 날짜와 담당자를 표시하고, 바뀐 내용을 한눈에 볼 수 있게 정리했습니다.', '문서 제목에 날짜를 도입해 어제의 최종본이 오늘의 최종본으로 둔갑하는 사태를 막았습니다.'],
    [/팀플|프로젝트|조별|협업/, '회의를 마칠 때마다 할 일과 담당자, 마감일을 한곳에 정리해 다음 회의에서 진행 상황을 함께 확인했습니다.', '팀원 전원의 일정을 조정해 기적적으로 모두가 참석할 수 있는 단 5분을 확보했습니다.']
  ];

  function hasFinal(text) {
    const code = text.charCodeAt(text.length-1) - 0xac00;
    if (code >= 0 && code < 11172) return code % 28 !== 0;
    return /[013678]$/.test(text);
  }

  function metricSentence(text) {
    const parts = text.match(/^(.+?)\s+([\d,.]+\s*(?:%p?|배|건|명|분|초|시간|원|만원|만 원|개))\s*(감소|증가|상승|하락|개선|단축|향상|절감|축소|확대)$/);
    if (!parts) return '';
    const [, metric, change, verb] = parts;
    const object = /[을를]$/.test(metric);
    const suffix = /[은는이가을를]$/.test(metric) ? '' : (hasFinal(metric) ? '이' : '가');
    const transitive = /^(단축|절감|축소|확대|개선)$/.test(verb);
    const ending = transitive ? (object ? '했습니다.' : '됐습니다.') : (object ? '시켰습니다.' : '했습니다.');
    return '그 결과 ' + metric + suffix + ' ' + change + ' ' + verb + ending;
  }

  // Convert common Korean shorthand. For unusual fragments, preserve the original wording.
  function sentence(raw, result = false) {
    const text = raw.trim().replace(/[.。]+$/, '');
    if (!text) return '';
    if (/[!?]$/.test(text)) return text;
    const past = text.match(/^(.+?)(다|어요|음)$/);
    if (past) {
      const last = past[1].charCodeAt(past[1].length-1) - 0xac00;
      if (last >= 0 && last < 11172 && last % 28 === 20) return past[1] + '습니다.';
    }
    const endings = [
      [/(습니다|니다|세요|해요|이에요|예요)$/, '$1'],
      [/하(?:기|다|는 것|며|고)$|함$/, '했습니다'],
      [/([가-힣])됨$/, '$1됐습니다']
    ];
    for (const [pattern, ending] of endings) {
      if (pattern.test(text)) return text.replace(pattern,ending) + '.';
    }
    if (/다$/.test(text)) return text + '.';
    if (result && /(감소|증가|상승|하락|개선|단축|향상|절감|축소|확대)$/.test(text))
      return metricSentence(text) || '그 결과 ‘' + text + '’' + (hasFinal(text) ? '이라는' : '라는') + ' 변화를 이끌어 냈습니다.';
    if (/(점검|개선|준비|확인|재검토|검토|기록|정리|응대|운영|지원|해결|처리|배치|제안|관리|응원|완료|검수|대조|기획|제작|조율|공유|제공|달성|수행|작성|개발|발표|응답|상담|안내|정산|분석|담당|교육|비교|분류|포장|보완|배달|조정|접수|방지|시도|연습|협의|참여|배분|협업|소통|분담)$/.test(text))
      return text + '했습니다.';
    return result ? '이 경험에서 얻은 것은 ‘' + text + '’입니다.' : '제가 직접 맡은 일은 ‘' + text + '’입니다.';
  }

  function customText() {
    const job = state.job.trim();
    if (!job) return '';
    const action = sentence(state.action);
    const result = sentence(state.result, true);
    const parody = state.tone === 'meme';
    const known = window.WRITING[job];
    if (known && !action && !result) return known[state.tone];
    const role = roles.find(([pattern]) => pattern.test(job));
    if (parody) {
      const opening = '저는 ‘' + job + '’ 특별위원회 초대 위원장입니다.';
      const boast = action || result ? '' : role?.[2] || '실무와 감독을 혼자 맡아 보고 체계를 제 머릿속 하나로 통합했습니다.';
      return [opening, boast, action, result, action || result ? '이상, 본인이 직접 검증한 실적입니다.' : ''].filter(Boolean).join(' ');
    }
    if (action || result) {
      if (action) return job + ' 당시 ' + action + (result ? ' ' + result : '');
      return '저는 ' + job + (hasFinal(job) ? '을' : '를') + ' 경험했습니다. ' + result;
    }
    const example = role?.[1] || '맡은 일을 시작하기 전에 필요한 절차를 정리하고, 마친 뒤에는 빠뜨린 부분이 없는지 확인했습니다.';
    return job + ' 당시 ' + example;
  }

  function suggest() {
    const text = state.custom ? customText() : window.WRITING[bank[state.index].job][state.tone];
    const focus = focusLines[state.focus];
    return text && focus ? text + ' ' + focus[state.tone] : text;
  }

  window.mountWriter = function (card, source, back) {
    if (card) {
      state.custom = false;
      state.index = bank.indexOf(card);
    }
    const sample = $('experience');
    const draft = $('draft');
    const status = $('writeStatus');
    const copy = $('copyDraft');
    const job = $('myJob');
    const action = $('myAction');
    const result = $('myResult');
    const skill = $('focusSkill');
    const random = $('newSample');
    const revert = $('revertDraft');
    const fields = [job,action,result];
    let key, original;

    bank.forEach((item,i) => sample.add(new Option((i+1) + '. ' + item.job, i)));
    job.value = state.job;
    action.value = state.action;
    result.value = state.result;
    skill.value = state.focus;

    function updateCount() {
      $('length').textContent = Array.from(draft.value).length + '자';
      copy.disabled = !draft.value.trim();
      revert.hidden = draft.value === original;
      status.textContent = '';
    }
    function renderText() {
      const custom = state.custom;
      const parody = state.tone === 'meme';
      $('realTone').setAttribute('aria-pressed', String(!parody));
      $('memeTone').setAttribute('aria-pressed', String(parody));
      $('advice').textContent = parody ? '웃음을 위한 풍자 문장이에요. 실제 지원서에는 쓰지 마세요.' :
        custom && !job.value.trim() ? '경험명부터 적어 보세요. 입력한 내용은 이 탭에서만 사용해요.' :
        '예시를 직접 고쳐 보세요. 실제로 한 행동과 확인한 결과만 남기세요.';
      original = suggest();
      key = JSON.stringify([custom ? [state.job,state.action,state.result] : state.index, state.tone, state.focus]);
      draft.value = drafts.get(key) ?? original;
      updateCount();
    }
    function renderSource() {
      $('sampleInputs').hidden = state.custom;
      $('customInputs').hidden = !state.custom;
      $('changeSource').textContent = state.custom ? '예시 목록' : '직접 입력';
      $('sourceLabel').htmlFor = state.custom ? 'myJob' : 'experience';
      random.textContent = state.custom ? (fields.some(field => field.value) ? '입력 초기화' : '예시 채우기') : '다른 예시';
      sample.value = state.index;
      $('experienceImage').src = window.graphic('icons/' + bank[state.index].icon);
      renderText();
    }
    function readInputs() {
      state.job = job.value;
      state.action = action.value;
      state.result = result.value;
      random.textContent = fields.some(field => field.value) ? '입력 초기화' : '예시 채우기';
      renderText();
    }
    function toggleTone(tone) {
      state.tone = tone;
      renderText();
    }

    sample.onchange = () => { state.index = sample.selectedIndex; renderSource(); };
    skill.onchange = () => { state.focus = skill.value; renderText(); };
    $('realTone').onclick = () => toggleTone('real');
    $('memeTone').onclick = () => toggleTone('meme');
    $('changeSource').onclick = () => {
      state.custom = !state.custom;
      renderSource();
      (state.custom ? job : sample).focus();
    };
    fields.forEach(field => field.oninput = readInputs);
    draft.oninput = () => {
      if (draft.value === original) drafts.delete(key);
      else drafts.set(key, draft.value);
      updateCount();
    };
    revert.onclick = () => {
      drafts.delete(key);
      renderText();
      draft.focus();
    };
    random.onclick = () => {
      if (state.custom) {
        const fill = !fields.some(field => field.value);
        job.value = fill ? '카페 아르바이트' : '';
        action.value = fill ? '음료를 건네기 전 주문표와 컵의 표시를 대조' : '';
        result.value = fill ? '우유 종류가 잘못된 주문을 손님께 드리기 전에 발견했다' : '';
        readInputs();
        if (!fill) job.focus();
      } else {
        state.index = (state.index + 1 + Math.floor(Math.random() * (bank.length-1))) % bank.length;
        renderSource();
      }
    };
    copy.onclick = async () => {
      if (!draft.value.trim()) return;
      try {
        await navigator.clipboard.writeText(draft.value);
        status.textContent = '멘트를 복사했어요!';
      } catch {
        draft.focus();
        draft.select();
        draft.setSelectionRange(0,draft.value.length);
        status.textContent = '선택된 문장을 길게 누르거나 Ctrl+C로 복사하세요.';
      }
    };
    if (back) {
      const link = $('returnToList');
      link.hidden = false;
      link.textContent = source === 'review' ? '내 자소서로 돌아가기' : '직함 도감으로 돌아가기';
      link.onclick = back;
    }
    renderSource();
  };
})();
