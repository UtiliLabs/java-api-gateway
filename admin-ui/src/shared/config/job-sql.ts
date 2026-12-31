/**
 * 처리 단계 거래 SQL 단계 계약(04 U69, 핵심 엔진 §8.5). 화면 입력 안내와 서버 재검증이 같은 규칙을 쓴다.
 *
 * - 단계는 8개뿐이며 쓰는 단계만 설정한다(간단한 업무는 SRC 조회 + TGT 반영 두 개).
 * - 한 칸에 한 문장, 단계별로 허용한 문 종류만, 값은 이름 바인딩(:이름)으로만 넣는다.
 * - 서버는 JSqlParser 구문 트리로 같은 규칙을 다시 검사하고 실행 시 PreparedStatement 바인딩만 쓴다
 *   (문자열 조립·치환 없음). 화면 검사는 안내용이며 인가·안전 판정을 대신하지 않는다.
 */
export type SqlStageCode = 'PRE' | 'CLAIM' | 'QUERY' | 'APPLY' | 'POST_OK' | 'POST_FAIL' | 'UNKNOWN' | 'END';

/** 단계 표시 이름(화면·로그 STAGE 설명·매뉴얼 공통). */
export const sqlStageLabel: Readonly<Record<SqlStageCode, string>> = {
  PRE: '선행 SQL',
  CLAIM: '작업 선점 SQL',
  QUERY: 'SRC 조회 SQL',
  APPLY: 'TGT 반영 SQL',
  POST_OK: '정상 후행 SQL',
  POST_FAIL: '실패 후행 SQL',
  UNKNOWN: '결과 불명 처리 SQL',
  END: '종료 처리 SQL'
};
/** 단계별 허용 문 종류. */
export const sqlStageKinds: Readonly<Record<SqlStageCode, readonly string[]>> = {
  PRE: ['SELECT', 'UPDATE', 'INSERT'],
  CLAIM: ['UPDATE'],
  QUERY: ['SELECT'],
  APPLY: ['INSERT', 'UPDATE', 'DELETE', 'MERGE'],
  POST_OK: ['UPDATE'],
  POST_FAIL: ['UPDATE'],
  UNKNOWN: ['UPDATE', 'INSERT'],
  END: ['SELECT', 'UPDATE', 'INSERT', 'DELETE']
};
/** 엔진이 채워 주는 예약 바인딩 이름(업무 열과 겹치지 않게 쓴다). */
export const reservedBinds = ['runId', 'epoch', 'txId', 'bizDate', 'now', 'limit', 'resultCode', 'errorCode', 'fileName', 'records'] as const;

/**
 * SQL 한 칸 안전 검사. 문제가 없으면 null.
 * @param stage 단계 코드
 * @param sql 운영자가 입력한 SQL(끝의 세미콜론 하나는 허용)
 */
export function sqlIssue(stage: SqlStageCode, sql: string): string | null {
  const t = sql.trim().replace(/;\s*$/, '');
  if (!t) return '빈 SQL은 저장하지 않습니다. 쓰지 않는 단계는 끄세요.';
  if (t.length > 8000) return 'SQL은 8,000자 이하입니다.';
  // 문자열 상수 안의 세미콜론은 문장 구분이 아니다.
  if (/;/.test(t.replace(/'[^']*'/g, ''))) return 'SQL은 한 문장만 씁니다.';
  if (/\$\{|#\{|\|\|\s*:/.test(t)) return '값은 이름 바인딩(:이름)으로만 넣습니다. 문자열 치환·연결은 쓸 수 없습니다.';
  const head = (/^\s*(\w+)/.exec(t)?.[1] || '').toUpperCase();
  const kind = head === 'WITH' ? 'SELECT' : head;
  if (/^(CREATE|ALTER|DROP|TRUNCATE|GRANT|REVOKE|CALL|EXEC|EXECUTE|BEGIN|DECLARE)$/.test(kind)) return `${kind} 문은 쓸 수 없습니다(DDL·DCL·프로시저 임의 호출 금지).`;
  if (!sqlStageKinds[stage].includes(kind)) return `이 단계에서는 ${sqlStageKinds[stage].join('·')} 문만 씁니다.`;
  return null;
}
