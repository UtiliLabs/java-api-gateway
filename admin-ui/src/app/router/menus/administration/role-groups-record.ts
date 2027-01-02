import type {Row} from '../../../../shared/api/ui-port';
import {ScreenSpec} from '../../../../shared/ui/forms/record-spec';
import {nameField, useField, describe} from '../common-fields';

/* ── 권한 그룹 관리(A.27 RBAC-05~09·COPY·ENABLE): 저장 즉시 권위 반영, 업무 설정 동기화 대상 아님 ── */
import {isInstalledGroup} from '../../../../shared/auth/built-in-groups';
const accounts = (r: Row) => Number(r[2]) || 0;
/** 권한 그룹 관리의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const roleGroups: ScreenSpec = {
  editable: true,
  description: '메뉴·버튼 권한 묶음입니다. 권한은 상세의 [메뉴·버튼 권한] 표에서 정합니다.',
  form: [
    {key: 'id', label: '그룹 ID', kind: 'id', column: 0, section: '기본 정보'},
    nameField('그룹 이름'),
    {...useField, column: 3, initial: '사용', hint: '미사용 그룹에 속한 계정은 이 그룹의 권한을 쓸 수 없습니다.', section: '기본 정보'},
    {key: 'environment', label: '관리 환경', kind: 'readonly', section: '기본 정보',
      initial: lists => lists['management-environment']?.[0]?.[0] || '', hint: '현재 접속한 환경의 그룹만 관리합니다.'},
    {...describe, maxLength: 2000, section: '기본 정보'}
  ],
  actions: [
    {
      id: 'preview',
      label: '권한 미리보기',
      group: '확인',
      reason: false,
      help: '이 그룹만 받았을 때 행위별로 쓸 수 있는 메뉴를 요약합니다(거부 우선).',
      effect: '실효 권한 요약을 보여 줍니다.'
    },
    {
      id: 'apply-status',
      label: '권한 반영 상태 확인',
      group: '확인',
      reason: false,
      help: '마지막 권한 변경이 모든 인스턴스의 세션 검사에 반영됐는지 확인합니다.',
      effect: '인스턴스별 반영 결과를 보여 줍니다.'
    },
    {
      id: 'disable',
      label: '사용 중지',
      group: '사용 상태',
      danger: true,
      appliesTo: r => r[3] === '사용',
      help: '그룹을 미사용으로 바꿉니다. 속한 계정은 즉시 이 그룹의 권한을 잃습니다.',
      effect: '모든 인스턴스에서 즉시 권한을 회수합니다.',
      blockedBy: r =>
        r[0] === 'ADMIN'
          ? '시스템 관리자 그룹은 중지할 수 없습니다(마지막 관리자 보호).'
          : accounts(r) > 0
          ? `계정 ${accounts(r)}개가 이 그룹을 사용 중입니다. [사용자 관리]에서 계정의 권한 그룹을 먼저 바꾸세요.`
          : ''
    },
    {
      id: 'enable',
      label: '재사용',
      group: '사용 상태',
      appliesTo: r => r[3] !== '사용',
      help: '중지한 그룹을 다시 사용합니다. 현재 권한 규칙으로 다시 검증한 뒤 효력이 생깁니다.',
      effect: '그룹을 사용으로 바꿉니다.'
    },
    {
      id: 'delete',
      label: '삭제',
      group: '사용 상태',
      danger: true,
      reauth: true,
      help: '더 쓰지 않는 그룹을 삭제합니다. 작업 이력의 과거 기록은 그대로 남습니다.',
      effect: '그룹을 폐기하고 다시 사용할 수 없게 합니다.',
      blockedBy: r =>
        isInstalledGroup(r)
          ? '기본 제공 그룹은 삭제할 수 없습니다. 쓰지 않으려면 [사용 중지]하세요.'
          : accounts(r) > 0
          ? `계정 ${accounts(r)}개가 이 그룹을 사용 중입니다. 계정을 다른 그룹으로 옮긴 뒤 삭제하세요.`
          : ''
    }
  ]
};
