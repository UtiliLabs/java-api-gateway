import type {Row} from '../../../../shared/api/ui-port';
import {ScreenSpec} from '../../../../shared/ui/forms/record-spec';

/**
 * 실행 역할(U29 · jag.node.roles): 같은 WAR을 게이트웨이·관리 겸용, 게이트웨이 전용, 관리 전용 중 하나로 기동한다.
 * 역할은 기동 설정이며 화면에서 바꾸지 않는다(잘못된 전환으로 업무 수신이나 관리 접속이 끊기는 것을 막기 위함).
 */
const adminOnly = (r: Row) => r[6] === '관리 전용';
/* ── 인스턴스 관리(A.15 INS-06~09): 메모리 설정 사본의 정합성 확인·재적재와 운영 조치 ── */
/** 인스턴스 관리의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const instances: ScreenSpec = {
  actions: [
    // 이 인스턴스 설정 맞추기(04 U88 A): 버전이 다르면 이 인스턴스만 재적재한다. 승인된 변경의 적용과 실패 회차 재적용은
    // [설정 적용 관리]의 일이라 여기 두지 않는다. 인스턴스 하나에만 새 버전을 올리는 길은 없다(04 U86).
    {
      id: 'resync',
      label: '재적재',
      group: '이 인스턴스 설정 맞추기',
      help: '이 인스턴스만 현재 운영 설정(DB 기준 활성 버전)을 다시 읽어 메모리 설정을 교체합니다. 재시작하지 않으며 다른 인스턴스·승인 대기 변경에는 영향이 없습니다.',
      effect: '이 인스턴스의 설정을 운영 기준 버전으로 맞추고, 처리 중 거래는 기존 설정으로 끝냅니다.',
      blockedBy: r =>
        adminOnly(r)
          ? '관리 전용 인스턴스는 거래 실행 설정을 메모리에 올리지 않습니다(관리 화면은 DB 운영 기준을 직접 읽음).'
          : r[2] === '장애'
          ? '장애 상태에서는 재적재할 수 없습니다. 복구 후 다시 시도하세요.'
          : r[4] === '일치'
          ? `이미 운영 설정(버전 ${r[3]})과 일치합니다.`
          : ''
    },
    {
      id: 'drain',
      label: 'Drain',
      group: '운영 상태',
      danger: true,
      help: '점검·배포 전에 이 인스턴스가 새 거래를 받지 않게 하고, 처리 중 거래는 끝까지 처리합니다.',
      effect: '새 거래 접수를 멈추고 대기 시간 안에 처리 중 거래를 마칩니다. 진행 중인 원격 업무를 취소하지 않습니다.',
      blockedBy: r => (adminOnly(r) ? '관리 전용 인스턴스는 업무 거래를 받지 않아 Drain 대상이 아닙니다.' : r[2] !== '정상' ? '정상 상태인 인스턴스만 Drain할 수 있습니다.' : ''),
      fields: [{key: 'wait', label: '처리 중 거래 대기 시간', kind: 'number', unit: '초', required: true, min: 10, max: 600, initial: '60'}]
    },
    {
      id: 'rejoin',
      label: '복귀',
      group: '운영 상태',
      help: 'Drain·점검을 마친 인스턴스를 다시 거래 처리에 합류시킵니다. 설정 버전·준비 상태가 맞지 않으면 거절됩니다.',
      effect: '준비 상태를 확인한 뒤 새 거래 접수를 다시 시작합니다.',
      blockedBy: r => (!['Drain', '점검'].includes(r[2]) ? 'Drain·점검 상태에서만 복귀할 수 있습니다.' : r[4] !== '일치' ? '설정이 운영 기준과 달라 복귀할 수 없습니다. 먼저 [재적재]하세요.' : '')
    },
    {
      id: 'diagnose',
      label: '진단 번들',
      group: '진단',
      reason: false,
      help: '장애 분석용 진단 자료(스레드·자원·설정 요약·최근 오류)를 묶어 내려받습니다. 업무 원문·토큰·비밀은 넣지 않습니다.',
      effect: '진단 번들 파일을 만들어 내려받습니다.',
      fields: [
        {key: 'from', label: '수집 시작', kind: 'datetime', required: true},
        {key: 'to', label: '수집 종료', kind: 'datetime', required: true},
        {key: 'items', label: '수집 항목', kind: 'multi', required: true, codeGroup: 'DIAG_ITEM', initial: '스레드 덤프, 자원 사용량, 설정 요약, 최근 오류 로그'}
      ]
    },
    {
      id: 'log-files',
      label: '로그 파일 내려받기',
      group: '진단',
      reauth: true,
      help: '이 인스턴스의 서버 파일 로그(gateway·admin·security·Adapter별)를 기간으로 골라 묶어 내려받습니다. 서버 경로는 입력하지 않고, 서버가 정한 로그 폴더 안의 파일만 읽습니다.',
      effect: '진단 번들과 같은 경로로 파일을 묶어(최대 100 MB) 내려받고, 묶음은 1시간 뒤 자동 삭제합니다. 내려받은 기록은 감사 이력에 남습니다.',
      fields: [
        {key: 'kinds', label: '로그 종류', kind: 'multi', required: true, codeGroup: 'LOG_FILE_KIND', initial: 'gateway (기동·공통 실행), admin (관리 API·작업)'},
        {key: 'from', label: '시작 일자', kind: 'date', required: true},
        {key: 'to', label: '종료 일자', kind: 'date', required: true, hint: '최대 7일. 더 긴 기간은 나눠서 받습니다.'}
      ]
    }
  ]
};
