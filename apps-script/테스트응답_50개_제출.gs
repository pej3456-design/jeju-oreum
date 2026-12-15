/**
 * 제주 여행자 불편 사항 설문 — 시험용 응답 50개를 구글폼에 자동 제출합니다.
 *
 * 사용법
 *  1) 구글폼 편집 화면 ⋮ 메뉴 → Apps Script 를 열고 이 코드를 붙여 넣습니다.
 *     (폼에 연결되지 않은 프로젝트에서 쓰려면 아래 FORM_ID 를 폼 주소의 d/ 와 /edit 사이 값으로 바꿔 둡니다.)
 *  2) 먼저 "미리보기" 를 실행해 로그에서 응답 예시를 확인합니다. (제출하지 않음)
 *  3) "응답50개_제출" 을 실행합니다. 처음에는 권한 허용 창이 뜹니다.
 *
 * 주의
 *  - 이 응답들은 사람이 낸 것이 아닌 가짜(시험용) 데이터입니다. 폼에 연결된 응답 시트에도 그대로 쌓이므로,
 *    실제 설문을 받기 전에 응답 지우기(폼 → 응답 → ⋮ → 모든 응답 삭제, 시트의 행 삭제)를 해 주세요.
 *  - 같은 프로젝트에서 두 번 제출되지 않도록 한 번 제출하면 표시를 남깁니다. 다시 하려면 "제출표시_지우기" 를 먼저 실행하세요.
 *  - 질문의 보기 개수·순서를 바꿨다면 아래 EXPECTED 와 맞는지 먼저 확인해 멈춥니다.
 */

const FORM_ID = ''; // 비워 두면 이 스크립트가 연결된 폼을 씁니다.
const TOTAL = 50;
const SEED = 20260713;

// 질문 순서별 보기 개수 (0이면 주관식)
const EXPECTED = [6, 3, 5, 5, 8, 6, 5, 5, 7, 0];

// ─────────────────────────────────────────────
// 여행자 유형별 성향. 숫자는 각 질문 보기의 번호(0부터)입니다.
//  Q1 연령 0:10대 1:20대 2:30대 3:40대 4:50대 5:60대+
//  Q2 거주 0:수도권 1:수도권 외 2:해외
//  Q3 동행 0:혼자 1:연인·부부 2:아이 동반 3:부모님 등 동반 4:친구·동료
//  Q4 이동 0:렌터카 1:자가용 2:대중교통 3:자전거·도보 4:기타
//  Q5 불편 0:대중교통 정보 1:렌터카·주차 2:맛집 정보 3:숙소 정보 4:날씨 5:혼잡 6:의사소통 7:없음
//  Q6 정보 0:포털 1:지도앱 2:SNS 3:커뮤니티·블로그 4:지인 5:공식 안내
//  Q7 일정 0:매우 편함 … 4:매우 불편
//  Q8 변수 0:대안 장소 1:경로 재설계 2:예약 변경 3:실시간 정보 4:경험 없음
//  Q9 기능 0:대중교통 1:날씨 일정 2:검증 후기 3:혼잡도 4:주차 5:외국어·결제 6:휴무·영업시간
// ─────────────────────────────────────────────
const ARCHETYPES = [
  {
    key: '20대 커플', count: 10,
    age: [[1, 8], [2, 2]], home: [[0, 7], [1, 3]], company: [[1, 1]],
    move: [[0, 8], [2, 2]],
    q5: { pool: [1, 2, 5, 4, 3], min: 2, max: 3, none: 0.05 },
    q6: { pool: [2, 1, 0, 3], min: 2, max: 3 },
    q7: [[1, 1], [2, 4], [3, 4], [4, 1]],
    q8: [[0, 3], [3, 3], [2, 2], [1, 1], [4, 1]],
    q9: { pool: [2, 3, 1, 6, 4], min: 2, max: 3 },
    comments: [
      '인스타에서 본 카페에 갔는데 사진과 너무 달랐고 웨이팅만 1시간이었어요. 실제 방문자 후기가 믿을 만하게 모여 있으면 좋겠어요.',
      '렌터카 반납 시간에 쫓겨서 일몰 보러 가는 길이 너무 막혔습니다. 시간대별 혼잡도를 알려 주면 좋겠어요.',
      '비가 와서 계획한 오름을 못 갔는데 대신 갈 만한 실내 장소를 바로 찾기 어려웠어요.',
      '예쁜 식당이 많다고 해서 갔더니 브레이크타임이라 헛걸음했어요. 영업시간이 실시간으로 확인됐으면 합니다.',
      '숙소 사진이랑 실제 방 상태가 달라서 실망했어요. 광고 말고 진짜 후기를 한눈에 보고 싶어요.',
      '',
      '관광지 주차장이 만차라 한참 돌았습니다. 빈 주차 자리를 알려 주는 기능이 제일 필요해요.',
      '여러 앱을 왔다 갔다 하며 일정을 짜느라 지쳤어요. 한 곳에서 동선까지 짜 주면 좋겠습니다.',
      '맛집 검색하면 광고글뿐이라 믿기 어려웠어요. 현지인 추천 기준으로 걸러 주면 좋겠어요.',
      '일출 보러 새벽에 갔는데 사람이 너무 많아서 제대로 못 봤어요. 미리 혼잡도를 알았다면 다른 곳을 갔을 거예요.'
    ]
  },
  {
    key: '아이 동반 가족', count: 10,
    age: [[2, 4], [3, 6]], home: [[0, 7], [1, 3]], company: [[2, 1]],
    move: [[0, 7], [1, 3]],
    q5: { pool: [1, 5, 4, 3, 2], min: 2, max: 4, none: 0.0 },
    q6: { pool: [0, 1, 3, 4], min: 2, max: 3 },
    q7: [[2, 2], [3, 5], [4, 3]],
    q8: [[2, 3], [0, 3], [1, 2], [3, 2]],
    q9: { pool: [4, 1, 6, 3, 2], min: 2, max: 3 },
    comments: [
      '비가 오는 날 아이와 갈 수 있는 실내 장소를 찾는 데 시간이 오래 걸렸어요. 날씨에 맞춰 일정을 바꿔 주면 좋겠어요.',
      '아이가 낮잠 잘 시간에 이동이 길어져서 힘들었어요. 이동 시간을 고려한 일정 추천이 있었으면 합니다.',
      '유모차 이동이 가능한 곳인지 알 수 없었어요. 아이 동반 정보가 따로 정리되어 있으면 좋겠어요.',
      '인기 식당은 대기가 길어서 아이들이 지쳤어요. 대기 시간 알림이 있으면 좋겠습니다.',
      '',
      '관광지마다 주차 전쟁이었습니다. 주차장 위치와 빈자리를 알려 주는 기능이 꼭 필요해요.',
      '월요일에 휴무인 곳이 많은 줄 몰라서 두 번이나 헛걸음했어요.',
      '숙소 정보가 실제와 달라 아이 침대가 없었어요. 검증된 후기가 있으면 좋겠어요.',
      '차 안에서 아이를 달래며 다음 장소를 검색하는 게 힘들었어요. 간단하게 추천해 주는 기능이 있으면 좋겠어요.',
      '날씨가 갑자기 바뀌어 일정이 통째로 엉켰어요. 대안 코스를 바로 보여 주면 좋겠습니다.'
    ]
  },
  {
    key: '혼자 여행', count: 9,
    age: [[1, 3], [2, 4], [3, 2]], home: [[0, 6], [1, 4]], company: [[0, 1]],
    move: [[2, 5], [3, 2], [0, 2]],
    q5: { pool: [0, 2, 4, 5, 3], min: 1, max: 3, none: 0.1 },
    q6: { pool: [1, 3, 2, 0], min: 2, max: 3 },
    q7: [[1, 1], [2, 3], [3, 4], [4, 1]],
    q8: [[3, 3], [1, 3], [0, 2], [4, 2]],
    q9: { pool: [0, 2, 1, 6, 3], min: 2, max: 3 },
    comments: [
      '버스 배차 간격이 너무 길고 실시간 도착 정보가 맞지 않아서 한참 기다렸어요.',
      '혼밥하기 편한 식당을 찾기 어려웠어요. 1인 가능 여부가 표시되면 좋겠습니다.',
      '버스로 이동하려니 환승 정보가 복잡해서 포기하고 택시를 탔어요. 노선 안내가 더 쉬웠으면 해요.',
      '',
      '자전거로 해안도로를 달렸는데 중간에 쉴 곳과 수리점 정보를 알기 어려웠어요.',
      '오름 입구까지 가는 대중교통이 없어서 일정이 크게 바뀌었습니다.',
      '검색할 때마다 광고성 후기가 많아서 어디가 진짜 괜찮은지 판단하기 힘들었어요.',
      '게스트하우스 위치 설명이 부정확해서 밤에 한참 헤맸어요.',
      '날씨가 급변해서 오름 등반을 접었는데, 당일 대체할 만한 코스를 알려 주면 좋겠어요.'
    ]
  },
  {
    key: '외국인 여행자', count: 7,
    age: [[1, 4], [2, 3]], home: [[2, 1]], company: [[0, 2], [1, 2], [4, 3]],
    move: [[2, 3], [0, 3], [3, 1]],
    q5: { pool: [6, 0, 2, 3, 1], min: 2, max: 3, none: 0.0, must: 6 },
    q6: { pool: [0, 2, 1, 3], min: 2, max: 3 },
    q7: [[3, 4], [4, 3]],
    q8: [[3, 3], [0, 2], [2, 2]],
    q9: { pool: [5, 0, 2, 6], min: 2, max: 3, must: 5 },
    comments: [
      'Most bus information is only in Korean and I could not pay with my foreign card at some places. English support would help a lot.',
      'It was hard to find restaurants that have English menus. Please show which places are foreigner-friendly.',
      '택시를 부르려는데 영어가 안 통해서 힘들었어요. 외국어 호출 기능이 있으면 좋겠습니다.',
      'Google Maps was not accurate for buses in Jeju and I waited a long time. Real-time bus info in English please.',
      'I did not know many places close on certain days, so I walked there for nothing.',
      '',
      'Signs at the oreum were only in Korean. A short guide in English for trails and weather warnings would be great.'
    ]
  },
  {
    key: '부모님 동반 가족', count: 8,
    age: [[3, 3], [4, 4], [5, 1]], home: [[0, 6], [1, 4]], company: [[3, 1]],
    move: [[0, 6], [1, 4]],
    q5: { pool: [1, 5, 3, 4, 2], min: 2, max: 3, none: 0.1 },
    q6: { pool: [4, 0, 5, 3], min: 1, max: 3 },
    q7: [[2, 2], [3, 4], [4, 2]],
    q8: [[2, 3], [0, 3], [1, 2], [4, 1]],
    q9: { pool: [4, 6, 3, 2], min: 2, max: 3 },
    comments: [
      '부모님이 오래 걷기 힘드셔서 입구 가까이 주차할 수 있는 곳을 찾느라 애먹었어요.',
      '식당 대기가 길어서 부모님이 많이 힘들어하셨어요. 대기 인원을 미리 알 수 있으면 좋겠습니다.',
      '',
      '관광지 정보가 앱마다 달라서 믿기 어려웠어요. 공식 정보를 중심으로 정리되어 있으면 좋겠어요.',
      '휴무일을 몰라서 예약했던 식당이 쉬는 날이었어요. 영업 정보가 정확했으면 합니다.',
      '숙소가 사진보다 낡았고 계단이 많아 어르신이 이용하기 불편했어요.',
      '비가 와서 오름 일정을 바꿔야 했는데, 어르신과 갈 만한 곳을 추천받기 어려웠습니다.',
      '화장실과 쉼터 위치가 지도에 잘 표시되면 좋겠어요.'
    ]
  },
  {
    key: '친구·동료 여행', count: 6,
    age: [[1, 2], [2, 3], [3, 1]], home: [[0, 5], [1, 1]], company: [[4, 1]],
    move: [[0, 6]],
    q5: { pool: [1, 2, 5, 4, 3], min: 2, max: 3, none: 0.1 },
    q6: { pool: [2, 0, 1, 3], min: 2, max: 3 },
    q7: [[1, 1], [2, 3], [3, 2]],
    q8: [[0, 2], [2, 2], [3, 2], [4, 1]],
    q9: { pool: [2, 3, 6, 4, 1], min: 2, max: 3 },
    comments: [
      '여럿이 움직이다 보니 단체로 앉을 수 있는 식당을 찾기 어려웠어요.',
      '',
      '운전자가 계속 한 명이라 힘들었어요. 대리운전이나 택시 연계 정보가 있으면 좋겠습니다.',
      '맛집 후기가 너무 광고 같아서 믿고 갔다가 실망했어요.',
      '인기 장소의 혼잡 시간대를 알려 주면 일정 짜기 훨씬 쉬울 것 같아요.',
      '예약이 필요한 곳을 미리 몰라서 현장에서 못 들어간 곳이 있었어요.'
    ]
  }
];

// ─────────────────────────────────────────────
// 난수·선택 도우미 (같은 SEED 면 항상 같은 응답이 만들어집니다)
// ─────────────────────────────────────────────
function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function weighted(rng, pairs) {
  const total = pairs.reduce((n, p) => n + p[1], 0);
  let r = rng() * total;
  for (const p of pairs) {
    r -= p[1];
    if (r < 0) return p[0];
  }
  return pairs[pairs.length - 1][0];
}

function pickSome(rng, spec) {
  if (spec.none && rng() < spec.none) return [7];
  const n = spec.min + Math.floor(rng() * (spec.max - spec.min + 1));
  const pool = spec.pool.slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const out = pool.slice(0, n);
  if (spec.must !== undefined && out.indexOf(spec.must) < 0) out[out.length - 1] = spec.must;
  return out.sort((x, y) => x - y);
}

function shuffled(rng, arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildPersonas() {
  const rng = makeRng(SEED);
  const list = [];
  ARCHETYPES.forEach(function (t) {
    const comments = shuffled(rng, t.comments);
    for (let i = 0; i < t.count; i++) {
      const q5 = pickSome(rng, t.q5);
      const q9 = pickSome(rng, t.q9);
      list.push({
        type: t.key,
        a: [
          weighted(rng, t.age),
          weighted(rng, t.home),
          weighted(rng, t.company),
          weighted(rng, t.move),
          q5,
          pickSome(rng, t.q6),
          weighted(rng, t.q7),
          weighted(rng, t.q8),
          q9,
          comments[i % comments.length]
        ]
      });
    }
  });
  if (list.length !== TOTAL) throw new Error('응답 수가 ' + TOTAL + '개가 아닙니다: ' + list.length);
  return shuffled(rng, list); // 유형이 섞여서 들어가도록
}

// ─────────────────────────────────────────────
// 폼 확인·제출
// ─────────────────────────────────────────────
function openForm_() {
  return FORM_ID ? FormApp.openById(FORM_ID) : FormApp.getActiveForm();
}

function questionItems_(form) {
  const items = form.getItems().filter(function (it) {
    const t = it.getType();
    return t === FormApp.ItemType.MULTIPLE_CHOICE || t === FormApp.ItemType.CHECKBOX ||
           t === FormApp.ItemType.PARAGRAPH_TEXT || t === FormApp.ItemType.TEXT;
  });
  if (items.length !== EXPECTED.length) {
    throw new Error('질문이 ' + items.length + '개입니다. 이 스크립트는 ' + EXPECTED.length + '개 질문용입니다.');
  }
  items.forEach(function (it, i) {
    let n = 0;
    if (it.getType() === FormApp.ItemType.MULTIPLE_CHOICE) n = it.asMultipleChoiceItem().getChoices().length;
    if (it.getType() === FormApp.ItemType.CHECKBOX) n = it.asCheckboxItem().getChoices().length;
    if (n !== EXPECTED[i]) {
      throw new Error('질문 ' + (i + 1) + '번의 보기가 ' + n + '개입니다. (예상 ' + EXPECTED[i] + '개) 보기를 바꿨다면 스크립트도 맞춰 주세요.');
    }
  });
  return items;
}

function choiceValues_(item, picks) {
  const choices = item.getType() === FormApp.ItemType.CHECKBOX
    ? item.asCheckboxItem().getChoices()
    : item.asMultipleChoiceItem().getChoices();
  return picks.map(function (p) { return choices[p].getValue(); });
}

function itemResponse_(item, answer) {
  const type = item.getType();
  if (type === FormApp.ItemType.MULTIPLE_CHOICE) {
    return item.asMultipleChoiceItem().createResponse(choiceValues_(item, [answer])[0]);
  }
  if (type === FormApp.ItemType.CHECKBOX) {
    return item.asCheckboxItem().createResponse(choiceValues_(item, answer));
  }
  if (!answer) return null; // 주관식을 비워 둔 응답
  return type === FormApp.ItemType.PARAGRAPH_TEXT
    ? item.asParagraphTextItem().createResponse(answer)
    : item.asTextItem().createResponse(answer);
}

/** 제출하지 않고 만들어질 응답을 로그로만 확인합니다. */
function 미리보기() {
  const form = openForm_();
  const items = questionItems_(form);
  const personas = buildPersonas();
  const count = {};
  personas.forEach(function (p) { count[p.type] = (count[p.type] || 0) + 1; });
  Logger.log('유형별 인원: ' + JSON.stringify(count));
  personas.slice(0, 5).forEach(function (p, n) {
    const line = p.a.map(function (ans, i) {
      if (i === 9) return '“' + (ans || '(무응답)') + '”';
      const vals = choiceValues_(items[i], Array.isArray(ans) ? ans : [ans]);
      return vals.join(' + ');
    });
    Logger.log('[' + (n + 1) + '] ' + p.type + '\n  ' + line.join('\n  '));
  });
  Logger.log('폼 이름: ' + form.getTitle() + ' / 응답 받는 중: ' + form.isAcceptingResponses() + ' / 현재 응답 수: ' + form.getResponses().length);
}

function 응답50개_제출() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('seeded')) {
    throw new Error('이미 한 번 제출했습니다. 다시 하려면 "제출표시_지우기" 를 먼저 실행하세요.');
  }
  const form = openForm_();
  if (!form.isAcceptingResponses()) throw new Error('이 폼은 지금 응답을 받지 않는 상태입니다.');
  const items = questionItems_(form);
  const personas = buildPersonas();
  const before = form.getResponses().length;

  let done = 0;
  try {
    personas.forEach(function (p) {
      const response = form.createResponse();
      p.a.forEach(function (ans, i) {
        const ir = itemResponse_(items[i], ans);
        if (ir) response.withItemResponse(ir);
      });
      response.submit();
      done++;
      Utilities.sleep(250);
    });
  } finally {
    if (done > 0) props.setProperty('seeded', String(done));
    Logger.log('제출 완료: ' + done + ' / ' + TOTAL + ' (이전 응답 ' + before + '개)');
  }
}

function 제출표시_지우기() {
  PropertiesService.getScriptProperties().deleteProperty('seeded');
  Logger.log('제출 표시를 지웠습니다.');
}
