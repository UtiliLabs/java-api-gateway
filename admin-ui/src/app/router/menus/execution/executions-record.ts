import {ScreenSpec} from '../../../../shared/ui/forms/record-spec';
import {runStates} from './process-fields';

/** 실행 현황 조회의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const executions: ScreenSpec = {
  actions: [
    {id: 'stop', label: '중지', group: '실행 제어', danger: true, help: '다음 청크·파일부터 멈춥니다. 이미 보낸 외부 거래는 되돌리지 않습니다.', effect: '실행 상태를 "중지 요청"으로 바꾸고 현재 청크가 끝나면 멈춥니다.', appliesTo: r => ['실행 중', '대기'].includes(runStates(r)), blockedBy: r => (runStates(r) !== '실행 중' ? '실행 중인 건만 중지합니다.' : '')},
    {id: 'cancel', label: '취소', group: '실행 제어', danger: true, help: '아직 시작하지 않은 실행 건을 취소합니다.', effect: '실행하지 않고 "취소"로 기록합니다.', appliesTo: r => ['예정', '대기'].includes(runStates(r))},
    {
      id: 'retry',
      label: '재처리',
      group: '복구',
      reauth: true,
      help: '실패·결과 불명 범위만 골라 새 실행 건으로 다시 처리합니다. 원 실행과 연결되고 같은 중복 방지 엔진을 씁니다.',
      effect: '재처리 실행 건(RUN-)을 만들고 원 실행 ID를 기록합니다. 결과 불명은 먼저 대상과 대사합니다. 이미 성공한 TGT 작업은 다시 하지 않습니다.',
      appliesTo: r => ['부분 성공', '실패', '결과 불명', '재처리 대기', '중지'].includes(runStates(r)),
      fields: [
        {key: 'scope', label: '재처리 범위', kind: 'select', required: true, codeGroup: 'RETRY_SCOPE'},
        {key: 'checked', label: '대상 시스템 상태와 원인 해소를 확인했습니다', kind: 'check', required: true}
      ]
    },
    {id: 'confirm-unknown', label: '결과 불명 확인', group: '복구', help: '대상 시스템에서 확인한 결과를 기록합니다. 근거 없이 성공·실패로 바꾸지 않습니다.', effect: '확인 결과와 근거를 실행 건에 기록합니다(원 기록은 보존).', appliesTo: r => runStates(r) === '결과 불명', fields: [{key: 'result', label: '대상 시스템 확인 결과', kind: 'select', required: true, codeGroup: 'UNKNOWN_CONFIRM'}, {key: 'evidence', label: '확인 근거', kind: 'text', required: true, maxLength: 200, placeholder: 'DW 담당 확인 · run_id 기준 500건 존재'}]},
  ]
};
