import {Lists, ScreenSpec, Values} from '../../../../shared/ui/forms/record-spec';
import {ids} from '../common-fields';

/** 파일 로그 대상 후보: 구분에 맞는 등록 대상만(서버 목록). */
const logTargets = (l: Lists, v: Values) =>
  v.kind === 'Adapter'
    ? ids(l, 'adapters')
    : v.kind === '인스턴스'
        ? ids(l, 'instances')
        : v.kind === '환경 공통'
          ? ['JAG-GATEWAY']
          : [];

/** 파일 로그의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const fileLogs: ScreenSpec = {
  editable: true,
  description: '환경 공통·인스턴스·Adapter별 파일 로그 수준을 설정합니다.',
  form: [
    {key: 'kind', label: '대상 구분', kind: 'select', required: true, column: 1, fixedOnEdit: true, options: (_lists, values, codes) => (codes?.LOG_TARGET_KIND ?? []).filter(c => c.code === 'NODE' || c.code === 'ADAPTER' || (c.code === 'ENV' && values.kind === c.name)).map(c => c.name), hint: 'Adapter 설정은 해당 통신의 진단 로그에 적용됩니다.'},
    {key: 'id', label: '대상 ID', kind: 'select', required: true, column: 0, fixedOnEdit: true, options: logTargets, hint: '구분을 먼저 고르면 해당 등록 대상만 보입니다.'},
    {key: 'level', label: '설정 레벨', kind: 'select', required: true, column: 2, codeGroup: 'LOG_LEVEL', initial: 'INFO'},
    // 파일 보존·정리(FL04 · C86): 인스턴스마다 자기 로그 폴더를 정리하므로 환경 공통 한 곳에서만 정한다.
    {key: 'retentionDays', label: '파일 보존 기간', kind: 'number', unit: '일', required: true, min: 1, max: 365, initial: '30', when: v => v.kind === '환경 공통', hint: '이 기간이 지난 로그 파일(압축본 포함)을 정리 시간에 지웁니다. 현재 쓰는 파일은 지우지 않습니다.', section: '보존 · 정리'},
    {key: 'totalGb', label: '총 용량 상한', kind: 'number', unit: 'GB', required: true, min: 1, max: 1000, initial: '20', when: v => v.kind === '환경 공통', hint: '인스턴스별 로그 폴더 합계입니다. 넘으면 보존 기간 안이라도 오래된 파일부터 지웁니다(디스크 보호).', section: '보존 · 정리'},
    {key: 'compress', label: '지난 파일 압축', kind: 'select', required: true, codeGroup: 'USE_YN', initial: '사용', when: v => v.kind === '환경 공통', hint: '날짜가 바뀐 파일을 .gz로 압축합니다.', section: '보존 · 정리'},
    {
      key: 'cleanupTime',
      label: '정리 시간 (KST)',
      kind: 'text',
      required: true,
      maxLength: 5,
      initial: '03:00',
      placeholder: '03:00',
      when: v => v.kind === '환경 공통',
      check: v => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v.cleanupTime || '') ? '' : 'HH:mm 형식(예: 03:00)으로 입력하세요.'),
      hint: '인스턴스마다 하루 1회 자기 로그 폴더를 정리합니다(일자 회전·자정과 별개).',
      section: '보존 · 정리'
    }
  ],
  actions: [
    {
      id: 'revert',
      label: '상속으로 변경',
      group: '조치',
      reason: false,
      appliesTo: r => r[1] !== '환경 공통',
      help: '이 대상의 직접 지정을 없애고 상위 수준(인스턴스·환경 공통)을 다시 따르게 합니다.',
      effect: '동기화 후 상위 수준을 따릅니다.'
    }
  ]
};
