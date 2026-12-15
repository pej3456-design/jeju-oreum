/**
 * 엑셀(.xlsx) 양식을 만들고 읽는 모듈 (외부 라이브러리 없이 브라우저 기능만 사용).
 *
 *  - buildTemplateXlsx()        : 빈 설문 양식(.xlsx)을 Uint8Array 로 만든다.
 *  - parseSurveyXlsx(arrayBuf)  : 채워진 양식을 읽어 parser.js 와 같은 모양의 데이터로 돌려준다.
 *  - surveyFromRows(rows)       : 행 배열 → 설문 데이터 (테스트하기 쉽도록 따로 둠)
 *
 * 양식 모양
 *   A1 "설문 제목"  B1 값
 *   A2 "설문 설명"  B2 값
 *   4행 머리글: 번호 | 질문 | 유형 | 필수 | 보기1 … 보기10
 *   5행부터 질문 한 줄에 한 문항
 */
(function (root) {
  'use strict';

  const OPTION_COLS = 10;
  const HEADER = ['번호', '질문', '유형', '필수'].concat(
    Array.from({ length: OPTION_COLS }, (_, i) => '보기' + (i + 1))
  );

  // 예시 내용 (사용자가 지우고 자기 내용으로 바꿔 쓰는 칸)
  const EXAMPLE = {
    title: '제주 여행자 불편 사항 설문 (예시)',
    description: '제주 여행 중 겪은 불편을 알려 주세요. 약 2분 걸립니다.',
    notes: [
      '※ 유형: 객관식(하나만 선택) / 체크박스(여러 개 선택) / 주관식(글로 답변) 중 하나를 고르세요.',
      '※ 필수: O(꼭 답해야 함) 또는 X. 비워 두면 객관식·체크박스는 O, 주관식은 X 로 처리됩니다.',
      '※ 보기는 오른쪽 칸에 하나씩 적으세요. 주관식은 보기를 비워 두세요. 아래 예시 줄은 지우고 쓰세요.'
    ],
    rows: [
      [1, '연령대를 선택해 주세요.', '객관식', 'O', '10대', '20대', '30대', '40대', '50대', '60대 이상'],
      [2, '여행 중 불편을 느낀 부분을 모두 골라 주세요. (복수 선택)', '체크박스', 'O',
        '교통', '숙소', '음식점', '관광지 혼잡', '언어·결제', '특별히 불편한 점 없음'],
      [3, '제주 여행에서 가장 불편했던 점을 자유롭게 적어 주세요.', '주관식', 'X']
    ]
  };

  // ───────────────── 공통 도우미 ─────────────────
  const enc = new TextEncoder();
  const dec = new TextDecoder('utf-8');

  function colName(i) { // 0 → A
    let s = '';
    for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
    return s;
  }
  function colIndex(letters) { // 'B' → 1
    let n = 0;
    for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
  }
  const xmlEsc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ───────────────── zip 쓰기 (압축 없이 저장) ─────────────────
  let crcTable = null;
  function crc32(bytes) {
    if (!crcTable) {
      crcTable = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        crcTable[n] = c >>> 0;
      }
    }
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function zipStore(files) {
    const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;
    const locals = [];
    const centrals = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name);
      const crc = crc32(f.data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true);
      lh.setUint16(4, 20, true);
      lh.setUint16(6, 0x0800, true); // 파일 이름이 UTF-8
      lh.setUint16(8, 0, true);      // 저장(무압축)
      lh.setUint16(10, 0, true);
      lh.setUint16(12, DOS_DATE, true);
      lh.setUint32(14, crc, true);
      lh.setUint32(18, f.data.length, true);
      lh.setUint32(22, f.data.length, true);
      lh.setUint16(26, name.length, true);
      lh.setUint16(28, 0, true);
      locals.push(new Uint8Array(lh.buffer), name, f.data);

      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true);
      ch.setUint16(4, 20, true);
      ch.setUint16(6, 20, true);
      ch.setUint16(8, 0x0800, true);
      ch.setUint16(10, 0, true);
      ch.setUint16(12, 0, true);
      ch.setUint16(14, DOS_DATE, true);
      ch.setUint32(16, crc, true);
      ch.setUint32(20, f.data.length, true);
      ch.setUint32(24, f.data.length, true);
      ch.setUint16(28, name.length, true);
      ch.setUint32(42, offset, true);
      centrals.push(new Uint8Array(ch.buffer), name);

      offset += 30 + name.length + f.data.length;
    }
    const cdSize = centrals.reduce((n, p) => n + p.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true);
    end.setUint32(16, offset, true);

    const parts = locals.concat(centrals, [new Uint8Array(end.buffer)]);
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let pos = 0;
    for (const p of parts) { out.set(p, pos); pos += p.length; }
    return out;
  }

  // ───────────────── zip 읽기 ─────────────────
  async function inflateRaw(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function unzip(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const v = new DataView(arrayBuffer);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('엑셀(.xlsx) 파일이 아니거나 손상된 파일입니다.');
    const count = v.getUint16(eocd + 10, true);
    let p = v.getUint32(eocd + 16, true);
    const files = {};
    for (let i = 0; i < count; i++) {
      if (v.getUint32(p, true) !== 0x02014b50) throw new Error('엑셀 파일 구조를 읽지 못했습니다.');
      const method = v.getUint16(p + 10, true);
      const csize = v.getUint32(p + 20, true);
      const nameLen = v.getUint16(p + 28, true);
      const extraLen = v.getUint16(p + 30, true);
      const commentLen = v.getUint16(p + 32, true);
      const local = v.getUint32(p + 42, true);
      const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
      const dataStart = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const raw = bytes.subarray(dataStart, dataStart + csize);
      files[name] = { method, raw };
      p += 46 + nameLen + extraLen + commentLen;
    }
    return {
      has: (name) => !!files[name],
      async text(name) {
        const f = files[name];
        if (!f) return null;
        if (f.method === 0) return dec.decode(f.raw);
        if (f.method === 8) return dec.decode(await inflateRaw(f.raw));
        throw new Error('지원하지 않는 압축 방식입니다.');
      }
    };
  }

  // ───────────────── 양식 만들기 ─────────────────
  function cellXml(ref, value, style) {
    const s = style ? ' s="' + style + '"' : '';
    if (typeof value === 'number') return '<c r="' + ref + '"' + s + '><v>' + value + '</v></c>';
    return '<c r="' + ref + '"' + s + ' t="inlineStr"><is><t xml:space="preserve">' + xmlEsc(value) + '</t></is></c>';
  }

  function buildSheetXml() {
    const rows = [];
    const addRow = (n, cells, height) => {
      const attrs = height ? ' ht="' + height + '" customHeight="1"' : '';
      rows.push('<row r="' + n + '"' + attrs + '>' + cells.join('') + '</row>');
    };
    addRow(1, [cellXml('A1', '설문 제목', 1), cellXml('B1', EXAMPLE.title, 2)]);
    addRow(2, [cellXml('A2', '설문 설명', 1), cellXml('B2', EXAMPLE.description, 2)]);
    addRow(3, [cellXml('A3', EXAMPLE.notes.join('\n'), 3)], 62);
    addRow(4, HEADER.map((h, i) => cellXml(colName(i) + '4', h, 1)));
    EXAMPLE.rows.forEach((r, idx) => {
      const n = 5 + idx;
      addRow(n, r.map((v, i) => cellXml(colName(i) + n, v, i === 0 ? 0 : 2)));
    });

    const lastCol = colName(HEADER.length - 1);
    const widths = [8, 54, 12, 8].concat(Array(OPTION_COLS).fill(18));
    const cols = widths.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('');
    const validations =
      '<dataValidations count="2">' +
      '<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="C5:C204"><formula1>"객관식,체크박스,주관식"</formula1></dataValidation>' +
      '<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="D5:D204"><formula1>"O,X"</formula1></dataValidation>' +
      '</dataValidations>';

    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="18"/>' +
      '<cols>' + cols + '</cols>' +
      '<sheetData>' + rows.join('') + '</sheetData>' +
      '<mergeCells count="1"><mergeCell ref="A3:' + lastCol + '3"/></mergeCells>' +
      validations +
      '</worksheet>';
  }

  const STYLES_XML =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="2"><font><sz val="11"/><name val="맑은 고딕"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="맑은 고딕"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF0F6F7A"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="4">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
    '</cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>';

  function buildTemplateXlsx() {
    const T = (s) => enc.encode(s);
    const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    return zipStore([
      { name: '[Content_Types].xml', data: T(X +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '</Types>') },
      { name: '_rels/.rels', data: T(X +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>') },
      { name: 'xl/workbook.xml', data: T(X +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets><sheet name="설문지" sheetId="1" r:id="rId1"/></sheets></workbook>') },
      { name: 'xl/_rels/workbook.xml.rels', data: T(X +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        '</Relationships>') },
      { name: 'xl/styles.xml', data: T(STYLES_XML) },
      { name: 'xl/worksheets/sheet1.xml', data: T(buildSheetXml()) }
    ]);
  }

  // ───────────────── 양식 읽기 ─────────────────
  const xmlDoc = (text) => new DOMParser().parseFromString(text, 'application/xml');
  const textOf = (el) =>
    Array.from(el.getElementsByTagName('t'))
      .filter((t) => !t.parentNode || t.parentNode.localName !== 'rPh')
      .map((t) => t.textContent)
      .join('');

  async function readRows(arrayBuffer) {
    const zip = await unzip(arrayBuffer);

    // 첫 번째 시트의 파일 경로 찾기
    let sheetPath = 'xl/worksheets/sheet1.xml';
    if (zip.has('xl/workbook.xml') && zip.has('xl/_rels/workbook.xml.rels')) {
      const wb = xmlDoc(await zip.text('xl/workbook.xml'));
      const first = wb.getElementsByTagName('sheet')[0];
      const rid = first && (first.getAttribute('r:id') || first.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'));
      if (rid) {
        const rels = xmlDoc(await zip.text('xl/_rels/workbook.xml.rels'));
        for (const r of Array.from(rels.getElementsByTagName('Relationship'))) {
          if (r.getAttribute('Id') === rid) {
            const t = r.getAttribute('Target');
            sheetPath = t.startsWith('/') ? t.slice(1) : 'xl/' + t;
          }
        }
      }
    }
    if (!zip.has(sheetPath)) throw new Error('엑셀 파일에서 시트를 찾지 못했습니다.');

    const shared = [];
    if (zip.has('xl/sharedStrings.xml')) {
      const ss = xmlDoc(await zip.text('xl/sharedStrings.xml'));
      for (const si of Array.from(ss.getElementsByTagName('si'))) shared.push(textOf(si));
    }

    const sheet = xmlDoc(await zip.text(sheetPath));
    const rows = [];
    let rowNo = 0;
    for (const row of Array.from(sheet.getElementsByTagName('row'))) {
      rowNo = row.getAttribute('r') ? parseInt(row.getAttribute('r'), 10) : rowNo + 1;
      const cells = [];
      let colNo = -1;
      for (const c of Array.from(row.getElementsByTagName('c'))) {
        const ref = c.getAttribute('r');
        colNo = ref ? colIndex(ref.replace(/[0-9]/g, '')) : colNo + 1;
        const t = c.getAttribute('t');
        const vEl = c.getElementsByTagName('v')[0];
        let val = '';
        if (t === 'inlineStr') val = textOf(c);
        else if (t === 's') val = vEl ? shared[parseInt(vEl.textContent, 10)] || '' : '';
        else if (vEl) val = vEl.textContent;
        cells[colNo] = val;
      }
      rows[rowNo - 1] = cells;
    }
    return Array.from(rows, (r) => r || []);
  }

  const norm = (v) => (v == null ? '' : String(v)).replace(/\s+/g, ' ').trim();

  function surveyFromRows(rows) {
    const out = { title: '', description: '', questions: [], warnings: [] };

    let headerAt = -1;
    for (let i = 0; i < rows.length; i++) {
      const cells = (rows[i] || []).map(norm);
      if (cells.includes('질문') && cells.includes('유형')) { headerAt = i; break; }
    }
    if (headerAt < 0) throw new Error('머리글 줄(번호 | 질문 | 유형 | 필수 | 보기…)을 찾지 못했습니다. 내려받은 양식을 그대로 쓰고 있나요?');

    for (let i = 0; i < headerAt; i++) {
      const r = rows[i] || [];
      const label = norm(r[0]);
      if (label === '설문 제목') out.title = norm(r[1]);
      if (label === '설문 설명') out.description = (r[1] == null ? '' : String(r[1])).trim();
    }

    const head = rows[headerAt].map(norm);
    const col = (name, fallback) => (head.indexOf(name) >= 0 ? head.indexOf(name) : fallback);
    const cNo = col('번호', 0), cQ = col('질문', 1), cType = col('유형', 2), cReq = col('필수', 3);
    const optStart = head.findIndex((h) => /^보기\s*1$/.test(h));
    const firstOpt = optStart >= 0 ? optStart : 4;

    for (let i = headerAt + 1; i < rows.length; i++) {
      const r = rows[i] || [];
      const title = norm(r[cQ]);
      const line = i + 1;
      if (!title) continue;

      const options = [];
      for (let j = firstOpt; j < r.length; j++) {
        const o = norm(r[j]);
        if (o) options.push(o);
      }

      const rawType = norm(r[cType]);
      let type;
      if (/체크|복수/.test(rawType)) type = 'checkbox';
      else if (/주관|서술|장문|단답/.test(rawType)) type = 'paragraph';
      else if (/객관|단일|선택/.test(rawType)) type = 'choice';
      else if (!rawType) type = options.length ? 'choice' : 'paragraph';
      else {
        out.warnings.push(line + '행: 알 수 없는 유형 "' + rawType + '" → ' + (options.length ? '객관식' : '주관식') + '으로 처리');
        type = options.length ? 'choice' : 'paragraph';
      }

      if (type !== 'paragraph' && options.length === 0) {
        out.warnings.push(line + '행: 보기가 없어 "' + title.slice(0, 15) + '" 문항을 건너뜁니다.');
        continue;
      }
      if (type === 'paragraph' && options.length) {
        out.warnings.push(line + '행: 주관식인데 보기가 적혀 있어 보기는 무시합니다.');
      }

      const reqRaw = norm(r[cReq]).toLowerCase();
      let required = type !== 'paragraph';
      if (/^(o|ㅇ|y|yes|true|1|예|필수)$/.test(reqRaw)) required = true;
      else if (/^(x|n|no|false|0|아니오|선택|없음)$/.test(reqRaw)) required = false;

      const no = norm(r[cNo]);
      const noNum = parseInt(no, 10);
      const label = !isNaN(noNum) && !/^Q\s*\d+/i.test(title) ? 'Q' + noNum + '. ' + title : title;

      out.questions.push({
        title: label,
        options: type === 'paragraph' ? [] : options,
        type,
        required
      });
    }
    return out;
  }

  async function parseSurveyXlsx(arrayBuffer) {
    return surveyFromRows(await readRows(arrayBuffer));
  }

  const api = { buildTemplateXlsx, parseSurveyXlsx, surveyFromRows, readRows };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SurveyXlsx = api;
})(typeof window !== 'undefined' ? window : globalThis);
