/**
 * 제주 여행자 불편 사항 설문 - 구글폼 자동 생성 스크립트
 * (docs/설문지.md 의 10문항과 동일)
 *
 * 사용법
 *  1) https://script.google.com 에서 [새 프로젝트]를 만듭니다. (구글폼을 만들 계정으로 로그인)
 *  2) 기본으로 들어 있는 코드를 지우고 이 파일 내용을 붙여 넣습니다.
 *  3) 위쪽 함수 선택 칸에서 createJejuSurveyForm 을 고르고 [실행]을 누릅니다.
 *  4) 처음 한 번 권한 승인 창이 뜹니다. 승인하면 폼이 만들어지고, 하단 [실행 로그]에 주소가 나옵니다.
 *
 * 주의: 실행할 때마다 새 폼이 하나씩 더 만들어집니다. 중복으로 만들고 싶지 않다면 한 번만 실행하세요.
 */

// 응답을 모아 볼 구글 시트를 함께 만들지 여부 (true면 시트 권한 승인도 함께 요청됩니다)
const CREATE_RESPONSE_SHEET = true;

const FORM_TITLE = '제주 여행자 불편 사항 설문';
const FORM_DESCRIPTION =
  '제주 여행 중 겪는 불편을 알아보기 위한 설문입니다. ' +
  '모든 응답은 앱 기획 목적으로만 사용되며, 소요 시간은 약 3분입니다.';
const CONFIRMATION_MESSAGE =
  '소중한 의견 감사합니다! 남겨 주신 불편 사항을 꼼꼼히 반영하겠습니다. 즐거운 제주 여행 되세요.';

// type: 'choice'(하나 선택) | 'checkbox'(복수 선택) | 'paragraph'(주관식)
const QUESTIONS = [
  { type: 'choice', required: true,
    title: 'Q1. 연령대를 선택해 주세요.',
    options: ['10대', '20대', '30대', '40대', '50대', '60대 이상'] },

  { type: 'choice', required: true,
    title: 'Q2. 거주지는 어디인가요?',
    options: ['수도권 (서울·경기·인천)', '수도권 외 국내 지역', '해외'] },

  { type: 'choice', required: true,
    title: 'Q3. 이번 제주 여행의 동행 형태는 어떻게 되나요?',
    options: ['혼자', '연인·부부', '아이를 동반한 가족', '부모님 등 어르신을 동반한 가족', '친구·동료'] },

  { type: 'choice', required: true,
    title: 'Q4. 제주에서 주로 이용한 이동 수단은 무엇인가요?',
    options: ['렌터카', '자가용 (배편·차량 선적)', '버스·택시 등 대중교통', '자전거·도보', '기타'] },

  { type: 'checkbox', required: true,
    title: 'Q5. 여행 중 불편을 느낀 부분을 모두 골라 주세요.',
    help: '복수 선택 가능합니다.',
    options: [
      '대중교통 노선·배차 정보 부족',
      '렌터카·주차 문제',
      '맛집·카페 정보 신뢰 부족 (광고성 후기 등)',
      '숙소 정보와 실제 상태 차이',
      '날씨 변화에 따른 일정 변경',
      '관광지 혼잡·대기 시간',
      '언어·결제 등 의사소통 문제',
      '특별히 불편한 점 없음'
    ] },

  { type: 'checkbox', required: true,
    title: 'Q6. 여행 정보를 주로 어디에서 얻나요?',
    help: '복수 선택 가능합니다.',
    options: [
      '포털 검색 (네이버, 구글 등)',
      '지도 앱 (네이버지도, 카카오맵 등)',
      'SNS (인스타그램, 유튜브 등)',
      '여행 커뮤니티·블로그',
      '지인 추천',
      '공식 관광 안내 (제주관광공사 등)'
    ] },

  { type: 'choice', required: true,
    title: 'Q7. 여행 일정을 짜는 과정은 얼마나 불편했나요?',
    options: ['매우 편했다', '편했다', '보통이다', '불편했다', '매우 불편했다'] },

  { type: 'choice', required: true,
    title: 'Q8. 현지에서 예상과 다른 상황이 생겼을 때(휴무, 날씨, 만석 등) 가장 큰 문제는 무엇이었나요?',
    options: [
      '대안 장소를 빨리 찾기 어렵다',
      '이동 경로를 다시 짜기 어렵다',
      '예약 변경·취소가 번거롭다',
      '실시간 정보를 확인하기 어렵다',
      '이런 경험이 없다'
    ] },

  { type: 'checkbox', required: true, max: 3,
    title: 'Q9. 제주 여행 앱이 있다면 가장 필요한 기능을 골라 주세요.',
    help: '최대 3개까지 선택할 수 있습니다.',
    options: [
      '실시간 대중교통·택시 안내',
      '날씨에 따른 일정 자동 추천',
      '검증된 맛집·카페 후기',
      '오름·자연 명소의 혼잡도 안내',
      '주차장 위치와 빈자리 정보',
      '외국어·결제 지원',
      '휴무일·영업시간 실시간 확인'
    ] },

  { type: 'paragraph', required: false,
    title: 'Q10. 제주 여행 중 가장 불편했던 경험과, 그때 어떤 도움이 있었으면 했는지 자유롭게 적어 주세요.',
    help: '선택 사항입니다. 비워 두고 제출해도 됩니다.' }
];

function createJejuSurveyForm() {
  const form = FormApp.create(FORM_TITLE);
  form.setDescription(FORM_DESCRIPTION);
  form.setConfirmationMessage(CONFIRMATION_MESSAGE);
  form.setProgressBar(true);            // 진행률 표시
  form.setShowLinkToRespondAgain(false); // 제출 후 '다른 응답 제출' 링크 숨김
  form.setCollectEmail(false);          // 이메일 수집 안 함

  QUESTIONS.forEach(function (q) {
    let item;

    if (q.type === 'choice') {
      item = form.addMultipleChoiceItem();
      item.setChoiceValues(q.options);
    } else if (q.type === 'checkbox') {
      item = form.addCheckboxItem();
      item.setChoiceValues(q.options);
      if (q.max) {
        // 구글폼 자체 기능으로 선택 개수를 제한합니다.
        item.setValidation(
          FormApp.createCheckboxValidation()
            .setHelpText('최대 ' + q.max + '개까지만 선택할 수 있습니다.')
            .requireSelectAtMost(q.max)
            .build()
        );
      }
    } else if (q.type === 'paragraph') {
      item = form.addParagraphTextItem();
    } else {
      throw new Error('알 수 없는 문항 유형: ' + q.type);
    }

    item.setTitle(q.title);
    if (q.help) item.setHelpText(q.help);
    item.setRequired(q.required);
  });

  if (CREATE_RESPONSE_SHEET) {
    const ss = SpreadsheetApp.create(FORM_TITLE + ' (응답)');
    form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
    Logger.log('응답 시트: ' + ss.getUrl());
  }

  Logger.log('문항 수: ' + QUESTIONS.length);
  Logger.log('편집 주소: ' + form.getEditUrl());
  Logger.log('응답자 주소: ' + form.getPublishedUrl());
  Logger.log('※ 응답자 주소는 폼 화면 오른쪽 위 [게시]를 눌러야 다른 사람이 열 수 있습니다.');
}
