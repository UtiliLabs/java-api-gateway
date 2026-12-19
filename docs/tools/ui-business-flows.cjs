/*
 * 업무 흐름 케이스 시뮬레이션 (내부 전용 로컬 도구).
 *
 * 대상: admin-ui/index.html (검토 Mock 포트). 단건·다건·오류 케이스를 실제 브라우저 조작으로 수행한다.
 * Mock 결과이며 실제 서버 저장·인가·적용 합격이 아니다.
 * 실행: node docs/tools/ui-business-flows.cjs [출력 JSON]
 *
 * F01 다건: SRC 2건 등록→승인 → 목록에 동기화 버튼 없음 → 설정 동기화 관리에서 2건 선택(전체 선택) → 확인창 2개 후보 → 적용
 * F02 다중 SRC API 등록: 대표 SRC + 추가 SRC(허용 조건) 저장 → 상세에 SRC 전체·허용 조건 표시
 * F03 오류: 추가 SRC 미선택 저장 거절
 * F04 오류: 같은 Method·경로·SRC가 겹치는 API 거절
 * F05 인스턴스 재적재: 권한자 버튼·최신 인스턴스 비활성
 * F06 승인 관리: 반려 사유 미입력 거절 → 사유 입력 반려 → 상태 반려
 * F07 거래 로그 상세: 요청/응답 4구간 Header·Body 표시
 * F08 메뉴: TGT Adapter 독립 메뉴·API 정책 관리 그룹
 * F09 정책 상세→수정: 상세 추출 위치와 수정 양식 규칙 일치 → 후보 저장 → 상세 복귀 → 승인 신청·자체 승인 → 상세 동기화
 * F10 승인 정책 관리: 메뉴×환경 표에서 메뉴 선택 → 후보 저장 → 검증·승인 → 적용(단계 표시)
 * F11 업무 탭: 승인 관리(API 신청 승인/설정 변경 승인)(권한 그룹 관리는 상세의 메뉴·버튼 권한 표로 통합, 04 U52) 전환, 화면 제목 옆 모드 버튼 없음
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
  await open('TGT Adapter 관리');
  const crumb = await page.textContent('header').catch(() => '');
  await open('호출량·부하 관리');
  const crumb2 = await page.textContent('header').catch(() => '');
  check('F08 TGT Adapter 독립 메뉴 · API 정책 관리 그룹', /TGT Adapter/.test(crumb) && /API 연계 관리 \/ API 정책 관리/.test(crumb2), {
    tgt: crumb.slice(0, 80),
    policy: crumb2.slice(0, 80)
  });

  // F01 다건 등록 → 승인 → 목록 기능별 동기화
  await open('SRC Adapter 관리');
  const flow = [];
  for (const [id, port] of [
    ['SAH-TST-091', '9451'],
    ['SAH-TST-092', '9452']
  ]) {
    await page.click('main button:text-is("＋ 신규 등록")');
    await page.fill('input[aria-label="Adapter ID"]', id);
    await page.fill('input[aria-label="Adapter 이름"]', '검수 수신 ' + id.slice(-2));
    await page.fill('[aria-label="연결 주소"]', '0.0.0.0:' + port);
    flow.push(id, await press('후보 저장'), await press('후보 저장'), await press('검증 · 승인 신청'), await press('신청'));
    flow.push(await press('관리자 자체 승인'), await press('승인'), await press('목록으로'));
  }
  const listSync = await page.$$eval('main button', b => b.filter(x => /동기화/.test(x.textContent || '')).length);
  await open('설정 동기화 관리');
  await page.selectOption('main select[aria-label="동기화 범위"]', 'OBJECT');
  await page.waitForTimeout(150);
  const all = page.locator('main thead input[type="checkbox"]');
  if (await all.count()) await all.check();
  await page.waitForTimeout(150);
  const selected = (await page.textContent('main .selection-info').catch(() => '')) || '';
  let dialog = '';
  const sync = page.locator('main button:text-is("동기화")');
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

  // F02 다중 SRC API 등록
  await open('API 등록 관리');
  await page.click('main button:text-is("＋ 신규 등록")');
  await page.fill('input[aria-label="API ID"]', 'API-QA-0001');
  await page.fill('input[aria-label="API 이름"]', '검수 다중 수신');
  await page.selectOption('select[aria-label="수신 Adapter"]', 'SAH-INT-001');
  await page.click('button:has-text("수신 Adapter 추가")');
  // F03: 추가 SRC 미선택 상태 저장 거절
  await page.selectOption('select[aria-label="송신 Adapter"]', 'TAH-ORD-001');
  await page.fill('input[aria-label="수신 경로"]', '/v1/qa/multi');
  await page.fill('input[aria-label="대상 상대 경로"]', '/qa/multi');
  await page.fill('input[aria-label="변경 사유"]', '다중 수신 검수');
  await page.locator('main button', {hasText: /후보 저장/}).last().click();
  await page.waitForTimeout(250);
  const f3 = await notices();
  check('F03 추가 SRC 미선택 저장 거절', f3.some(t => /수신 Adapter|SRC/.test(t)), f3.slice(0, 3));
  await page.selectOption('select[aria-label="추가 수신 Adapter 1"]', 'SAH-FIN-001');
  await page.fill('input[aria-label="추가 수신 Adapter 1 허용 호출 조건"]', '시스템=PAY, 채널=API');
  await page.locator('main button', {hasText: /후보 저장/}).last().click();
  await page.waitForTimeout(250);
  await confirmDialog();
  const body = (await page.textContent('main')) || '';
  check(
    'F02 다중 SRC API 저장·상세 표시(대표·추가 SRC와 허용 조건)',
    /SAH-INT-001 \(대표\)/.test(body) && /SAH-FIN-001/.test(body) && /시스템=PAY, 채널=API/.test(body),
    {sample: (body.match(/수신 Adapter \(SRC\)[^]{0,160}/) || [''])[0], notices: (await notices()).slice(0, 2)}
  );

  // F04 경로 충돌: 기존 API-ORD-0001(POST /v1/orders, SAH-INT-001/SAH-EXT-001)과 같은 Method·경로·SRC
  await press('목록으로');
  await open('API 등록 관리');
  await page.click('main button:text-is("＋ 신규 등록")');
  await page.fill('input[aria-label="API ID"]', 'API-QA-0002');
  await page.fill('input[aria-label="API 이름"]', '검수 충돌');
  await page.selectOption('select[aria-label="수신 Adapter"]', 'SAH-INT-001');
  await page.selectOption('select[aria-label="HTTP Method"]', 'POST');
  await page.fill('input[aria-label="수신 경로"]', '/v1/qa/multi');
  await page.selectOption('select[aria-label="송신 Adapter"]', 'TAH-ORD-001');
  await page.fill('input[aria-label="대상 상대 경로"]', '/qa/dup');
  await page.fill('input[aria-label="변경 사유"]', '충돌 검수');
  await page.locator('main button', {hasText: /후보 저장/}).last().click();
  await page.waitForTimeout(250);
  const f4 = await notices();
  check('F04 같은 Method·경로·SRC 중복 API 거절', f4.some(t => /충돌|중복|이미/.test(t)), f4.slice(0, 3));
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
  await page.click('main tbody .record-identity');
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
  const syncBtn = page.locator('main .record-operations button:text-is("동기화")');
  const syncShown = (await syncBtn.count()) > 0;
  let d9s = '';
  if (syncShown) {
    await syncBtn.click();
    await page.waitForTimeout(200);
    d9s = await confirmDialog();
  }
  const after = (await page.textContent('main .record-operations').catch(() => '')) || '';
  check('F09b 수정 후보 저장 → 상세 복귀 → 영향 API 일괄 재승인 신청 → 상세 동기화(묶음)', canEdit && /후보 저장/.test(d9) && backToDetail && /영향 API \d+건/.test(String(f9[1])) && syncShown && /CHANNEL_CODE/.test(d9s) && /API-ORD-0001/.test(d9s), {
    dialog: d9.slice(0, 80),
    backToDetail,
    f9: f9.map(x => String(x).slice(0, 40)),
    sync: d9s.slice(0, 120),
    after: after.slice(0, 160),
    notices: (await notices()).slice(0, 2)
  });

  // F10 승인 정책 관리
  await open('승인 정책 관리');
  await page.click('main .policy-matrix tbody tr:has-text("API 등록 관리")');
  await page.waitForTimeout(200);
  const title10 = (await page.textContent('main').catch(() => '')) || '';
  await page.selectOption('select[aria-label="승인 정책 후보"]', '승인 필수');
  const s10 = [await press('변경 후보 저장'), await press('검증 · 승인'), (await confirmDialog()).slice(0, 30), await press('적용'), (await confirmDialog()).slice(0, 30)];
  const cell = (await page.textContent('main .policy-matrix tbody tr:has-text("API 등록 관리") td.current-env').catch(() => '')) || '';
  const done = await page.$$eval('main .step-indicator li.done', l => l.length);
  check('F10 승인 정책: 메뉴 선택 → 후보 저장 → 검증·승인 → 적용', /API 등록 관리 · \S+ 환경 정책 변경/.test(title10) && /승인 필수/.test(cell) && /메뉴 지정/.test(cell), {s10, cell, done});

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
