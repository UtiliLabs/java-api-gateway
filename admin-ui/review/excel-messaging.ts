import {adapterTypeCode} from '../src/shared/config/id-standards';
import {
  Protocol,
  approvedProtocols,
  isProtocol,
  defaultMessaging,
  validateMessaging,
  validateRoute,
  routeConflict,
  MessagingFields,
  ApiRouteDraft
} from './messaging-model';
/** Stage A: M01/M02의 조건부 열과 검토용 행. 서버 XLSX 파서/권위 스키마가 아니다. */
export type Shape = {route: string; source: Protocol; target: Protocol; edit: boolean};
export type Field = {key: string; title: string; required: boolean; example: string; note?: string};
const f = (key: string, title: string, example = '', required = true, note?: string): Field => ({
  key,
  title,
  example,
  required,
  note
});
export const messagingExcelRoute = (r: string) => ['adapters', 'adapters-tgt', 'apis'].includes(r);
export const protocols: readonly Protocol[] = approvedProtocols;
const validShape = (s: Shape) =>
  messagingExcelRoute(s.route) && isProtocol(s.source) && isProtocol(s.target) && typeof s.edit === 'boolean';
export function fields(s: Shape): Field[] {
  if (!validShape(s)) throw Error('지원하지 않는 업무 프로토콜 또는 Excel 양식입니다.');
  const api = s.route === 'apis',
    src = s.route === 'adapters',
    p = src ? s.source : s.target;
  const common = [f('id', api ? 'API ID' : 'Adapter ID', 'EXAMPLE-01'), f('name', '이름', '예시 연계')];
  if (s.edit) common.push(f('revision', '기존 revision', '25'));
  if (api)
    return [
      ...common,
      f('sourceId', 'SRC 참조', adapterTypeCode('adapters', s.source) + '-EXM-001'),
      f('sourceRevision', 'SRC revision', '25'),
      f('targetId', 'TGT 참조', adapterTypeCode('adapters-tgt', s.target) + '-EXM-001'),
      f('targetRevision', 'TGT revision', '25'),
      ...(s.source === 'HTTP'
        ? [f('method', 'HTTP Method', 'POST'), f('sourcePath', '수신 상대 경로', '/orders')]
        : [
            f('sourcePath', '등록된 Topic/Queue', 'orders.in'),
            f('principalRef', '업무 인가 참조', 'AUTH-BUSINESS-01'),
            f('matchKind', '경로 조건', 'NONE', true, 'NONE/HEADER/KEY(Kafka)/PROPERTY(RabbitMQ)'),
            f('matchName', '조건 이름', '', false, '조건형 중 KEY 제외 필수'),
            f('matchValue', '조건 값', '', false, '조건형 필수'),
            f('priority', '조건 순위', '', false, '조건형 양의 정수')
          ]),
      ...(s.target === 'HTTP' ? [f('targetPath', '대상 상대 경로', '/receive')] : []),
      ...(s.source === 'HTTP' && s.target === 'HTTP' ? [f('transferType', '전송 유형', 'GENERAL')] : []),
      ...(s.source === 'HTTP'
        ? [f('processingMode', '처리 방식', 'SYNC'), f('asyncPolicyRef', '비동기 정책 참조', '', false, 'ASYNC만 필수')]
        : []),
      f('description', '변경 사유', '검토용')
    ];
  return [
    ...common,
    f('protocol', '프로토콜', p),
    f(
      'endpoint',
      p === 'HTTP' ? (src ? 'Bind 주소' : '대상 Endpoint') : 'Broker 주소 목록',
      p === 'HTTP'
        ? src
          ? '0.0.0.0:8443'
          : 'https://target.example.invalid:8443'
        : 'broker.example.invalid:' + (p === 'KAFKA' ? '9093' : '5671')
    ),
    ...(p === 'HTTP'
      ? []
      : [
          f(
            'destination',
            p === 'KAFKA' ? 'Topic' : src ? 'Queue' : 'Exchange',
            src ? 'orders.in' : 'orders.out',
            p === 'KAFKA' || src
          ),
          ...(p === 'KAFKA'
            ? src
              ? [
                  f('group', 'Consumer Group', 'jag-orders'),
                  f('offset', '초기 위치', 'none'),
                  f('workers', '한 대 Consumer 수', '1'),
                  f('batch', 'Batch 건수', '1')
                ]
              : [f('keyMode', 'Key 정책', 'NONE')]
            : [
                f('vhost', 'Virtual host', '/'),
                ...(src
                  ? [f('workers', '한 대 Consumer 수', '1'), f('prefetch', 'Prefetch', '1')]
                  : [f('routingKey', 'Routing key', 'orders.out', false)])
              ]),
          f('tls', 'TLS 사용', 'true'),
          f('credentialRef', '인증 자산 참조', 'CRED-01', false),
          f('certificateRef', 'Trust 자산 참조', 'TRUST-01', false, 'TLS 사용 시 필수'),
          f('timeout', '확인 제한 시간 (ms)', '30000'),
          f('retry', '최대 안전 재시도', '0'),
          f('deadLetter', 'DLQ/DLT 참조', '', false),
          f('ordering', '순서 정책', 'DEFAULT')
        ])
  ];
}
export type Row = Record<string, string>;
export function exampleRows(s: Shape): Row[] {
  return [1, 2].map(i => {
    const r = Object.fromEntries(fields(s).map(x => [x.key, x.example]));
    r.id = 'EXAMPLE-0' + i;
    if (s.route === 'apis') {
      r.sourcePath = s.source === 'HTTP' ? '/orders/' + i : 'orders.in';
      if (s.source !== 'HTTP') {
        r.matchKind = 'HEADER';
        r.matchName = 'x-business';
        r.matchValue = String(i);
        r.priority = '100';
      }
    } else if (s.route === 'adapters' && r.protocol === 'HTTP') {
      r.endpoint = '0.0.0.0:' + String(8442 + i);
    }
    return r;
  });
}
export interface RowError {
  row: number;
  field: string;
  message: string;
}
export function validateRows(s: Shape, rows: Row[]): RowError[] {
  if (!validShape(s))
    return [{row: 2, field: 'protocol', message: '지원하지 않는 업무 프로토콜 또는 Excel 양식입니다.'}];
  const errors: RowError[] = [],
    spec = fields(s),
    allowed = new Set(spec.map(x => x.key)),
    ids = new Set<string>(),
    routes: ApiRouteDraft[] = [];
  const api = s.route === 'apis',
    src = s.route === 'adapters',
    p = src ? s.source : s.target;
  for (let n = 0; n < rows.length; n++) {
    const raw = rows[n],
      r: Row = Object.fromEntries(spec.map(v => [v.key, typeof raw[v.key] === 'string' ? raw[v.key] : ''])),
      err = (field: string, message: string) => errors.push({row: n + 3, field, message});
    for (const k of Object.keys(raw)) if (!allowed.has(k)) err(k, '선택 유형에서 허용되지 않거나 보호된 열입니다.');
    for (const v of spec) {
      if (v.required && !r[v.key].trim()) err(v.key, '필수값을 입력하세요.');
      if (raw[v.key] != null && typeof raw[v.key] !== 'string') err(v.key, '문자열 예시 값만 허용합니다.');
    }
    if (!/^[A-Za-z0-9_.:-]{1,64}$/.test(r.id || '') || ids.has(r.id)) err('id', '잘못되었거나 중복된 ID입니다.');
    ids.add(r.id);
    if (s.edit && r.revision !== '25') err('revision', '예시 기존 revision 불일치. 최신 상태를 다시 조회하세요.');
    if (api) {
      if (
        r.sourceId !== adapterTypeCode('adapters', s.source) + '-EXM-001' ||
        r.targetId !== adapterTypeCode('adapters-tgt', s.target) + '-EXM-001' ||
        r.sourceRevision !== '25' ||
        r.targetRevision !== '25'
      )
        err('sourceId/targetId', '선택 조합의 활성 예시 참조 및 revision과 일치해야 합니다.');
      if (s.source !== 'HTTP' && r.sourcePath !== 'orders.in')
        err('sourcePath', '등록된 예시 원천 Topic/Queue가 아닙니다.');
      const d = {...r, mode: s.edit ? '수정' : '등록'} as unknown as ApiRouteDraft;
      const invalid = validateRoute(d, s.source, s.target);
      if (invalid) err('route', invalid);
      if (d.processingMode === 'ASYNC' && d.asyncPolicyRef !== 'ASY-COM-001')
        err('asyncPolicyRef', '활성 예시 비동기 정책 참조를 선택하세요.');
      if (
        s.source !== 'HTTP' &&
        ((r.matchKind === 'NONE' && [r.matchName, r.matchValue, r.priority].some(Boolean)) ||
          (r.matchKind === 'KEY' && r.matchName))
      )
        err('matchKind', '조건 유형에 해당하지 않는 값은 제외해야 합니다.');
      if (routes.some(a => routeConflict(a, d, s.source))) err('route', '동일 원천 경로 조건 충돌');
      routes.push(d);
    } else {
      if (r.protocol !== p) err('protocol', '양식의 프로토콜과 일치해야 합니다. 수정 시 유형은 불변입니다.');
      if (p === 'HTTP') {
        // HTTP 원문 고급 열 및 실제 listener/endpoint 검증은 기존 02 계약을 별도로 적용한다.
        if (
          src
            ? !/^(?:[A-Za-z0-9.-]+|\[[0-9a-fA-F:]+\]):\d{1,5}$/.test(r.endpoint || '') ||
              Number((r.endpoint || '').split(':').pop()) < 1 ||
              Number((r.endpoint || '').split(':').pop()) > 65535
            : !/^https?:\/\/[^\s/@]+(?::\d+)?(?:\/[^\s]*)?$/.test(r.endpoint || '')
        )
          err('endpoint', 'HTTP 연결 주소 예시 형식을 확인하세요.');
      } else {
        if (!['true', 'false'].includes(r.tls)) err('tls', 'true 또는 false만 허용합니다.');
        if (p === 'KAFKA' && src && !['none', 'earliest', 'latest'].includes(r.offset))
          err('offset', '초기 위치 enum 오류');
        if (p === 'KAFKA' && !src && !['NONE', 'APPROVED_POLICY'].includes(r.keyMode))
          err('keyMode', 'Key 정책 enum 오류');
        if (!['DEFAULT', 'SERIAL'].includes(r.ordering)) err('ordering', '순서 정책 enum 오류');
        if (r.tls === 'false' && r.certificateRef)
          err('certificateRef', 'TLS 미사용 시 Trust 참조를 제외합니다. 실제 보안 정책은 별도 검증합니다.');
        const m = {...defaultMessaging(), ...r, tls: r.tls === 'true'} as unknown as MessagingFields;
        const invalid = validateMessaging(p, src, r.endpoint || '', m);
        if (invalid) err('messaging', invalid);
      }
    }
  }
  return errors;
}
