/** 검토 보고서·설정 양식 공통 XML 및 ZIP 구성. 운영 번들에 포함하지 않는다. */
const enc = new TextEncoder();
const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
/** 텍스트 노드에 쓸 수 없는 제어 문자를 제거한다. */
export const xml = (s: string) => s.replace(/[<>&"]/g, c => ({'<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;'})[c]!).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
/** 0부터 시작하는 열 번호를 엑셀 열 이름으로 변환한다. */
export const col = (i:number) => {
  let name = '';
  for (let n=i+1;n>0;n=Math.floor((n-1)/26)) name = String.fromCharCode(65+(n-1)%26)+name;
  return name;
};
/** ZIP 항목의 크기와 CRC를 조각별로 누적한다. 마지막 Blob은 기존 조각을 참조한다. */
export function zip(files: readonly [string, string|Iterable<string>][]) {
  const parts: BlobPart[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  for (const [name,text] of files) {
    const n = enc.encode(name);
    const head = new DataView(new ArrayBuffer(30));
    parts.push(new Uint8Array(head.buffer),n);
    let crc = 0xffffffff, length = 0;
    // 작은 행마다 Blob 객체가 생기지 않도록 묶어서 전달한다.
    let chunks:BlobPart[] = [], buffered = 0;
    for (const fragment of typeof text === 'string' ? [text] : text) {
      const bytes = enc.encode(fragment);
      length += bytes.length;
      if (offset+length+30+n.length > 0xffffffff) throw Error('파일이 너무 큽니다. 기간이나 대상을 줄여 주세요.');
      for (const x of bytes) crc = crcTable[(crc ^ x) & 0xff] ^ (crc >>> 8);
      chunks.push(bytes);
      buffered += bytes.length;
      if (buffered >= 64*1024) {
        parts.push(new Blob(chunks));
        chunks = [];
        buffered = 0;
      }
    }
    if (chunks.length) parts.push(new Blob(chunks));
    crc = (crc ^ 0xffffffff) >>> 0;
    head.setUint32(0, 0x04034b50, true);
    head.setUint16(4, 20, true);
    head.setUint16(6, 0x0800, true);
    head.setUint32(14, crc, true);
    head.setUint32(18, length, true);
    head.setUint32(22, length, true);
    head.setUint16(26, n.length, true);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, length, true);
    c.setUint32(24, length, true);
    c.setUint16(28, n.length, true);
    c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), n);
    offset += 30 + n.length + length;
  }
  const size = central.reduce((a, b) => a + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)] as BlobPart[], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
