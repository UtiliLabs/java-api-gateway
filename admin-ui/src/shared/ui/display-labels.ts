/** UI 표시 전용. 권위 코드, 입력값, 식별자 및 export 원본은 변경하지 않는다. */
const labels: Record<string, string> = {
  Generation: '설정 버전',
  Revision: '변경 버전',
  ACK: '인스턴스 적용 현황',
  NORMAL: '정상 처리',
  CLOSED: '정상 처리',
  OPEN: '자동 차단',
  HALF_OPEN: '복구 확인 중',
  RECOVERING: '복구 중',
  LIMIT: '처리량 제한',
  WARN: '주의'
};
/** 열 제목 전용 별칭. 화면 간 같은 의미의 열 이름을 하나로 맞춘다(값에는 적용하지 않음). */
const headings: Record<string, string> = {
  사용: '사용 여부',
  적용: '적용 상태',
  '노드 적용': '인스턴스 적용',
  노드: '적용 인스턴스',
  발급시간: '발급일시',
  만료시간: '만료일시',
  동기화: '설정 적용'
};
export function headingLabel(value: string) {
  return headings[value] || labels[value] || value;
}
export function stateLabel(value: string, field: string) {
  // 적용 레벨의 WARN은 장애 주의 상태가 아니라 파일 로거가 사용하는 수준 이름이다.
  if (field === '적용 레벨' || !/상태|결과|통제|처리|적용|동기화/.test(field)) return value;
  if (value === 'UNKNOWN') return /거래|결과/.test(field) ? '결과 불명' : '상태 미확인';
  if (value === 'PENDING') return /적용|동기화/.test(field) ? '적용 대기' : '처리 대기';
  return labels[value] || value;
}
export function stateTone(value: string) {
  return /^(장애|실패|거부|반려|자동 차단|차단|일부 적용 실패|부분 적용|적용 실패|검증 실패|결과 불명|결과 미확인|잠금|만료|폐기)$/.test(value)
    ? 'danger'
    : /^(주의|일부 장애|처리량 제한|복구 중|복구 확인 중|처리 대기|적용 대기|적용 진행 중|승인 신청 전|변경 저장|승인 대기|검증 대기|예약|진행 중|실행 중|대기|부분 성공|재처리 대기|중지 요청|만료 임박|결과 전달 실패|상태 미확인|불일치|Drain)$/.test(value)
      ? 'warning'
      : /^(정상|정상 처리|성공|사용|활성|승인|승인 완료|적용 완료|전체 적용 완료|롤백 완료|완료|유효|표시|일치|최신)$/.test(value)
        ? 'good'
        : 'neutral';
}
