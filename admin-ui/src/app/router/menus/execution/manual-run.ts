import type {ActionSpec, FieldSpec} from '../../../../shared/ui/forms/record-spec';
import {internalRunBlock, targetSource, secretLiteral} from './process-fields';
import {requestFields} from './schedules-record';

/** 실행할 거래의 적용본을 기준으로 입력을 표시한다. 예약 식별자와 회차는 받지 않는다. */
export function manualRun(process: boolean): ActionSpec {
  const params: FieldSpec = {
    key: 'params', label: '파라미터 값', kind: 'textarea', maxLength: 500,
    placeholder: 'limit=1000', hint: '거래에 선언된 이름=값을 한 줄에 하나씩 입력하세요. 업무일자는 위 날짜를 사용합니다.',
    check: v => secretLiteral(v.params || '') ? '비밀 원문은 입력할 수 없습니다.' : ''
  };
  return {
    id: 'run-manual', label: '지금 실행', group: '실행', reauth: true,
    submitLabel: values => values.saveParams === 'Y' ? '저장 후 지금 실행' : '이번만 실행',
    help: '스케줄 없이 적용된 거래를 한 번 실행합니다. 실제 업무 데이터가 변경될 수 있습니다.',
    effect: '예약은 변경되지 않습니다.',
    blockedBy: (row, lists) => {
      const active = lists['manual-trades']?.find(item => item[0] === row[0]);
      if (!active || !targetSource(lists, row[0])) return '적용된 거래를 확인할 수 없습니다. 거래 상태와 적용 여부를 확인하세요.';
      if (active[2]) return active[2];
      if (process && (row[6] !== '사용' || row[7] !== '적용 완료')) return '사용 중이며 적용 완료된 거래만 실행할 수 있습니다.';
      return internalRunBlock(lists, row[0]);
    },
    confirmation: (row, lists) => ({
      impact: [row[2] + ' → ' + row[process ? 4 : 3], lists['manual-trades']?.find(item => item[0] === row[0])?.[3]]
        .filter(Boolean).join(' · '),
      expected: {appliedVersion: lists['manual-trades']?.find(item => item[0] === row[0])?.[1] || '', targetSource: targetSource(lists, row[0])}
    }),
    fields: [
      {key: 'bizDate', label: '업무일자', kind: 'date', required: true},
      ...(process ? [params] : requestFields.map(field => ({...field, hint: field.hint?.replace(' {scheduleId}', '')}))),
      {key: 'saveParams', label: '저장 후 지금 실행', kind: 'check',
        when: v => process || v.targetSource === 'HTTP',
        hint: '개인 파라미터만 저장합니다.'}
    ]
  };
}
