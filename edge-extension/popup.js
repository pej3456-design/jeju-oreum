const $ = (id) => document.getElementById(id);
let parsed = null;

$('version').textContent = '버전 ' + chrome.runtime.getManifest().version;

function setStatus(text, kind) {
  const s = $('status');
  s.textContent = text || '';
  s.className = kind || '';
}

// ① 엑셀 양식 내려받기
$('template').addEventListener('click', () => {
  try {
    const bytes = SurveyXlsx.buildTemplateXlsx();
    const blob = new Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '설문지_양식.xlsx';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    setStatus('설문지_양식.xlsx 를 내려받았습니다. 내용을 채워 저장한 뒤 ②에서 올려 주세요.', 'ok');
  } catch (err) {
    setStatus('양식을 만들지 못했습니다: ' + err.message, 'err');
  }
});

// ② 파일 읽기 (.xlsx 또는 .md)
async function readSurvey(file) {
  if (/\.xlsx$/i.test(file.name)) return SurveyXlsx.parseSurveyXlsx(await file.arrayBuffer());
  if (/\.xls$/i.test(file.name)) throw new Error('.xls 는 읽을 수 없습니다. 엑셀에서 "다른 이름으로 저장 → .xlsx" 로 저장해 주세요.');
  return parseSurveyMarkdown(await file.text());
}

$('file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  parsed = null;
  $('run').disabled = true;
  $('preview').style.display = 'none';
  $('warn').style.display = 'none';
  setStatus('');
  if (!file) return;

  try {
    const data = await readSurvey(file);
    if (!data.questions.length) {
      setStatus('입력할 질문을 찾지 못했습니다. 엑셀 양식의 "질문" 칸을 채웠는지 확인하세요.', 'err');
      return;
    }
    parsed = data;
    $('drop').classList.add('has');
    $('dropText').textContent = file.name;

    const count = (t) => data.questions.filter((q) => q.type === t).length;
    const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    $('preview').innerHTML =
      '<b>제목</b> ' + esc(data.title || '(없음)') + '<br>' +
      '<b>문항</b> ' + data.questions.length + '개 (객관식 ' + count('choice') +
      ', 체크박스 ' + count('checkbox') + ', 주관식 ' + count('paragraph') + ')';
    $('preview').style.display = 'block';

    if (data.warnings && data.warnings.length) {
      $('warn').innerHTML = '<b>확인해 주세요</b><br>' + data.warnings.map(esc).join('<br>');
      $('warn').style.display = 'block';
    }
    $('run').disabled = false;
  } catch (err) {
    setStatus('파일을 읽지 못했습니다: ' + err.message, 'err');
  }
});

// ③ 현재 폼에 입력
$('run').addEventListener('click', async () => {
  if (!parsed) return;
  $('run').disabled = true;
  setStatus('입력을 시작합니다…');

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !/^https:\/\/docs\.google\.com\/forms\/d\/[^/]+\/edit/.test(tab.url || '')) {
      throw new Error('구글폼 편집 화면(docs.google.com/forms/d/…/edit)이 열린 탭에서 실행해 주세요.');
    }

    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
    // 입력은 폼 화면에서 진행됩니다(약 1~2분). 진행 상황은 폼 화면 오른쪽 아래에 표시됩니다.
    chrome.tabs.sendMessage(tab.id, {
      type: 'FILL_FORM',
      data: parsed,
      options: { overwriteHeader: $('overwrite').checked }
    });
    setStatus('폼 화면에서 입력 중입니다. 오른쪽 아래 표시를 확인하세요. 이 창은 닫아도 됩니다.', 'ok');
  } catch (err) {
    setStatus(err.message, 'err');
    $('run').disabled = false;
  }
});
