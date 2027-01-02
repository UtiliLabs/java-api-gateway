/** 파일은 메모리에서만 Base64로 변환한다. 원문 바이트 배열은 예외가 나도 지운다. */
export async function encodeFile(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    const parts: string[] = [];
    // 중간 조각에 패딩이 붙지 않도록 3의 배수로 나눈다.
    for (let i=0;i<bytes.length;i+=24576) parts.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));
    return parts.join('');
  } finally {
    bytes.fill(0);
  }
}
