/**
 * 검토 대역 전용 최소 XLSX 읽기(운영 번들 제외 · 새 라이브러리 없이 브라우저 표준 DecompressionStream + DOMParser).
 * 제품에서는 서버가 파일을 해석·검증한다(크기·수식·매크로·외부 링크 차단 포함). 여기서는 같은 판단을 검토용으로 흉내 낸다.
 * 반환: 시트 이름 → 행(문자열 배열) 목록, 그리고 수식·매크로·외부 링크 존재 여부.
 */
export interface ParsedWorkbook {
  sheets: Record<string, string[][]>;
  /** 수식이 있는 셀 위치('시트!A1'). 하나라도 있으면 저장 전에 차단한다. */
  formulas: string[];
  macro: boolean;
  externalLinks: boolean;
}
import type {excelLimits} from './excel-limits';
const dec = new TextDecoder('utf-8', {fatal: true});

async function inflate(data: Uint8Array, size: number): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  // 선언된 크기를 믿고 끝까지 읽지 않는다. 한도를 초과하는 첫 조각에서 취소한다.
  const reader = stream.getReader();
  const result = new Uint8Array(size);
  let used = 0;
  try {
    for (;;) {
      const {value, done} = await reader.read();
      if (done) break;
      if (value.length > size-used) throw Error('압축 해제 크기가 올바르지 않습니다.');
      result.set(value, used);
      used += value.length;
    }
    if (used !== size) throw Error('압축 파일이 잘렸습니다.');
    return result;
  } finally {
    await reader.cancel();
  }
}

/** ZIP 중앙 디렉터리를 읽어 파일 이름 → 내용(압축 해제)을 돌려준다. 무압축(0)·deflate(8)만 지원한다. */
async function unzip(buf: ArrayBuffer, remaining: number): Promise<Map<string, Uint8Array>> {
  const v = new DataView(buf);
  const u8 = new Uint8Array(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--)
    if (v.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  if (eocd < 0) throw Error('XLSX 파일이 아닙니다(압축 구조를 읽을 수 없음).');
  const count = v.getUint16(eocd + 10, true);
  if (count > 512) throw Error("파일 내부 항목이 너무 많습니다.");
  let p = v.getUint32(eocd + 16, true);
  const out = new Map<string, Uint8Array>();
  for (let n = 0; n < count; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw Error('XLSX 압축 목록이 손상되었습니다.');
    const method = v.getUint16(p + 10, true);
    const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true),
      extraLen = v.getUint16(p + 30, true),
      commentLen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nameLen));
    const lName = v.getUint16(local + 26, true),
      lExtra = v.getUint16(local + 28, true);
    const start = local + 30 + lName + lExtra;
    const length = v.getUint32(p + 24, true);
    if (name.length > 256 || name.includes('..') || name.startsWith('/') || length > remaining || start+size > v.getUint32(eocd + 16, true) || out.has(name)
      || v.getUint32(local,true) !== 0x04034b50 || method !== v.getUint16(local+8,true)
      || dec.decode(u8.subarray(local+30, local+30+lName)) !== name
      || (v.getUint16(p+8,true)&1) || (method === 0 && size !== length))
      throw Error('압축 해제 용량을 초과했거나 파일 구조가 올바르지 않습니다.');
    remaining -= length;
    const raw = u8.subarray(start, start + size);
    if (method === 0) out.set(name, raw);
    else if (method === 8) out.set(name, await inflate(raw, length));
    else throw Error('지원하지 않는 압축 방식입니다.');
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

const colIndex = (ref: string) => {
  const letters = ref.replace(/\d+$/, '');
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

/** 파일을 읽어 시트별 행을 만든다. 셀 값은 모두 문자열이며 앞에 붙인 수식 방지 따옴표(')는 떼어 낸다. */
export async function readWorkbook(file: Blob, limits: ReturnType<typeof excelLimits>): Promise<ParsedWorkbook> {
  if (file.size > limits.input) throw Error(`업로드 한도 ${limits.input/1048576}MiB를 넘었습니다.`);
  const files = await unzip(await file.arrayBuffer(), limits.expanded);
  const text = (n: string) => (files.has(n) ? dec.decode(files.get(n)!) : '');
  const parse = (s: string) => {
    if (/<!DOCTYPE|<!ENTITY/i.test(s)) throw Error('허용되지 않는 XML 선언입니다.');
    const doc = new DOMParser().parseFromString(s, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw Error('XML을 읽을 수 없습니다.');
    return doc;
  };
  const external = [...files.keys()].filter(n => n.endsWith('.rels')).some(n =>
    [...parse(text(n)).getElementsByTagNameNS('*','Relationship')].some(r => r.getAttribute('TargetMode') === 'External'));
  const wb = parse(text('xl/workbook.xml'));
  if (!wb.getElementsByTagName('sheet').length) throw Error('XLSX 통합 문서에 시트가 없습니다.');
  const rels = parse(text('xl/_rels/workbook.xml.rels'));
  const target = new Map([...rels.getElementsByTagName('Relationship')].map(r => [r.getAttribute('Id')!, r.getAttribute('Target')!]));
  const shared = [...parse(text('xl/sharedStrings.xml') || '<sst/>').getElementsByTagName('si')].map(si =>
    [...si.getElementsByTagName('t')].map(t => t.textContent || '').join('')
  );
  const sheets: Record<string, string[][]> = Object.create(null);
  const paths = new Set<string>();
  let characters = 0, slots = 0;
  const formulas: string[] = [];
  for (const s of wb.getElementsByTagName('sheet')) {
    const name = s.getAttribute('name') || '';
    const rid = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || '';
    const path = 'xl/' + (target.get(rid) || '').replace(/^\/?xl\//, '');
    if (!name || Object.hasOwn(sheets,name) || paths.has(path)) throw Error('시트 이름 또는 연결이 중복되었습니다.');
    paths.add(path);
    const doc = parse(text(path));
    const rows: string[][] = [];
    // META·GUIDE 행은 양식 안내다. 운영자가 낮춘 업무 데이터 행 제한에서 제외한다.
    const lastRow = name === 'META' || name === 'GUIDE' ? 5002 : limits.rows + 2;
    for (const r of doc.getElementsByTagName('row')) {
      const y = Number(r.getAttribute('r') || rows.length + 1) - 1;
      if (!Number.isSafeInteger(y) || y < rows.length || y >= lastRow)
        throw Error(`${name} 시트의 행 번호를 확인하세요. 데이터는 최대 ${limits.rows}행입니다.`);
      const line: string[] = [];
      for (const c of r.getElementsByTagName('c')) {
        const ref = c.getAttribute('r') || '';
        const x = ref ? colIndex(ref) : line.length;
        if ((ref && (!/^[A-Z]{1,3}[1-9]\d*$/.test(ref) || Number(ref.replace(/^[A-Z]+/,'')) !== y+1))
          || x < line.length || x >= 256) throw Error('시트의 열 위치가 올바르지 않습니다.');
        if (c.getElementsByTagNameNS('*','f').length) formulas.push(`${name}!${ref}`);
        const t = c.getAttribute('t');
        const raw =
          t === 'inlineStr'
            ? [...c.getElementsByTagName('t')].map(e => e.textContent || '').join('')
            : t === 's'
              ? shared[Number(c.getElementsByTagName('v')[0]?.textContent || -1)] ?? ''
              : c.getElementsByTagName('v')[0]?.textContent || '';
        characters += raw.length;
        if (raw.length > 32767 || characters > limits.expanded) throw Error('셀 내용이 너무 깁니다.');
        line[x] = raw.startsWith("'") && /^'[=+\-@]/.test(raw) ? raw.slice(1) : raw;
      }
      slots += line.length;
      if (slots > 250_000) throw Error('문서의 열 수와 빈 셀을 확인하세요.');
      rows[y] = Array.from(line, v => v ?? '');
    }
    sheets[name] = Array.from(rows, r => r ?? []);
  }
  return {
    sheets,
    formulas,
    macro: [...files.keys()].some(n => /vbaProject\.bin$/i.test(n)),
    externalLinks: external || [...files.keys()].some(n => /externalLinks\//i.test(n))
  };
}
