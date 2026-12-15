/**
 * 설문지 Markdown 을 읽어 { title, description, questions[] } 로 바꿉니다.
 *
 * 인식하는 형식 (docs/설문지.md 와 같은 형식)
 *   # 설문 제목                      → 폼 제목
 *   제목 아래 첫 번째 일반 문장       → 폼 설명
 *   **Q1. 질문 내용**                → 질문 제목
 *   - [ ] 보기                       → 보기 (있으면 객관식, 제목에 '복수'가 있으면 체크박스)
 *   보기가 없는 질문                  → 주관식(장문형)
 * 보기가 있는 질문은 필수, 주관식은 선택 응답으로 입력합니다.
 */
function parseSurveyMarkdown(text) {
  const lines = String(text).replace(/^﻿/, '').split(/\r?\n/).map((l) => l.trim());
  const result = { title: '', description: '', questions: [] };
  let current = null;

  const questionRe = /^\*\*\s*(Q\s*\d+\s*[.)].*?)\s*\*\*$/i;
  const optionRe = /^[-*]\s*\[[ xX]?\]\s*(.+)$/;

  for (const line of lines) {
    if (!line) continue;

    if (!result.title && /^#\s+/.test(line)) {
      result.title = line.replace(/^#\s+/, '').trim();
      continue;
    }

    const q = line.match(questionRe);
    if (q) {
      current = { title: q[1].replace(/\s+/g, ' ').trim(), options: [] };
      result.questions.push(current);
      continue;
    }

    const o = line.match(optionRe);
    if (o && current) {
      current.options.push(o[1].trim());
      continue;
    }

    // 첫 질문이 나오기 전의 첫 일반 문장 = 폼 설명
    if (!current && !result.description && result.title && !/^(#|-|\*|>|---|\d+\.)/.test(line)) {
      result.description = line;
    }
  }

  result.questions = result.questions.map((q) => {
    const hasOptions = q.options.length > 0;
    const multi = /복수/.test(q.title);
    return {
      title: q.title,
      options: q.options,
      type: !hasOptions ? 'paragraph' : multi ? 'checkbox' : 'choice',
      required: hasOptions
    };
  });
  return result;
}

if (typeof module !== 'undefined') module.exports = { parseSurveyMarkdown };
