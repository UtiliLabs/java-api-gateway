/**
 * 파일·DB Adapter 설정 모델(04 U69, 핵심 엔진 §8.4·§8.8). 검토 전용 형식 검사이며 실제 연결·권위 검증은 서버가 한다.
 * JDBC·SFTP·로컬 디렉터리 Adapter는 요청·메시지 거래의 SRC/TGT가 아니라 [거래 등록 관리]의 처리 단계 거래에서만 쓴다.
 * 비밀번호·개인키는 이 모델에 담지 않고 [키·인증서 관리]의 보호 비밀 참조(ID)만 둔다.
 */
export const jobProtocols = ['JDBC', 'SFTP', 'LOCAL_FILE'] as const;
export type JobProtocol = (typeof jobProtocols)[number];
export const isJobProtocol = (p: unknown): p is JobProtocol => jobProtocols.some(x => x === p);
export const jobProtocolName = (p: JobProtocol) => (p === 'LOCAL_FILE' ? '로컬 디렉터리' : p);

/** JDBC Adapter 설정. Driver는 WAR 포함(PostgreSQL) 또는 설치자가 둔 파일의 SHA-256 허용 목록 참조. */
export interface JdbcFields {
  dbKind: string;
  driverRef: string;
  credentialRef: string;
  poolMax: string;
  acquireMs: string;
  queryTimeoutSec: string;
  readOnly: boolean;
}
/** SFTP·FTP·로컬 파일 Adapter 설정. */
export interface FileFields {
  root: string;
  credentialRef: string;
  hostKey: string;
  maxFileMb: string;
  tempQuotaMb: string;
  concurrency: string;
  timeoutSec: string;
}
export const defaultJdbc = (): JdbcFields => ({
  dbKind: 'PostgreSQL',
  driverRef: 'DRV-PGSQL',
  credentialRef: '',
  poolMax: '5',
  acquireMs: '3000',
  queryTimeoutSec: '60',
  readOnly: false
});
export const defaultFile = (): FileFields => ({
  root: '',
  credentialRef: '',
  hostKey: '',
  maxFileMb: '1024',
  tempQuotaMb: '4096',
  concurrency: '2',
  timeoutSec: '300'
});
/** DB 종류 → JDBC URL 접두사. 저장 시 URL과 종류가 맞아야 한다. */
export const jdbcPrefix: Readonly<Record<string, string>> = {
  PostgreSQL: 'jdbc:postgresql://',
  Oracle: 'jdbc:oracle:thin:@',
  MySQL: 'jdbc:mysql://',
  MariaDB: 'jdbc:mariadb://',
  'SQL Server': 'jdbc:sqlserver://'
};
/** 환경 정책(검토 기본값). 원격 파일은 SFTP만 지원하고(04 U72, FTP·FTPS 없음), 로컬은 허용한 기준 디렉터리 아래만 쓴다. */
export const fileEnvironment = {localRoots: ['/data/jag/inbound', '/data/jag/outbound', '/data/jag/archive']};
const between = (v: string, min: number, max: number) => /^\d+$/.test(v) && Number(v) >= min && Number(v) <= max;
const absPath = (v: string) => /^\/[^\0]*$/.test(v) && !v.split('/').some(s => s === '..' || s === '.') && !/\/\//.test(v);
/** 서버가 다시 검사하는 형식 규칙. 오류 문구를 돌려주고, 맞으면 null. */
export function validateJdbc(endpoint: string, j: JdbcFields): string | null {
  const prefix = jdbcPrefix[j.dbKind];
  if (!prefix) return 'DB 종류를 고르세요.';
  if (!endpoint.startsWith(prefix)) return `JDBC URL은 ${prefix}로 시작해야 합니다(DB 종류와 일치).`;
  if (/password\s*=|pwd\s*=/i.test(endpoint)) return 'JDBC URL에 비밀번호를 넣지 마세요. 접속 계정은 [키·인증서 관리]의 DB 접속 계정으로 고릅니다.';
  if (/[\s\x00-\x1f]/.test(endpoint) || endpoint.length > 512) return 'JDBC URL 형식을 확인하세요(공백 없이 512자 이하).';
  if (!j.driverRef.startsWith('DRV-')) return 'JDBC Driver를 고르세요(PostgreSQL은 WAR 포함 Driver, 그 밖은 등록·승인한 Driver).';
  if (!j.credentialRef) return 'DB 접속 계정을 고르세요.';
  if (!between(j.poolMax, 1, 50)) return '연결 풀 최대는 1~50입니다.';
  if (!between(j.acquireMs, 100, 30000)) return '연결 획득 대기는 100~30,000ms입니다.';
  if (!between(j.queryTimeoutSec, 1, 3600)) return '조회 제한 시간은 1~3,600초입니다.';
  return null;
}
export function validateFile(p: JobProtocol, endpoint: string, f: FileFields): string | null {
  // 서버 재검증: 원격 파일은 SFTP만(04 U72). 엑셀·이관으로 들어온 FTP 등은 여기서 거절한다.
  if ((p as string) !== 'SFTP' && p !== 'LOCAL_FILE') return '원격 파일 연계는 SFTP만 지원합니다(FTP·FTPS 없음).';
  if (p === 'LOCAL_FILE') {
    if (!absPath(endpoint)) return '기준 디렉터리는 절대 경로로 입력하세요(.., // 불가).';
    if (!fileEnvironment.localRoots.some(r => endpoint === r || endpoint.startsWith(r + '/')))
      return `로컬 디렉터리는 허용된 기준 경로 아래만 쓸 수 있습니다: ${fileEnvironment.localRoots.join(', ')}`;
  } else {
    if (!/^[A-Za-z0-9.-]{1,253}:\d{1,5}$/.test(endpoint) || Number(endpoint.split(':')[1]) > 65535) return '서버 주소는 host:port로 입력하세요.';
    if (!absPath(f.root)) return '원격 기본 디렉터리는 절대 경로로 입력하세요.';
    if (!f.credentialRef) return '파일 서버 계정(또는 SSH 키)을 고르세요.';
    if (p === 'SFTP' && !/^SHA256:[A-Za-z0-9+/]{43}=?$/.test(f.hostKey))
      return 'SFTP 호스트 키 지문(SHA256:…)은 필수입니다. 처음 접속에서 자동 신뢰하지 않습니다.';
  }
  if (!between(f.maxFileMb, 1, 102400)) return '최대 파일 크기는 1~102,400MB입니다.';
  if (!between(f.tempQuotaMb, 1, 1048576)) return '임시 저장 상한을 확인하세요.';
  if (Number(f.tempQuotaMb) < Number(f.maxFileMb)) return '임시 저장 상한은 최대 파일 크기 이상이어야 합니다.';
  if (!between(f.concurrency, 1, 8)) return '동시 전송 수는 1~8입니다.';
  if (!between(f.timeoutSec, 5, 3600)) return '전송 제한 시간은 5~3,600초입니다.';
  return null;
}
/** 프로토콜에 해당하지 않는 칸은 저장하지 않는다(선택적 구성, §8.0). */
export function normalizedFile(p: JobProtocol, f: FileFields): FileFields {
  return {
    ...f,
    root: p === 'LOCAL_FILE' ? '' : f.root,
    credentialRef: p === 'LOCAL_FILE' ? '' : f.credentialRef,
    hostKey: p === 'SFTP' ? f.hostKey : ''
  };
}
/** 상세 화면 사실(프로토콜 구역). */
export function jobAdapterFacts(p: JobProtocol, endpoint: string, a: {jdbc?: JdbcFields; file?: FileFields}): (readonly [string, string])[] {
  if (p === 'JDBC' && a.jdbc)
    return [
      ['DB 종류', a.jdbc.dbKind],
      ['JDBC URL', endpoint],
      ['Driver', a.jdbc.driverRef],
      ['접속 계정', a.jdbc.credentialRef + ' · 원문은 다시 볼 수 없음'],
      ['연결 풀', `최대 ${a.jdbc.poolMax}개 · 획득 대기 ${a.jdbc.acquireMs}ms · Adapter 전용`],
      ['조회 제한 시간', a.jdbc.queryTimeoutSec + '초'],
      ['권한', a.jdbc.readOnly ? '읽기 전용 계정' : '읽기·쓰기']
    ];
  if (a.file)
    return [
      [p === 'LOCAL_FILE' ? '기준 디렉터리' : '서버', endpoint],
      ...(p === 'LOCAL_FILE' ? [] : ([['원격 기본 디렉터리', a.file.root], ['계정', a.file.credentialRef + ' · 원문은 다시 볼 수 없음']] as const)),
      ...(p === 'SFTP' ? ([['호스트 키', a.file.hostKey]] as const) : []),
      ['파일 상한', `최대 ${a.file.maxFileMb}MB · 임시 저장 ${a.file.tempQuotaMb}MB`],
      ['동시 전송', a.file.concurrency + '개 · 제한 시간 ' + a.file.timeoutSec + '초 · 스트리밍 전송']
    ];
  return [];
}
