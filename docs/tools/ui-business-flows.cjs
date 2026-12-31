/*
 * 업무 흐름 케이스 시뮬레이션 (내부 전용 로컬 도구).
 *
 * 대상: admin-ui/index.html (검토 Mock 포트). 단건·다건·오류 케이스를 실제 브라우저 조작으로 수행한다.
 * Mock 결과이며 실제 서버 저장·인가·적용 합격이 아니다.
 * 실행: node docs/tools/ui-business-flows.cjs [출력 JSON]
 *
 * F01 다건: SRC 2건 등록→승인 → 목록에 동기화 버튼 없음 → 설정 동기화 관리에서 2건 선택(전체 선택) → 확인창 2개 후보 → 적용
 * F02 다중 SRC 거래 등록: 대표 SRC + 추가 SRC(허용 조건) 저장 → 상세에 SRC 전체·허용 조건 표시
 * F03 오류: 추가 SRC 미선택 저장 거절
 * F04 오류: 같은 Method·경로·SRC가 겹치는 거래 거절
 * F05 인스턴스 재적재: 권한자 버튼·최신 인스턴스 비활성
 * F06 승인 관리: 반려 사유 미입력 거절 → 사유 입력 반려 → 상태 반려
 * F07 거래 로그 상세: 요청/응답 4구간 Header·Body 표시
 * F08 메뉴: TGT Adapter 독립 메뉴·거래 정책 관리 그룹
 * F09 정책 상세→수정: 상세 추출 위치와 수정 양식 규칙 일치 → 후보 저장 → 상세 복귀 → 승인 신청·자체 승인 → 상세 동기화
 * F10 승인 정책 관리: 메뉴×환경 표에서 메뉴 선택 → 후보 저장 → 검증·승인 → 적용(단계 표시)
 * F11 업무 탭: 승인 관리(거래 신청 승인/설정 변경 승인)(권한 그룹 관리는 상세의 메뉴·버튼 권한 표로 통합, 04 U52) 전환, 화면 제목 옆 모드 버튼 없음
 * F12 목록 신규 등록: 정책 목록 ＋ 신규 등록 → 양식 → 취소 시 목록 복귀
 */
const path = require('node:path');
const fs = require('node:fs');
const ROOT = path.resolve(__dirname, '../..');
const {chromium} = require(path.join(ROOT, '.jag-local/qa-runtime/node_modules/playwright-core'));
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const HTML = 'file:///' + path.join(ROOT, 'admin-ui/index.html').split(path.sep).join('/');
const out = path.resolve(process.argv[2] || path.join(ROOT, '.jag-local/ui-business-flows.json'));
const results = [];
const check = (id, ok, evidence) => {
  results.push({id, result: ok ? 'PASS' : 'FAIL', evidence});
  console.log(ok ? 'PASS' : 'FAIL', id, JSON.stringify(evidence).slice(0, 300));
};

(async () => {
  const browser = await chromium.launch({executablePath: CHROME});
  const page = await browser.newPage({viewport: {width: 1440, height: 900}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto(HTML);
  await page.click('button:has-text("로그인")');
  await page.waitForSelector('nav[aria-label="주 메뉴"]');
  const open = async name => {
    // 입력 중 이탈 확인창(저장하지 않은 변경)이 열려 있으면 이탈을 확정한다.
    const leave = page.locator('[role="alertdialog"] button.primary');
    if (await leave.count()) {
      await leave.click();
      await page.waitForTimeout(200);
    }
    for (let i = 0; i < 6; i++) {
      const closed = await page.$$('nav[aria-label="주 메뉴"] button[aria-expanded="false"]');
      if (!closed.length) break;
      for (const c of closed) await c.click();
    }
    await page.click(`nav[aria-label="주 메뉴"] button.nav-item:text-is("${name}")`);
    await page.waitForTimeout(300);
  };
  const press = async label => {
    const b = page.locator(`main button:text-is("${label}"), [role="alertdialog"] button:text-is("${label}")`).last();
    if (!(await b.count()) || (await b.isDisabled())) return false;
    await b.click();
    await page.waitForTimeout(200);
    return true;
  };
  const confirmDialog = async () => {
    const d = page.locator('[role="alertdialog"]');
    if (!(await d.count())) return '';
    const text = (await d.textContent()) || '';
    await page.locator('[role="alertdialog"] button.primary').click();
    await page.waitForTimeout(250);
    return text;
  };
  const notices = () =>
    page.$$eval('main .error, main .warning-notice, main .success-notice, main .rv-alert, main [role="alert"]', f =>
      f.map(x => x.textContent.trim()).filter(Boolean)
    );

  // F08 메뉴 구성
  // 04 U79: SRC·TGT Adapter 메뉴를 [Adapter 관리] 하나로 합쳐 거래 연계 관리 바로 아래 업무 화면으로 둔다.
  await open('Adapter 관리');
  const crumb = await page.textContent('header').catch(() => '');
  await open('호출량·부하 관리');
  const crumb2 = await page.textContent('header').catch(() => '');
  const navText = (await page.textContent('nav[aria-label="주 메뉴"]')) || '';
  check('F08 Adapter 관리 단일 메뉴(SRC/TGT 메뉴 없음) · 거래 정책 관리 그룹', /거래 연계 관리 \/ Adapter 관리/.test(crumb) && !/SRC Adapter 관리|TGT Adapter 관리/.test(navText) && /거래 연계 관리 \/ 거래 정책 관리/.test(crumb2), {
    tgt: crumb.slice(0, 80),
    policy: crumb2.slice(0, 80)
  });

  // F01 다건 등록 → 승인 → 목록 기능별 동기화
  await open('Adapter 관리');
  const flow = [];
  for (const [id, port] of [
    // 04 U87 BE-05: HTTP Server는 업무 Connector를 고른다(포트 직접 입력 없음). 같은 Connector를 여러 설정이 함께 쓴다.
    ['ADH-0891', '8443'],
    ['ADH-0892', '8080']
  ]) {
    await page.click('main button:text-is("＋ 신규 등록")');
    await page.fill('input[aria-label="Adapter ID"]', id);
    await page.fill('input[aria-label="Adapter 이름"]', '검수 수신 ' + id.slice(-2));
    await page.click('main button:text-is("＋ Server 추가")');
    await page.waitForTimeout(150);
    await page.fill('main article.adapter-channel.in input[aria-label="설정명"]', '검수 수신');
    await page.selectOption('main article.adapter-channel.in select[aria-label="연결 주소"]', '0.0.0.0:' + port);
    flow.push(id, await press('후보 저장'), await press('후보 저장'), await press('검증 · 승인 신청'), await press('신청'));
    flow.push(await press('관리자 자체 승인'), await press('승인'), await press('목록으로'));
  }
  const listSync = await page.$$eval('main button', b => b.filter(x => /^적용$|동기화/.test(x.textContent || '')).length);
  await open('설정 적용 관리');
  await page.selectOption('main select[aria-label="적용 범위"]', 'OBJECT');
  await page.waitForTimeout(150);
  // 검토 표본 후보(04 U85)가 함께 있으므로 이번에 만든 ADH-0891·0892 행만 고른다.
  for (const box of await page.locator('main tbody tr:has-text("ADH-089") input[type="checkbox"]').all()) await box.check();
  await page.waitForTimeout(150);
  const selected = (await page.textContent('main .selection-info').catch(() => '')) || '';
  let dialog = '';
  const sync = page.locator('main button:text-is("적용")');
  if ((await sync.count()) && !(await sync.isDisabled())) {
    await sync.click();
    await page.waitForTimeout(200);
    dialog = await confirmDialog();
  }
  check(
    'F01 다건 승인 → 목록 동기화 버튼 없음 → 설정 동기화 관리 전체 선택 2건 동기화',
    listSync === 0 && /2개 후보/.test(dialog),
    {flow, listSync, selected, dialog: dialog.slice(0, 160), notices: (await notices()).slice(0, 2)}
  );

  // F02 다중 SRC 거래 등록
  await open('거래 등록 관리');
  await page.click('main button:text-is("＋ 신규 등록")');
  // 04 U89: 거래 종류 선택 없이 한 등록 흐름(SRC 선택이 입력을 정한다)
  await page.fill('input[aria-label="거래 코드"]', 'TRX-QA-0001');
  await page.fill('input[aria-label="거래 이름"]', '검수 다중 수신');
  await page.selectOption('select[aria-label="수신 Adapter"]', 'ADH-0001');
  await page.selectOption('select[aria-label="수신 통신 설정"]', {label: '내부 업무 수신 · Server'});
  await page.click('button:has-text("SRC 통신 설정 추가")');
  // F03: 추가 SRC 미선택 상태 저장 거절
  await page.selectOption('select[aria-label="송신 Adapter"]', 'ADH-0010');
  await page.selectOption('select[aria-label="송신 통신 설정"]', {label: '운영 서버군 · Client'});
  await page.fill('input[aria-label="수신 URI"]', '/v1/qa/multi');
  await page.fill('input[aria-label="대상 URI"]', '/qa/multi');
  await page.fill('input[aria-label="변경 사유"]', '다중 수신 검수');
  await page.locator('main button', {hasText: /후보 저장/}).last().click();
  await page.waitForTimeout(250);
  const f3 = await notices();
  check('F03 추가 SRC 미선택 저장 거절', f3.some(t => /수신 Adapter|SRC/.test(t)), f3.slice(0, 3));
  await page.selectOption('select[aria-label="추가 수신 Adapter 1"]', 'ADH-0005#' + (await page.$$eval('select[aria-label="추가 수신 Adapter 1"] option', o => (o.find(x => x.value.startsWith('ADH-0005#')) || {value: '#'}).value.split('#')[1])));
  await page.fill('input[aria-label="추가 수신 Adapter 1 허용 호출 조건"]', '시스템=PAY, 채널=거래');
  await page.locator('main button', {hasText: /후보 저장/}).last().click();
  await page.waitForTimeout(250);
  await confirmDialog();
  const body = (await page.textContent('main')) || '';
  check(
    'F02 다중 SRC 거래 저장·상세 표시(대표·추가 SRC와 허용 조건)',
    /ADH-0001 · 내부 업무 수신 \(대표\)/.test(body) && /ADH-0005 · 금융 기관 수신/.test(body) && /시스템=PAY, 채널=거래/.test(body),
    {sample: (body.match(/수신 Adapter \(SRC\)[^]{0,160}/) || [''])[0], notices: (await notices()).slice(0, 2)}
  );

  // F04 경로 충돌: 방금 등록한 TRX-QA-0001(POST /v1/qa/multi, ADH-0001 · 내부 업무 수신)과 같은 Method·경로·SRC 통신 설정
  await press('목록으로');
  await open('거래 등록 관리');
  await page.click('main button:text-is("＋ 신규 등록")');
  // 04 U89: 거래 종류 선택 없이 한 등록 흐름(SRC 선택이 입력을 정한다)
  await page.fill('input[aria-label="거래 코드"]', 'TRX-QA-0002');
  await page.fill('input[aria-label="거래 이름"]', '검수 충돌');
  await page.selectOption('select[aria-label="수신 Adapter"]', 'ADH-0001');
  await page.selectOption('select[aria-label="수신 통신 설정"]', {label: '내부 업무 수신 · Server'});
  await page.selectOption('select[aria-label="HTTP Method"]', 'POST');
  await page.fill('input[aria-label="수신 URI"]', '/v1/qa/multi');
  await page.selectOption('select[aria-label="송신 Adapter"]', 'ADH-0010');
  await page.selectOption('select[aria-label="송신 통신 설정"]', {label: '운영 서버군 · Client'});
  await page.fill('input[aria-label="대상 URI"]', '/qa/dup');
  await page.fill('input[aria-label="변경 사유"]', '충돌 검수');
  await page.locator('main button', {hasText: /후보 저장/}).last().click();
  await page.waitForTimeout(250);
  const f4 = await notices();
  check('F04 같은 Method·경로·SRC 중복 거래 거절', f4.some(t => /충돌|중복|이미/.test(t)), f4.slice(0, 3));
  await press('취소');

  // F05 인스턴스 재적재
  await open('인스턴스 관리');
  await page.click('[role="tab"]:text-is("운영 조치")');
  await page.waitForTimeout(300);
  const resync = await page.$$eval('main button', b =>
    b.filter(x => x.textContent.trim() === '재적재').map(x => ({disabled: x.disabled, title: x.title}))
  );
  check('F05 인스턴스별 재적재(권한자, 최신 인스턴스 비활성)', resync.length >= 1 && resync.every(r => r.title), resync);

  // F06 승인 관리 반려
  await open('승인 관리');
  await page.click('main tbody tr:has-text("승인 대기") .record-identity');
  await page.waitForTimeout(300);
  const opened = (await page.textContent('main h1, main h2, main .record-title').catch(() => '')) || '';
  if (!(await page.$('main textarea'))) {
    check('F06 승인 상세 처리 영역', false, {opened, buttons: await page.$$eval('main button', b => b.map(x => x.textContent.trim()).slice(0, 30))});
  }
  await press('반려');
  const reject1 = await notices();
  await page.fill('main textarea', '변경 사유와 영향 범위 보완 필요', {timeout: 3000});
  await press('반려');
  const d6 = await confirmDialog();
  const status = (await page.textContent('main')) || '';
  check('F06 반려 사유 필수 → 반려 처리', reject1.length > 0 && /반려/.test(status), {
    first: reject1.slice(0, 2),
    dialog: d6.slice(0, 80)
  });

  // F07 거래 로그 상세 4구간
  await open('거래 로그 조회');
  // 최신순 첫 행이 처리 단계 거래 실행일 수 있으므로 HTTP 계열 요청 거래 행을 연다(처리 단계 거래는 요청·응답 전문 대신 실행 요약).
  await page.click('main tbody tr:has-text("HTTPS") .record-identity');
  await page.waitForTimeout(400);
  const legs = await page.$$eval('main .detail-section h3', h => h.map(x => x.textContent.trim()));
  const blocks = await page.$$eval('main .detail-blocks pre', p => p.length);
  check('F07 거래 로그 요청/응답 Header·Body', legs.filter(t => /^\d\./.test(t)).length >= 2 && blocks >= 4, {legs, blocks});

  // F09 정책 상세 → 수정 → 후보 저장 → 상세 복귀 → 승인 → 상세 동기화
  await open('값 추출 관리');
  await page.click('main tbody tr:has-text("CHANNEL_CODE") .record-identity');
  await page.waitForTimeout(300);
  const detailSelectors = await page.$$eval('main .detail-section', secs => {
    const s = secs.find(x => /추출 위치/.test(x.querySelector('h3')?.textContent || ''));
    return s ? [...s.querySelectorAll('tbody tr')].map(r => r.children[2]?.textContent.trim()) : [];
  });
  const edit = page.locator('main .record-operations button:text-is("수정")');
  const canEdit = (await edit.count()) > 0;
  if (canEdit) await edit.click();
  await page.waitForTimeout(300);
  const formSelectors = await page.$$eval('main input', ins =>
    ins.filter(i => /추출 위치/.test(i.closest('label')?.textContent || '')).map(i => i.value)
  );
  check('F09a 상세 추출 위치 = 수정 양식 규칙', detailSelectors.length === 5 && JSON.stringify(detailSelectors) === JSON.stringify(formSelectors), {
    detailSelectors,
    formSelectors
  });
  const reason = page.locator('main label:has-text("변경 사유") textarea').last();
  if (await reason.count()) await reason.fill('채널 코드 추출 순서 검토');
  await press('입력 검증');
  // 04 U54: 저장 버튼은 [후보 저장](확인창 제목 '정책 후보 저장 확인')과 역할별 [저장 후 …] 묶음이다.
  await press('후보 저장');
  const d9 = await confirmDialog();
  await page.waitForTimeout(300);
  const backToDetail = (await page.locator('main .record-operations').count()) > 0;
  const f9 = [await press('검증 · 승인 신청'), await confirmDialog(), await press('관리자 자체 승인'), await confirmDialog()];
  const syncBtn = page.locator('main .record-operations button:text-is("적용")');
  const syncShown = (await syncBtn.count()) > 0;
  let d9s = '';
  if (syncShown) {
    await syncBtn.click();
    await page.waitForTimeout(200);
    d9s = await confirmDialog();
  }
  const after = (await page.textContent('main .record-operations').catch(() => '')) || '';
  check('F09b 수정 후보 저장 → 상세 복귀 → 영향 거래 일괄 재승인 신청 → 상세 동기화(묶음)', canEdit && /후보 저장/.test(d9) && backToDetail && /영향 거래 \d+건/.test(String(f9[1])) && syncShown && /CHANNEL_CODE/.test(d9s) && /TRX-ORD-0001/.test(d9s), {
    dialog: d9.slice(0, 80),
    backToDetail,
    f9: f9.map(x => String(x).slice(0, 40)),
    sync: d9s.slice(0, 120),
    after: after.slice(0, 160),
    notices: (await notices()).slice(0, 2)
  });

  // F10 승인 정책 관리
  await open('승인 정책 관리');
  await page.click('main .policy-matrix tbody tr:has-text("거래 등록 관리")');
  await page.waitForTimeout(200);
  const title10 = (await page.textContent('main').catch(() => '')) || '';
  await page.selectOption('select[aria-label="승인 정책 후보"]', '승인 필수');
  const s10 = [await press('변경 후보 저장'), await press('검증 · 승인'), (await confirmDialog()).slice(0, 30), await press('적용'), (await confirmDialog()).slice(0, 30)];
  const cell = (await page.textContent('main .policy-matrix tbody tr:has-text("거래 등록 관리") td.current-env').catch(() => '')) || '';
  const done = await page.$$eval('main .step-indicator li.done', l => l.length);
  check('F10 승인 정책: 메뉴 선택 → 후보 저장 → 검증·승인 → 적용', /거래 등록 관리 · (요청·메시지|처리 단계) 거래 · \S+ 환경 정책 변경/.test(title10) /* 의견서 UI-17 하위 유형 */ && /승인 필수/.test(cell) && /메뉴 지정/.test(cell), {s10, cell, done});

  // F11 업무 탭
  const tabs = {};
  for (const [menu, tab] of [
    ['승인 관리', '설정 변경 승인']
  ]) {
    await open(menu);
    const t = page.locator(`[role="tab"]:text-is("${tab}")`);
    const has = (await t.count()) > 0;
    if (has) await t.click();
    await page.waitForTimeout(300);
    tabs[menu] = {has, selected: has ? await t.getAttribute('aria-selected') : null};
  }
  const modeBtns = await page.$$eval('.page-heading button, .page-head button, main > header button', b => b.map(x => x.textContent.trim()));
  check('F11 업무 탭 전환 · 제목 옆 모드 버튼 없음', Object.values(tabs).every(t => t.has && t.selected === 'true') && !modeBtns.some(t => /권한 설정|정책 관리|미리보기/.test(t)), {tabs, modeBtns});

  // F12 목록 신규 등록 → 취소 복귀
  await open('값 검증 관리');
  const add = page.locator('main button:text-is("＋ 신규 등록")');
  const hasAdd = (await add.count()) > 0;
  if (hasAdd) await add.click();
  await page.waitForTimeout(300);
  const formOpen = (await page.locator('main [aria-label="정책 편집 시안"]').count()) > 0;
  await press('취소');
  await confirmDialog();
  await page.waitForTimeout(300);
  const listBack = (await page.locator('main tbody tr').count()) > 0 && !(await page.locator('main [aria-label="정책 편집 시안"]').count());
  check('F12 목록 ＋ 신규 등록 → 양식 → 취소 시 목록 복귀', hasAdd && formOpen && listBack, {hasAdd, formOpen, listBack});

  check('F99 콘솔 오류 없음', errors.length === 0, errors.slice(0, 5));
  await browser.close();
  fs.mkdirSync(path.dirname(out), {recursive: true});
  fs.writeFileSync(out, JSON.stringify({html: HTML, generatedAt: new Date().toISOString(), note: 'Mock UI 상호작용 결과 · 실제 서버 합격 아님', results}, null, 1));
  process.exit(results.some(r => r.result === 'FAIL') ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
