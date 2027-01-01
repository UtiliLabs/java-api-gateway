import {ScreenSpec} from '../../../../shared/ui/forms/record-spec';
import {ids, useField, nameField, describe} from '../common-fields';
import {dbSrc, fileSrc, dbTgt, fileTgt, polling, on, processSources, processTargets, processType, sqlField, toggle} from './process-fields';

/**
 * 파일·DB를 읽어 오거나 TCP Polling으로 가져오는 거래의 처리 설정(04 U89). 등록·수정은 [거래 등록 관리]의 하나뿐인 등록 화면에서 한다:
 * SRC로 이런 통신 설정을 고르면 아래 처리 단계 칸이 열린다(실시간·배치 유형을 먼저 고르지 않는다). 이 명세는 그 칸의 원천이며
 * 상세·조치(실행 전 점검·수동 실행·진단)와 엑셀 양식도 같은 명세를 쓴다. 언제 실행할지는 거래가 아니라 실행 계기가 정한다:
 * [스케줄 관리](여러 개 가능)·수동 실행·On-Demand·선행 거래 연계. 거래 코드는 모든 거래가 같은 TRX- 형식이다.
 */
/** 거래 등록 관리의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const jobs: ScreenSpec = {
  approval: true,
  editable: true,
  description: '파일·DB·TCP Polling으로 받아 오는 거래의 처리 단계를 정합니다. 언제 실행할지는 [스케줄 관리]·수동 실행 등 실행 계기에서 따로 정합니다.',
  form: [
    {key: 'id', label: '거래 코드', kind: 'id', column: 0, typeCode: () => 'TRX'},
    nameField('거래 이름'),
    // SRC를 먼저 고르고 TGT를 고르면 처리 방식이 정해진다(04 U89: 유형 선택 단계 없음). 아래 단계·옵션은 처리 방식에 맞는 것만 보인다.
    {key: 'src', label: 'SRC', kind: 'select', required: true, column: 3, fixedOnEdit: true, options: (l, _v, codes) => processSources(l, codes), hint: '파일·DB를 읽어 오는 수신 통신 설정(Adapter ID · 설정명)입니다. TCP Polling은 예외로 TCP Client 설정의 연결로 요청 전문을 보내 응답을 받아 옵니다. 요청·메시지를 받는 SRC(HTTP·TCP Server·Kafka·RabbitMQ)는 [거래 등록 관리 > ＋ 신규 등록]의 SRC 선택에서 고릅니다.'},
    {key: 'tgt', label: 'TGT', kind: 'select', required: true, column: 4, options: (l, v, codes) => (v.src ? processTargets(l, v.src, codes) : []), hint: 'SRC에 맞는 송신 통신 설정만 보입니다. 첫 설정을 자동으로 고르지 않습니다.', check: v => (v.src && v.src === v.tgt ? 'SRC와 TGT는 서로 다른 통신 설정이어야 합니다.' : v.src && v.tgt && !v.type ? '이 SRC와 TGT 조합은 처리할 수 없습니다. SRC에 맞는 TGT를 고르세요.' : '')},
    {key: 'type', label: '처리 단계 유형', kind: 'readonly', column: 2, derive: (v, l) => processType(l, v.src, v.tgt), when: v => !!v.src && !!v.tgt, hint: 'SRC·TGT 종류로 정해집니다(공통 코드 JOB_TYPE). 엑셀 양식에 적은 값도 저장할 때 SRC·TGT로 다시 계산합니다.'},
    // 실행 계기 요약(목록 열). 거래 정의가 실행 시각을 갖지 않으므로 입력 칸이 아니라 저장 때 실행 허용 설정에서 만든다(04 U89).
    {
      key: 'trigger',
      label: '실행 계기',
      kind: 'text',
      column: 5,
      when: () => false,
      // 대표 실행 계기 하나(공통 코드 TRIGGER_TYPE). 관리자 수동 실행은 언제나 가능하므로 다른 계기가 없을 때만 '수동'이다.
      derive: (v, l) =>
        v.chain === 'Y' ? '선행 거래 연계' : v.onDemand === 'Y' ? 'On-Demand' : v.type === 'TCP Polling' ? 'Polling' : (l.schedules || []).some(r => r[2] === v.id) ? '스케줄' : '수동'
    },
    useField,
    {key: 'format', label: '파일 형식', kind: 'select', codeGroup: 'FILE_FORMAT', required: true, section: '파일', when: v => fileSrc(v) || fileTgt(v), hint: 'EDI는 구조(봉투·세그먼트 수)만 검증하고 번역하지 않습니다.'},
    {key: 'charset', label: '문자셋', kind: 'select', codeGroup: 'CHARSET', required: true, initial: 'UTF-8', section: '파일', when: v => fileSrc(v) || fileTgt(v)},
    {key: 'pattern', label: '수집 대상 이름', kind: 'text', required: true, maxLength: 200, placeholder: 'DEP_*.txt', section: '파일', when: fileSrc, pattern: /^[^/\\]+$/, patternMessage: '이름 패턴만 씁니다(경로는 Adapter의 기준 경로 아래로 고정).'},
    {key: 'doneCheck', label: '수집 완료 확인', kind: 'select', required: true, codeGroup: 'FILE_DONE_CHECK', initial: 'CHK 파일', section: '파일', when: fileSrc, hint: '쓰는 중인 파일을 가져오지 않도록 반드시 하나를 고릅니다.'},
    {key: 'sourceAction', label: '원본 처리', kind: 'select', required: true, codeGroup: 'SOURCE_FILE_ACTION', initial: '유지', section: '파일', when: fileSrc, hint: '처리가 확정된 뒤에만 이동·삭제합니다. 확정 전에는 지우지 않습니다.'},
    {key: 'moveTo', label: '이동 위치', kind: 'text', required: true, maxLength: 200, placeholder: 'done', section: '파일', when: v => fileSrc(v) && v.sourceAction === '이동', pattern: /^[A-Za-z0-9._/-]+$/, patternMessage: 'Adapter 기준 경로 아래 상대 경로만 씁니다.', check: v => ((v.moveTo || '').includes('..') ? '상위 경로(..)는 쓸 수 없습니다.' : '')},
    {key: 'outName', label: '생성 파일 이름', kind: 'text', required: true, maxLength: 200, placeholder: 'SETTLE_{bizDate}.dat', section: '파일', when: fileTgt, pattern: /^[^/\\]+$/, patternMessage: '이름만 씁니다. {bizDate}·{runId} 변수를 쓸 수 있습니다.'},
    {key: 'chk', label: '완료 표시 파일(CHK) 생성', kind: 'check', section: '파일', when: fileTgt, hint: '데이터 파일을 최종 이름으로 바꾼 뒤 건수·크기·SHA-256을 담아 만듭니다. CHK만 실패하면 CHK만 다시 만듭니다.'},
    {key: 'pollCode', label: 'Polling 요청 전문 코드', kind: 'text', required: true, maxLength: 16, placeholder: '0201', section: 'TCP Polling', when: polling, pattern: /^[A-Za-z0-9]{1,16}$/, patternMessage: '영문·숫자 전문 코드입니다.', hint: '연결 상태 확인(Health)에는 업무 전문을 쓰지 않습니다(Heartbeat 전문만).'},
    {key: 'pollBody', label: 'Polling 요청 본문', kind: 'textarea', maxLength: 4000, section: 'TCP Polling', when: polling, hint: '고정 본문 + 허용 변수({bizDate})만 씁니다.'},
    toggle('usePre', '선행 SQL 사용', v => dbSrc(v) || dbTgt(v), '실행 시작 때 한 번 실행합니다(기준 시각 기록 등).'),
    sqlField('pre', 'PRE', v => on(v, 'usePre') && (dbSrc(v) || dbTgt(v))),
    {key: 'claimMode', label: '작업 선점 방식', kind: 'select', required: true, codeGroup: 'CLAIM_MODE', initial: '선점 없음(단일 실행)', section: '처리 단계', when: dbSrc, hint: '여러 인스턴스·병렬 실행에서 같은 레코드를 두 번 처리하지 않게 합니다. Row Lock은 엔진이 조회에 잠금 절을 붙입니다.'},
    sqlField('claim', 'CLAIM', v => dbSrc(v) && ['조건부 UPDATE', '상태값'].includes(v.claimMode), true, 'UPDATE 한 문장. :runId·:fenceToken(세대 번호)으로 소유자를 기록하고 :limit 건만 선점합니다.'),
    sqlField('query', 'QUERY', dbSrc),
    sqlField('apply', 'APPLY', dbTgt),
    {key: 'writeBack', label: '처리 결과를 SRC 레코드에 반영', kind: 'check', section: '처리 단계', when: dbSrc, hint: '레코드마다 TGT 결과(성공·실패·결과 불명)를 SRC에 다시 씁니다. TGT 성공 후 SRC 갱신만 실패하면 SRC 갱신만 다시 실행합니다.'},
    {key: 'recordKey', label: '레코드 식별 열', kind: 'text', required: true, maxLength: 64, placeholder: 'order_no', section: '처리 단계', when: v => dbSrc(v) && on(v, 'writeBack'), pattern: /^[A-Za-z_][A-Za-z0-9_]{0,63}(,\s*[A-Za-z_][A-Za-z0-9_]{0,63})*$/, patternMessage: 'SRC 조회 결과의 열 이름(여러 개는 쉼표)입니다.', hint: '조회 순서가 아니라 이 열 값으로 결과를 잇습니다.'},
    sqlField('postOk', 'POST_OK', v => dbSrc(v) && on(v, 'writeBack')),
    sqlField('postFail', 'POST_FAIL', v => dbSrc(v) && on(v, 'writeBack'), false),
    toggle('useUnknown', '결과 불명 처리 SQL 사용', v => dbSrc(v) && on(v, 'writeBack'), '결과를 알 수 없는 레코드를 SRC에 표시합니다(자동 재실행하지 않음).'),
    sqlField('unknown', 'UNKNOWN', v => dbSrc(v) && on(v, 'writeBack') && on(v, 'useUnknown')),
    toggle('useEnd', '종료 처리 SQL 사용', v => !!v.type && !polling(v), '실행이 끝날 때 한 번 실행합니다(집계·완료 기록).'),
    sqlField('end', 'END', v => !!v.type && !polling(v) && on(v, 'useEnd')),
    {key: 'overlap', label: '이전 실행 미완료 시', kind: 'select', required: true, codeGroup: 'OVERLAP_POLICY', initial: '건너뜀', section: '실행 제어', when: v => !!v.type},
    {key: 'maxParallel', label: '최대 동시 실행', kind: 'number', unit: '개', required: true, min: 2, max: 8, initial: '2', section: '실행 제어', when: v => v.overlap === '병렬', check: v => (dbSrc(v) && v.claimMode === '선점 없음(단일 실행)' ? '병렬 실행에는 작업 선점이 필요합니다. 작업 선점 방식을 고르세요.' : '')},
    {key: 'partitionKey', label: '작업 범위 분리 키', kind: 'text', required: true, maxLength: 64, placeholder: 'branch_code', section: '실행 제어', when: v => v.overlap === '병렬', pattern: /^[A-Za-z_][A-Za-z0-9_]{0,63}$/, patternMessage: '열 이름 하나를 씁니다.'},
    {key: 'chunk', label: '청크 크기', kind: 'number', unit: '건', required: true, min: 1, max: 5000, initial: '500', section: '실행 제어', when: v => dbSrc(v) || dbTgt(v), hint: '이 건수마다 TGT에 커밋합니다.'},
    {key: 'maxRecords', label: '실행당 최대 건수', kind: 'number', unit: '건', required: true, min: 1, max: 1000000, initial: '100000', section: '실행 제어', when: v => !!v.type && !polling(v)},
    {key: 'timeoutMin', label: '실행 제한 시간', kind: 'number', unit: '분', required: true, min: 1, max: 1440, initial: '60', section: '실행 제어', when: v => !!v.type, hint: '넘으면 다음 청크·파일부터 멈추고 [실행 시간 초과] 알림을 보냅니다.'},
    // 실행 허용(04 U89): 이 거래를 누가 부를 수 있는지. 스케줄은 [스케줄 관리]에서 이 거래를 대상으로 여러 개 걸 수 있고, 수동 실행은 항상 가능하다.
    {key: 'chain', label: '선행 거래 완료 후 시작', kind: 'check', section: '실행 허용', when: v => !!v.type, hint: '같은 업무일자의 선행 거래 실행이 조건을 만족하면 이 거래를 이어서 실행합니다.'},
    {key: 'predecessors', label: '선행 거래', kind: 'multi', required: true, options: (l, v) => [...ids(l, 'jobs'), ...ids(l, 'apis')].filter(x => x !== v.id), section: '실행 허용', when: v => on(v, 'chain'), hint: '어떤 거래든 선행으로 고를 수 있습니다(스케줄·수동으로 실행된 회차 기준). 순환 연결·깊이 8 초과는 서버가 거절합니다.'},
    {key: 'chainCondition', label: '선행 조건', kind: 'select', required: true, codeGroup: 'CHAIN_CONDITION', initial: '모두 성공', section: '실행 허용', when: v => on(v, 'chain')},
    {key: 'onDemand', label: 'On-Demand 허용', kind: 'check', section: '실행 허용', when: v => !!v.type && !polling(v), hint: '외부 시스템이 HTTPS로 실행을 요청할 수 있게 합니다(OAuth Scope run:거래 코드, 멱등 키 필수).'},
    {key: 'onDemandClients', label: 'On-Demand 허용 Client', kind: 'multi', required: true, options: l => ids(l, 'clients'), section: '실행 허용', when: v => on(v, 'onDemand')},
    {key: 'params', label: '실행 파라미터', kind: 'textarea', maxLength: 2000, placeholder: 'bizDate 날짜 업무일자', section: '실행 허용', when: v => !!v.type, pattern: /^[A-Za-z][A-Za-z0-9_]{0,31}\s+(날짜|숫자|문자)(\s+.{0,80})?$/, patternMessage: '한 줄에 "이름 타입(날짜·숫자·문자) 설명" 형식으로 씁니다.', hint: '스케줄·수동 실행·On-Demand에서 받을 값만 선언합니다. 선언하지 않은 값·SQL·경로는 받지 않습니다.'},
    {key: 'approvalRun', label: '수동 실행 전 승인 필요', kind: 'check', section: '실행 허용', when: v => !!v.type, hint: '켜면 [수동 실행]이 승인 신청으로 만들어지고 승인 후 실행됩니다.'},
    describe
  ],
  actions: [
    {id: 'preflight', label: '실행 전 점검', group: '점검', reason: false, help: '설정 검증, SRC 대상 건수(읽기 전용·제한 시간), 겹치는 실행, 캘린더를 확인합니다. 데이터는 바꾸지 않습니다.', effect: '점검 결과와 예상 대상 건수를 보여 줍니다.', fields: [{key: 'bizDate', label: '업무일자', kind: 'date', required: true}]},
    {
      id: 'run-manual',
      label: '수동 실행',
      group: '실행',
      reauth: true,
      help: '선언된 파라미터로 지금 실행합니다. 스케줄과 같은 실행 엔진·중복 방지를 씁니다.',
      effect: '새 실행 건(RUN-)을 만들고 [실행 현황 조회]에서 진행을 볼 수 있습니다.',
      blockedBy: r => (r[6] !== '사용' ? '미사용 거래는 실행할 수 없습니다. 사용으로 바꾸고 적용한 뒤 실행하세요.' : r[7] !== '적용 완료' ? '적용되지 않은 변경이 있습니다. 적용한 뒤 실행하세요.' : ''),
      fields: [
        {key: 'bizDate', label: '업무일자', kind: 'date', required: true},
        {key: 'params', label: '파라미터 값', kind: 'textarea', maxLength: 500, placeholder: 'limit=1000', hint: '거래에 선언된 이름만 받습니다.'},
        {key: 'checked', label: '실행 전 점검 결과를 확인했습니다', kind: 'check', required: true}
      ]
    },
  ]
};
