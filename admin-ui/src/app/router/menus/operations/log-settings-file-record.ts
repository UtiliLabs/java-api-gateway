import {Lists, ScreenSpec, Values} from '../../../../shared/ui/forms/record-spec';
import {ids} from '../common-fields';

/** 수준 변경을 허용하는 최대 DEBUG 시간(지나면 각 노드가 스스로 이전 수준으로 돌아간다, core-engine §8.17). */
const debugWindowMs = 24 * 3600_000;
/** 파일 로그 대상 후보: 구분에 맞는 등록 대상만(서버 목록). */
const logTargets = (l: Lists, v: Values) =>
  v.kind === 'Adapter'
    ? ids(l, 'adapters')
    : v.kind === '처리 단계 거래'
      ? ids(l, 'jobs')
      : v.kind === '인스턴스'
        ? ids(l, 'instances')
        : v.kind === '환경 공통'
          ? ['JAG-GATEWAY']
          : [];

/** 파일 로그의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const fileLogs: ScreenSpec = {
  editable: true,
  description: 'Adapter·처리 단계 거래·인스턴스별 파일 로그 수준을 바꿉니다. 저장하면 재기동 없이 바로 반영됩니다.',
  form: [
    {key: 'kind', label: '대상 구분', kind: 'select', required: true, column: 1, fixedOnEdit: true, codeGroup: 'LOG_TARGET_KIND', hint: 'Adapter를 고르면 그 Adapter의 수신·송신 통신 설정 단계를, 처리 단계 거래(파일·DB·Polling)를 고르면 선점·청크·파일 단계를 진단 수준으로 기록합니다.'},
    {key: 'id', label: '대상 ID', kind: 'select', required: true, column: 0, fixedOnEdit: true, options: logTargets, hint: '구분을 먼저 고르면 해당 등록 대상만 보입니다.'},
    {key: 'level', label: '설정 레벨', kind: 'select', required: true, column: 2, codeGroup: 'LOG_LEVEL', initial: 'INFO'},
    {
      key: 'until',
      label: 'DEBUG 종료 시각',
      kind: 'datetime',
      when: v => ['DEBUG', 'TRACE'].includes(v.level),
      hint: '선택. 지나면 각 인스턴스가 이전 수준으로 스스로 돌아갑니다(최대 24시간).',
      check: v => {
        if (!v.until) return '';
        const left = Date.parse(v.until) - Date.now();
        return left > 0 && left <= debugWindowMs ? '' : '종료 시각은 지금부터 24시간 이내로 고르세요.';
      },
      section: '진단'
    },
    {key: 'bodyKb', label: '전문 기록 상한', kind: 'number', unit: 'KB', min: 0, max: 64, initial: '4', when: v => ['DEBUG', 'TRACE'].includes(v.level), hint: '0이면 Header·Body를 남기지 않습니다. 비밀번호·토큰·키·인증정보는 어떤 수준에서도 기록하지 않습니다.', section: '진단'},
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
      label: '즉시 복귀',
      group: '조치',
      reason: false,
      appliesTo: r => r[1] !== '환경 공통',
      help: '이 대상의 직접 지정을 없애고 상위 수준(환경 공통·Adapter)을 다시 따르게 합니다.',
      effect: '모든 인스턴스가 상속 수준으로 바로 돌아갑니다.'
    }
  ]
};
