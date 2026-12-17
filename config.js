/* AI 연결 설정 — AI와 관련된 설정은 이 파일 한 곳에만 둡니다.
 *
 * 지금은 '연결 안 함'(enabled: false)이라서 앱은 규칙 추천만 보여 줍니다.
 * AI를 연결하려면 아래 enabled를 true로 바꾸고 endpoint에 중계 서버 주소를 넣으세요.
 *
 * ⚠️ API 키는 이 파일(브라우저에 그대로 내려가는 파일)에 절대 넣지 마세요.
 *    키는 중계 서버(endpoint 뒤쪽)에만 보관합니다. 구조는 docs/AI연결구조.md를 보세요.
 *
 * 이 파일은 GitHub에 올라가는 공개 파일입니다 (앱이 이 파일을 읽어야 해서 .gitignore에 넣지 않습니다).
 * 내 컴퓨터에서만 다른 값을 쓰고 싶으면 config.local.js를 만들어 아래처럼 덮어쓰세요.
 * config.local.js는 .gitignore에 들어 있어서 GitHub에 올라가지 않습니다.
 *     Object.assign(window.AI_CONFIG, { enabled: true, endpoint: 'http://localhost:8787/recommend' });
 */
window.AI_CONFIG = {
  /* 연결 스위치. false면 AI를 부르지 않고 규칙 추천만 보여 줍니다. */
  enabled: false,

  /* 중계 서버 주소. 예: 'https://내-서버.example.com/recommend'  (POST, JSON) */
  endpoint: '',

  /* 중계 서버에 알려 줄 모델 이름. 비워 두면 서버 기본값을 씁니다. */
  model: '',

  /* 이 시간(밀리초) 안에 답이 없으면 규칙 추천으로 대신합니다. */
  timeoutMs: 15000,

  /* 고정 지시(시스템 프롬프트) 파일 위치. 말투와 규칙은 이 파일만 고치면 됩니다. */
  systemPromptPath: 'prompts/system-prompt.md',

  /* AI에게 고르게 할 오름 수 */
  pickCount: 3
};
