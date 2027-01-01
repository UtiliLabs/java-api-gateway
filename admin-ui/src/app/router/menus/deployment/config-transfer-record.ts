import {ScreenSpec} from '../../../../shared/ui/forms/record-spec';
import {state} from '../common-fields';

/** 설정 이관 관리의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const transfer: ScreenSpec = {
  editable: false,
  description: '환경 사이(개발 → 검증 → 운영)로 설정을 옮깁니다. 비밀값은 패키지에 포함되지 않습니다.',
  createVariants: [
    {label: '내보내기', title: '설정 내보내기', preset: {direction: '내보내기'}},
    {label: '가져오기', title: '설정 가져오기', preset: {direction: '가져오기'}}
  ],
  form: [
    {key: 'direction', label: '작업', kind: 'readonly'},
    {key: 'from', label: '원본 환경', kind: 'select', required: true, codeGroup: 'ENV', initial: '개발', when: v => v.direction === '내보내기'},
    {key: 'to', label: '대상 환경', kind: 'select', required: true, codeGroup: 'ENV', initial: '검증'},
    {key: 'menus', label: '대상 메뉴', kind: 'multi', required: true, when: v => v.direction === '내보내기', codeGroup: 'TRANSFER_SCOPE'},
    {key: 'refs', label: '참조 설정 포함', kind: 'select', required: true, codeGroup: 'TRANSFER_REFS', initial: '포함', when: v => v.direction === '내보내기', hint: '선택한 설정이 참조하는 정책·Adapter를 함께 넣습니다.'},
    {key: 'file', label: '패키지 파일', kind: 'file', required: true, when: v => v.direction === '가져오기', hint: '내보내기로 만든 .jagpkg 파일'},
    {key: 'conflict', label: '충돌 처리', kind: 'select', required: true, codeGroup: 'TRANSFER_CONFLICT', initial: '충돌 시 중단', when: v => v.direction === '가져오기', hint: '기존 운영 설정을 덮어쓰지 않습니다.'},
    {key: 'secretCheck', label: '비밀값(Secret·개인키)은 포함되지 않으며 대상 환경에서 다시 등록해야 함을 확인했습니다', kind: 'check', required: true}
  ],
  actions: [
    {id: 'revalidate', label: '다시 검증', group: '검증', reason: false, help: '대상 환경의 현재 설정과 참조·버전 충돌을 다시 확인합니다.', effect: '검증 결과를 갱신합니다.'},
    {id: 'diff', label: '충돌 비교', group: '검증', reason: false, help: '패키지와 대상 환경 설정의 차이를 항목별로 보여 줍니다.', effect: '추가·변경·충돌 건수를 보여 줍니다.'},
    {id: 'stage', label: '변경 저장', group: '반영', help: '검증된 패키지를 대상 환경의 변경으로 저장합니다. 승인·적용 후 반영됩니다.', effect: '변경을 저장하고 승인 관리로 보냅니다.', blockedBy: r => (state(r) !== '검증 완료' ? '검증 완료된 패키지만 변경으로 저장할 수 있습니다.' : '')}
  ]
};
