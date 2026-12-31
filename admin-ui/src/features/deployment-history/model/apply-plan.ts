/**
 * 설정 적용 방식과 순차 적용 가능 여부(04 U86).
 *
 * - 전체 동시 적용(기본): 모든 게이트웨이 인스턴스가 새 버전을 먼저 준비·검증하고(실패하면 아무 인스턴스도 바꾸지 않음),
 *   운영 버전을 DB에서 전환한 뒤 각 인스턴스가 원자 교체한다. 단순 병렬 요청이 아니다.
 * - 순차 적용: 한 대씩 준비 → 교체 → 확인(적용 확인 + 상태 정상) 후 다음 인스턴스로 간다. 실패하면 다음 인스턴스 적용을 멈추고
 *   나머지는 이전 버전을 유지한다('부분 적용' → 실패 인스턴스만 재적용 또는 롤백).
 * - 특정 인스턴스에만 새 버전을 영구 적용하는 방식은 두지 않는다(같은 거래가 인스턴스에 따라 다르게 처리됨).
 *
 * 순차 적용 중에는 두 버전이 잠시 함께 운영된다. 그래서 버전이 섞이면 안 되는 변경은 순차 적용을 막고 이유를 보인다.
 * 서버도 같은 판정으로 다시 거절한다(화면 판정을 믿지 않음).
 */
export type ApplyMode = 'ALL' | 'ROLLING';

/** 적용할 변경 한 건: 메뉴(화면 ID)·설정 ID·변경 구분. */
export interface ApplyChange {
  readonly route: string;
  readonly id: string;
  /** 신규 등록 · 수정 · 사용 중지 · 사용 재개 · 삭제 */
  readonly kind: string;
}

/** 꺼지거나 사라지는 변경: 일부 인스턴스만 받으면 같은 요청이 인스턴스에 따라 처리되거나 거절된다. */
const removing = (c: ApplyChange) => c.kind === '삭제' || c.kind === '사용 중지';

/**
 * 버전이 섞이면 안 되는 변경 규칙. 메뉴 단위로 판정하며, 이유는 운영자가 읽는 문장이다.
 * 규칙을 늘릴 때는 '두 버전 공존 중 거래 결과·보안·한도가 달라지는가'로만 판단한다.
 */
const rules: readonly {readonly match: (c: ApplyChange) => boolean; readonly why: string}[] = [
  {
    match: c => c.route === 'traffic-control',
    why: '호출량·부하 한도는 모든 인스턴스가 같은 전역 한도를 나눠 씁니다. 버전이 섞이면 인스턴스마다 다른 한도로 허가해 전체 한도가 틀어집니다.'
  },
  {
    match: c => c.route === 'communication-policies',
    why: '통신·비동기 설정이 섞이면 비동기 응답(Callback)이 다른 버전의 인스턴스로 돌아와 제한 시간·재시도 판단이 달라집니다.'
  },
  {
    match: c => ['auth-policies', 'scopes', 'clients'].includes(c.route),
    why: '인증·권한 변경이 섞이면 같은 Client가 어떤 인스턴스에서는 허용되고 다른 인스턴스에서는 거절됩니다.'
  },
  {
    match: c => (c.route === 'apis' || c.route === 'jobs' || c.route === 'adapters') && removing(c),
    why: '거래·Adapter를 끄거나 지우는 변경이 섞이면 같은 요청이 인스턴스에 따라 처리되거나 거절됩니다.'
  }
];

/** 순차 적용을 막는 이유(중복 제거, 해당 설정 ID 포함). 빈 배열이면 순차 적용 가능. */
export function rollingBlockers(changes: readonly ApplyChange[]): readonly string[] {
  const out = new Map<string, string[]>();
  for (const c of changes)
    for (const r of rules)
      if (r.match(c)) {
        out.set(r.why, [...(out.get(r.why) || []), c.id]);
        break;
      }
  return [...out].map(([why, ids]) => `${ids.slice(0, 3).join(', ')}${ids.length > 3 ? ` 외 ${ids.length - 3}건` : ''}: ${why}`);
}

/** 적용 전에 보이는 서비스 영향 안내(재시작 없음·진행 거래·신규 거래·순차 중 공존 등). */
export function applyImpactNotes(mode: ApplyMode, changes: readonly ApplyChange[]): readonly string[] {
  const notes = [
    '재시작 없이 적용합니다. 처리 중인 거래는 시작할 때의 설정 버전으로 끝나고, 새 거래부터 바뀐 버전을 씁니다.',
    mode === 'ALL'
      ? '모든 인스턴스가 새 버전을 먼저 준비·검증합니다. 한 대라도 준비에 실패하면 어떤 인스턴스도 바꾸지 않고 이전 버전으로 계속 처리합니다.'
      : '한 대씩 적용하고 정상인지 확인한 뒤 다음 인스턴스로 갑니다. 실패하면 다음 인스턴스 적용을 멈추고 나머지는 이전 버전을 유지합니다(부분 적용).'
  ];
  if (mode === 'ROLLING' && changes.some(c => c.kind === '신규 등록'))
    notes.push('순차 적용 중에는 새로 등록한 거래·설정이 아직 바뀌지 않은 인스턴스에서는 없는 것으로 처리됩니다. 호출 시작은 적용 완료 후로 안내하세요.');
  if (changes.some(c => c.route === 'adapters' && c.kind === '수정'))
    notes.push('TCP Server 수신 포트가 바뀌면 새 수신을 먼저 연 뒤 기존 수신을 정리합니다. 그 설정의 신규 연결이 잠시 거절될 수 있습니다. HTTP 수신은 업무 Connector를 함께 써서 끊기지 않습니다.');
  if (changes.some(c => c.kind === '삭제' || c.kind === '사용 중지'))
    notes.push('삭제·사용 중지한 거래·설정은 적용 후 새 요청을 거절합니다. 처리 중인 거래는 끝까지 처리합니다.');
  return notes;
}

/** 재기동·복귀 인스턴스가 읽는 버전 안내: 재기동은 적용이 아니다. */
export const restartRule =
  '재기동하거나 장애에서 돌아온 인스턴스는 승인만 된(적용 전) 변경을 읽지 않습니다. DB의 현재 운영 버전(순차 적용 중이면 그 인스턴스에 배정된 버전)을 적재하고 일치를 확인한 뒤에만 거래를 받습니다.';
