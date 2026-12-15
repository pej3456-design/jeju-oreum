/**
 * 구글폼 편집 화면(docs.google.com/forms/d/.../edit)에 설문 내용을 자동으로 입력하는 스크립트.
 * popup.js 가 chrome.scripting.executeScript 로 이 파일을 넣은 뒤 메시지를 보냅니다.
 *
 * 구글폼 화면은 공식 API 없이 화면 요소(DOM)를 직접 조작하므로,
 * 구글이 화면 구조를 바꾸면 동작하지 않을 수 있습니다. (그때는 아래 SEL 값을 고치면 됩니다.)
 */
(function () {
  if (window.__jejuFormFillerLoaded) return;
  window.__jejuFormFillerLoaded = true;

  const SEL = {
    editable: '[role="textbox"][contenteditable="true"]', // 폼 제목 / 설명 / 질문 제목
    card: '[data-item-id]',
    typeBox: '[role="listbox"][aria-label="질문 유형"]',
    optionInput: 'input[aria-label="옵션 값"]',
    addOptionInput: 'input[aria-label="옵션 추가"]',
    requiredBox: '[role="checkbox"][aria-label="필수"]',
    addQuestion: '[role="button"][aria-label="질문 추가"]'
  };

  const TYPE_LABEL = { choice: '객관식 질문', checkbox: '체크박스', paragraph: '장문형' };

  let cancelled = false;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function waitFor(fn, timeout = 4000, step = 60) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const v = fn();
      if (v) return v;
      await sleep(step);
    }
    return null;
  }

  function realClick(el) {
    const r = el.getBoundingClientRect();
    const base = { bubbles: true, cancelable: true, view: window, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach((t) => {
      const Ctor = t.startsWith('pointer') ? PointerEvent : MouseEvent;
      el.dispatchEvent(new Ctor(t, base));
    });
  }

  // 입력칸의 내용을 통째로 바꿉니다. (실제 타이핑과 같은 입력 이벤트를 만들기 위해 execCommand 사용)
  // 포커스를 준 직후에는 구글폼이 입력칸을 다시 그리면서 값을 되돌릴 수 있어, 잠깐 기다린 뒤 입력합니다.
  async function setText(el, text) {
    el.scrollIntoView({ block: 'center' });
    el.focus();
    await sleep(150);
    if (el.select) el.select();
    else document.execCommand('selectAll', false, null);
    document.execCommand('insertText', false, text);
  }

  // 질문 칸 목록. 질문 전체를 감싸는 바깥 칸도 같은 속성을 가져서, 안쪽에 다른 칸이 없는 것만 고릅니다.
  const cards = () =>
    [...document.querySelectorAll(SEL.card)].filter((c) => c.querySelector(SEL.typeBox) && !c.querySelector(SEL.card));
  const cardTitle = (card) => card.querySelector(SEL.editable);

  // 질문 유형을 바꾸면 구글폼이 그 질문 칸을 통째로 다시 그릴 때가 있습니다.
  // 그러면 손에 쥐고 있던 칸은 화면에서 떨어져 나가므로, 같은 질문 번호(data-item-id)로 새 칸을 다시 찾습니다.
  function liveCard(card) {
    if (card.isConnected) return card;
    const id = card.getAttribute('data-item-id');
    return cards().find((c) => c.getAttribute('data-item-id') === id) || card;
  }

  // 폼 제목·설명 칸에 글을 넣습니다. 새 폼은 처음 저장할 때 위쪽(제목·설명)을 다시 그려서
  // 방금 넣은 글이 지워질 수 있으므로, 실제로 들어갔는지 확인하며 최대 4번까지 다시 넣습니다.
  const squash = (s) => String(s).replace(/\s+/g, '');
  async function setHeaderText(index, text) {
    const box = () => [...document.querySelectorAll(SEL.editable)].filter((b) => !b.closest(SEL.card))[index];
    for (let attempt = 0; attempt < 4; attempt++) {
      if (!box()) return false;
      if (squash(box().textContent) === squash(text)) return true;
      await setText(box(), text);
      await sleep(1000);
    }
    return !!box() && squash(box().textContent) === squash(text);
  }

  // ── 화면 위에 진행 상황 표시 ─────────────────────────
  let badge = null;
  function showBadge(text, done, keep) {
    if (!badge) {
      badge = document.createElement('div');
      badge.style.cssText =
        'position:fixed;right:16px;bottom:16px;z-index:2147483647;background:#0f6f7a;color:#fff;' +
        'padding:12px 16px;border-radius:12px;font:600 14px/1.4 system-ui,"Malgun Gothic",sans-serif;' +
        'box-shadow:0 6px 20px rgba(0,0,0,.25);display:flex;gap:12px;align-items:center';
      const msg = document.createElement('span');
      msg.id = '__jejuMsg';
      const cancel = document.createElement('button');
      cancel.textContent = '중단';
      cancel.style.cssText = 'border:0;border-radius:8px;padding:4px 10px;font:inherit;cursor:pointer';
      cancel.onclick = () => { cancelled = true; };
      cancel.id = '__jejuCancel';
      badge.append(msg, cancel);
      document.body.appendChild(badge);
    }
    badge.querySelector('#__jejuMsg').textContent = text;
    const btn = badge.querySelector('#__jejuCancel');
    if (done) {
      const finished = badge;
      badge = null;
      if (keep) {
        // 오류 표시는 직접 닫을 때까지 남겨 둡니다.
        btn.textContent = '닫기';
        btn.onclick = () => finished.remove();
      } else {
        btn.style.display = 'none';
        setTimeout(() => finished.remove(), 8000);
      }
    }
  }

  // ── 질문 한 개 입력 ───────────────────────────────
  // 구글폼은 "지금 선택된 질문" 바로 아래에 새 질문을 끼워 넣습니다.
  // 그래서 새로 생긴 칸은 "맨 마지막 칸"이 아니라, 추가 전에 없던 칸으로 찾습니다.
  async function addQuestionCard() {
    const known = new Set(cards());
    const btn = document.querySelector(SEL.addQuestion);
    if (!btn) throw new Error('"질문 추가" 버튼을 찾지 못했습니다. 구글폼 편집 화면이 맞는지 확인하세요.');
    realClick(btn);
    const card = await waitFor(() => cards().find((c) => !known.has(c)));
    if (!card) throw new Error('새 질문 칸이 만들어지지 않았습니다.');
    await sleep(300);
    return card;
  }

  // 마지막 질문을 선택해 두면, 새 질문이 폼의 맨 끝에 이어서 붙습니다.
  async function selectLastCard() {
    const list = cards();
    const last = list[list.length - 1];
    if (last && cardTitle(last)) {
      realClick(cardTitle(last));
      await sleep(400);
    }
  }

  const currentType = (card) => {
    const sel = card.querySelector(SEL.typeBox + ' [aria-selected="true"]');
    return sel ? sel.textContent.trim() : '';
  };

  async function chooseType(card, type) {
    // 새 질문의 유형이 앞 질문과 같게 만들어질 때가 있어서, 객관식도 항상 확인하고 직접 고릅니다.
    // 메뉴가 늦게 반응할 때가 있어 최대 4번까지 다시 시도합니다.
    const label = TYPE_LABEL[type];
    for (let attempt = 0; attempt < 6; attempt++) {
      if (currentType(card) === label) return;
      realClick(card.querySelector(SEL.typeBox));
      await sleep(250);
      const opt = await waitFor(() =>
        [...document.querySelectorAll('[role="option"]')]
          .filter((o) => o.textContent.trim() === label && o.getBoundingClientRect().width > 0)
          .pop()
      );
      if (opt) realClick(opt);
      await sleep(450);
    }
    if (currentType(card) !== label) throw new Error('질문 유형 "' + label + '"을(를) 고르지 못했습니다.');
  }

  // "옵션 추가" 칸을 찾습니다. 구글폼이 질문 칸을 다시 그리는 동안에는 잠깐 사라지므로 기다렸다가 찾고,
  // 그래도 없으면 질문 유형이 바뀌어 버린 경우라서 유형을 다시 고른 뒤 한 번 더 찾습니다.
  async function findAddOption(card, type, no) {
    let add = await waitFor(() => liveCard(card).querySelector(SEL.addOptionInput), 3000);
    if (add) return add;
    await chooseType(liveCard(card), type);
    add = await waitFor(() => liveCard(card).querySelector(SEL.addOptionInput), 3000);
    if (add) return add;
    throw new Error('"옵션 추가" 입력칸을 찾지 못했습니다. (보기 ' + no + '번, 지금 질문 유형: ' +
      (currentType(liveCard(card)) || '알 수 없음') + ')');
  }

  async function fillOptions(card, options, type) {
    // 새 질문 칸은 만들어진 직후 한동안 입력칸이 다시 그려지므로, 값이 실제로 들어갈 때까지 확인하며 재시도합니다.
    await sleep(300);
    // 새 질문에 기본으로 들어 있는 "옵션 1" 칸은 값을 바꿔도 구글폼이 되돌리는 경우가 있어서,
    // 모든 보기를 "옵션 추가" 칸으로 새로 만든 다음 기본 칸을 지웁니다.
    const optionCount = () => liveCard(card).querySelectorAll(SEL.optionInput).length;
    for (let i = 0; i < options.length; i++) {
      // 컴퓨터가 느리거나 구글폼이 저장 중일 때를 대비해 보기마다 최대 3번까지 다시 시도합니다.
      let grew = null;
      for (let attempt = 0; attempt < 3 && !grew; attempt++) {
        const add = await findAddOption(card, type, i + 1);
        const n = optionCount();
        await setText(add, options[i]);
        grew = await waitFor(() => optionCount() > n, 4000);
        if (!grew) await sleep(600);
      }
      if (!grew) throw new Error('보기 ' + (i + 1) + '번 "' + options[i] + '"을(를) 추가하지 못했습니다.');
      await sleep(150);
    }
    // 기본 칸("옵션 1" 등)처럼 넣으려던 보기가 아닌 칸을 지금 화면의 질문 칸에서 찾아 지웁니다.
    // (유형을 바꾸면 질문 칸이 다시 그려져서, 처음에 찾아 둔 기본 칸은 이미 화면에 없을 수 있습니다.)
    for (let attempt = 0; attempt < 3; attempt++) {
      const extra = [...liveCard(card).querySelectorAll(SEL.optionInput)].filter((inp) => !options.includes(inp.value));
      if (!extra.length) break;
      for (const inp of extra) {
        const del = inp.closest('[role="listitem"]')?.querySelector('[aria-label="옵션 삭제"]');
        if (del) { del.click(); await sleep(400); }
      }
      await sleep(300);
    }
    const values = [...liveCard(card).querySelectorAll(SEL.optionInput)].map((i) => i.value);
    if (values.join('\u0001') !== options.join('\u0001')) {
      throw new Error('보기가 예상과 다르게 입력되었습니다: ' + values.join(' / '));
    }
  }

  async function setRequired(card, required) {
    const box = card.querySelector(SEL.requiredBox);
    if (!box) return;
    const on = box.getAttribute('aria-checked') === 'true';
    if (on !== required) { box.click(); await sleep(120); }
  }

  // 어느 문항의 어느 단계에서 멈췄는지 알 수 있도록 오류 메시지에 문항 번호와 단계를 붙입니다.
  async function step(name, fn) {
    try {
      return await fn();
    } catch (e) {
      e.step = name;
      throw e;
    }
  }

  async function fillQuestion(q, reuseCard) {
    const card = reuseCard || (await step('새 질문 칸 만들기', addQuestionCard));
    await step('질문 제목 입력', async () => {
      await setText(cardTitle(card), q.title);
      await sleep(150);
    });
    await step('질문 유형 선택', async () => {
      await chooseType(card, q.type);
      // 유형을 바꾼 직후에는 구글폼이 보기 칸을 다시 그리므로 잠깐 기다립니다.
      await sleep(500);
    });
    if (q.type !== 'paragraph') await step('보기 입력', () => fillOptions(card, q.options, q.type));
    await step('필수 설정', () => setRequired(liveCard(card), !!q.required));
  }

  // ── 전체 실행 ──────────────────────────────────
  async function fillForm(data, opts) {
    cancelled = false;
    const result = { added: 0, total: data.questions.length, error: null, headerMissed: [] };
    try {
      if (!/\/forms\/d\//.test(location.pathname) || !document.querySelector(SEL.addQuestion)) {
        throw new Error('구글폼 편집 화면에서 실행해 주세요. (주소에 /forms/d/…/edit 가 있어야 합니다.)');
      }
      showBadge('입력 준비 중…');

      if (opts.overwriteHeader) {
        if (data.title) await setHeaderText(0, data.title);
        if (data.description) await setHeaderText(1, data.description);
      }

      // 새 폼에 기본으로 들어 있는 빈 질문 한 개는 첫 문항으로 재사용
      let reuse = null;
      const existing = cards();
      if (existing.length === 1) {
        const t = cardTitle(existing[0]).textContent.trim();
        if (t === '' || t === '제목 없는 질문') reuse = existing[0];
      }

      if (!reuse) await selectLastCard();

      for (let i = 0; i < data.questions.length; i++) {
        if (cancelled) { result.error = '사용자가 중단했습니다.'; break; }
        showBadge('입력 중… ' + (i + 1) + ' / ' + data.questions.length);
        try {
          await fillQuestion(data.questions[i], i === 0 ? reuse : null);
        } catch (e) {
          const q = data.questions[i];
          e.message = '문항 ' + (i + 1) + '번(' + q.title.slice(0, 20) + '…) ' + (e.step ? '[' + e.step + '] ' : '') + e.message;
          throw e;
        }
        result.added++;
      }

      // 문항을 넣는 동안 구글폼이 저장하면서 제목·설명을 지웠을 수 있어, 끝에 한 번 더 확인하고 다시 넣습니다.
      if (opts.overwriteHeader && !result.error) {
        if (data.title && !(await setHeaderText(0, data.title))) result.headerMissed.push('제목');
        if (data.description && !(await setHeaderText(1, data.description))) result.headerMissed.push('설명');
      }
    } catch (e) {
      result.error = e.message || String(e);
      console.error('[구글폼 자동 입력] 중단됨:', e);
    }
    showBadge(
      result.error
        ? '중단됨: ' + result.error + ' (입력 완료 ' + result.added + '/' + result.total + ')'
        : '완료! ' + result.added + '문항을 입력했습니다. 내용을 확인하세요.' +
          (result.headerMissed.length ? ' (설문 ' + result.headerMissed.join('·') + '은(는) 들어가지 않았어요. 직접 넣어 주세요.)' : ''),
      true,
      !!result.error || result.headerMissed.length > 0
    );
    return result;
  }

  window.__jejuFillForm = fillForm;

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg && msg.type === 'FILL_FORM') {
        fillForm(msg.data, msg.options || {}).then(sendResponse);
        return true; // 비동기 응답
      }
    });
  }
})();
