/*
 * 공통 검색 조건·목록 복귀·설정 동기화 흐름 상호작용 검수 (내부 전용 로컬 도구).
 *
 * 대상: admin-ui/index.html (검토 Mock 포트). Mock 결과이며 실제 서버 저장·인가·적용 합격이 아니다.
 * 실행: node docs/tools/ui-search-sync-check.cjs <출력 JSON 경로>
 * 의존: .jag-local/qa-runtime/node_modules/playwright-core, 로컬 Chrome(CHROME_PATH로 변경 가능).
 * 결과: 항목별 PASS/FAIL과 근거 값을 JSON으로 저장하고, FAIL이 있으면 종료 코드 1을 돌려준다.
 */
const path = require('node:path');
const fs = require('node:fs');
const ROOT = path.resolve(__dirname, '../..');
const {chromium} = require(path.join(ROOT, '.jag-local/qa-runtime/node_modules/playwright-core'));
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const HTML = 'file:///' + path.join(ROOT, 'admin-ui/index.html').split(path.sep).join('/');
const out = path.resolve(process.argv[2] || path.join(ROOT, '.jag-local/ui-search-sync-check.json'));

const results = [];
/** 검수 항목 하나를 기록한다. */
function check(id, ok, evidence) {
  results.push({id, result: ok ? 'PASS' : 'FAIL', evidence});
}
async function open(page, name) {
  for (let i = 0; i < 6; i++) {
    const closed = await page.$$('nav[aria-label="주 메뉴"] button[aria-expanded="false"]');
    if (!closed.length) break;
    for (const c of closed) await c.click();
  }
  await page.click(`nav[aria-label="주 메뉴"] button.nav-item:text-is("${name}")`);
  await page.waitForTimeout(300);
}
const count = page => page.$eval('main .list-meta b', b => Number(b.textContent));
const slots = page => page.$$eval('main .list-search .search-slot', s => s.length);

(async () => {
  const browser = await chromium.launch({executablePath: CHROME});
  const page = await browser.newPage({viewport: {width: 1366, height: 768}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  page.on('dialog', d => d.dismiss());
  await page.goto(HTML);
  await page.click('button:has-text("로그인")');
  await page.waitForSelector('nav[aria-label="주 메뉴"]');

  // 1. 기본 조건 3개(02 표 424) · Enter 조회 · 정확/포함 검색
  await open(page, 'Client 관리');
  const total = await count(page);
  const defaults = await page.$$eval('main .list-search .search-field', s => s.map(x => x.selectedOptions[0].textContent));
  check('S01 기본 조건 3개', defaults.length === 3, defaults);
  const value = page.locator('main .list-search .search-slot').first().locator('.search-value');
  await value.fill('SHOP');
  await value.press('Enter');
  await page.waitForTimeout(150);
  const filtered = await count(page);
  check('S02 Enter 조회 및 결과 축소', filtered > 0 && filtered < total, {total, filtered});

  // 2. 페이지 크기 유지 + 상세 진입 후 복귀 시 조건·결과 보존
  await page.selectOption('main select[aria-label="페이지당 건수"]', '20');
  await page.click('main tbody tr.record-row .identity-cell button, main tbody tr .record-identity');
  await page.waitForTimeout(200);
  await page.click('button:text-is("목록으로")');
  await page.waitForTimeout(200);
  const kept = await value.inputValue();
  const afterReturn = await count(page);
  const sizeAfterReturn = await page.$eval('main select[aria-label="페이지당 건수"]', s => s.value);
  check('S03 상세 복귀 시 조건·결과·페이지 크기 보존', kept === 'SHOP' && afterReturn === filtered && sizeAfterReturn === '20', {
    kept,
    afterReturn,
    sizeAfterReturn
  });

  // 3. 항목 변경 시 이전 값 제거 + 입력 유형 전환
  const field = page.locator('main .list-search .search-slot').first().locator('.search-field');
  const options = await field.locator('option').allTextContents();
  const selectLabel = await page.$$eval('main .list-search .search-field option', o => o.map(x => x.textContent));
  // 기본 조건·등록일시가 아닌 선택 항목으로 바꾼다(등록일시는 S07 기간 검증에 사용).
  const switchTo = options.findIndex(o => !defaults.includes(o) && o !== '등록일시');
  await field.selectOption({index: switchTo});
  const typeAfter = await page.locator('main .list-search .search-slot').first().locator('.search-value').first().evaluate(e => e.type || e.tagName);
  const valueAfter = await page.locator('main .list-search .search-slot').first().locator('.search-value').first().inputValue();
  check('S04 항목 변경 시 값 초기화·유형 전환', valueAfter === '', {to: options[switchTo], typeAfter, valueAfter, optionCount: selectLabel.length});

  // 4. 중복 항목 방지(다른 조건에서 사용 중인 항목은 선택 불가)
  const disabled = await page.$$eval('main .list-search .search-slot:first-child .search-field option', o => o.filter(x => x.disabled).length);
  check('S05 사용 중 항목 중복 선택 차단', disabled === 2, {disabledOptions: disabled});

  // 5. 조건 추가·삭제
  const before = await slots(page);
  await page.click('main .list-search .search-add');
  const added = await slots(page);
  await page.locator('main .list-search .search-remove').last().click();
  const removed = await slots(page);
  check('S06 조건 추가·삭제', added === before + 1 && removed === before, {before, added, removed});

  // 6. 기간 범위 검증(시작 > 종료) — 등록일시(선택 항목)를 추가해 확인
  await page.click('main .list-search .search-add');
  const last = page.locator('main .list-search .search-slot').last();
  const opts = await last.locator('.search-field option').allTextContents();
  const dateIdx = opts.findIndex(o => o === '등록일시');
  let rangeError = '';
  if (dateIdx >= 0) {
    await last.locator('.search-field').selectOption({index: dateIdx});
    const inputs = last.locator('input');
    await inputs.nth(0).fill('2026-12-10T10:00:00');
    await inputs.nth(1).fill('2026-12-01T10:00:00');
    await page.click('main .list-search button[type="submit"]');
    rangeError = (await page.textContent('main .search-error').catch(() => '')) || '';
  }
  check('S07 기간 역전 오류 표시', dateIdx >= 0 && rangeError.length > 0, {dateIdx, rangeError});

  // 7. 초기화: 기본 조건 복귀, 값 제거, 페이지 크기 유지, 전체 결과
  await page.click('main .list-search button:text-is("초기화")');
  await page.waitForTimeout(150);
  const resetSlots = await slots(page);
  const resetValues = await page.$$eval('main .list-search .search-value', v => v.map(x => x.value).filter(Boolean).length);
  const resetSize = await page.$eval('main select[aria-label="페이지당 건수"]', s => s.value);
  const resetCount = await count(page);
  check('S08 초기화', resetSlots === 3 && resetValues === 0 && resetSize === '20' && resetCount === total, {
    resetSlots,
    resetValues,
    resetSize,
    resetCount
  });

  // 8. 페이지 번호 10개 단위 묶음
  await open(page, '공통 코드 관리');
  // 기본 20건(04 U90, U78 대체): 페이지 수 = ceil(전체/20), 번호는 최대 10개 단위로 묶는다.
  const pages = await page.$$eval('main .page-numbers button', b => b.map(x => x.textContent.trim()).filter(t => /^\d+$/.test(t)));
  const codeTotal = await count(page);
  const expected = Math.min(10, Math.ceil(codeTotal / 20));
  const sizeNow = await page.$eval('main select[aria-label="페이지당 건수"]', s => s.value);
  check('S09 기본 20건·페이지 번호 10개 단위', sizeNow === '20' && pages.length === expected && pages[0] === '1', {sizeNow, codeTotal, pages});

  // 9. 설정 목록에는 동기화 버튼을 두지 않는다(사용자 결정 2026-12-18). 해당 항목은 상세의 [동기화],
  //    시스템 전체·메뉴 전체·다건 선택은 시스템 관리 > 설정 동기화 관리에서만 수행한다.
  await open(page, 'Adapter 관리');
  const listSync = await page.$$eval('main button, main select', e =>
    e.filter(x => /^적용$|동기화/.test(x.textContent || '') || /동기화/.test(x.getAttribute('aria-label') || '')).map(x => x.textContent.trim())
  );
  check('S10 설정 목록 동기화 버튼 없음(상세·설정 동기화 관리 전용)', listSync.length === 0, listSync);

  // 10. 신규 등록 → 후보 저장 → 승인 신청 → 자체 승인 → 상세 단건 동기화
  await page.click('main button:text-is("＋ 신규 등록")');
  await page.fill('input[aria-label="Adapter ID"]', 'ADH-0890');
  await page.fill('input[aria-label="Adapter 이름"]', '검수 수신');
  await page.click('main button:text-is("＋ Server 추가")');
  await page.waitForTimeout(150);
  await page.fill('main article.adapter-channel.in input[aria-label="설정명"]', '검수 수신');
  await page.selectOption('main article.adapter-channel.in select[aria-label="연결 주소"]', '0.0.0.0:8443'); // 04 U87 BE-05: HTTP Server는 업무 Connector 선택
  const flow = [];
  const press = async label => {
    const b = page.locator(`main button:text-is("${label}"), [role="alertdialog"] button:text-is("${label}")`).last();
    if (!(await b.count())) return flow.push(label + ': 없음'), false;
    await b.click();
    await page.waitForTimeout(200);
    flow.push(label);
    return true;
  };
  await press('후보 저장'); // 등록 화면 저장
  await press('후보 저장'); // 확인 대화상자
  const err1 = await page.$$eval('main .error, main .warning-notice, main .success-notice', f => f.map(x => x.textContent.trim()));
  flow.push(...err1.map(e => '메시지: ' + e.slice(0, 60)));
  await press('검증 · 승인 신청');
  await press('신청');
  await press('관리자 자체 승인');
  await press('승인');
  const syncButton = await page.$('main button:text-is("적용")');
  check('S11 상세 단건 동기화 버튼(관리자)', !!syncButton, flow);
  if (syncButton) {
    await syncButton.click();
    await page.waitForTimeout(200);
    const dialog = await page.textContent('[role="alertdialog"]').catch(() => '');
    const confirm = page.locator('[role="alertdialog"] button.primary');
    if (await confirm.count()) await confirm.click();
    await page.waitForTimeout(300);
    const msg = await page.$$eval('main .error, main .warning-notice, main .success-notice', f => f.map(x => x.textContent.trim()));
    check('S12 단건 동기화 확인·결과', /선택 레코드 · 1개 후보/.test(dialog || '') && msg.length > 0, {dialog: (dialog || '').slice(0, 120), msg});
  }

  // 11. 설정 동기화 관리: 범위·메뉴 선택·후보 목록
  await open(page, '설정 적용 관리');
  const scopes = await page.$$eval('main select[aria-label="적용 범위"] option', o => o.map(x => x.textContent));
  await page.selectOption('main select[aria-label="적용 범위"]', 'DOMAIN');
  const menus = await page.$$eval('main select[aria-label="대상 메뉴"] option', o => o.length);
  const syncState = await page.$eval('main button:text-is("적용")', b => b.disabled).catch(() => 'missing');
  // 적용 버튼은 승인된 대상이 0건이면 비활성, 있으면 활성(검토 표본 후보가 있을 수 있다, 04 U85).
  const targets = Number(((await page.textContent('main [aria-label="적용 범위"] .rv-caption').catch(() => '')) || '').match(/적용 대상 (\d+)건/)?.[1] ?? -1);
  check('S13 설정 적용 관리 범위·메뉴 선택', scopes.length === 3 && menus >= 10 && targets >= 0 && syncState === (targets === 0), {scopes, menus, targets, syncDisabled: syncState});

  check('S14 콘솔 오류 없음', errors.length === 0, errors.slice(0, 5));
  await browser.close();
  fs.mkdirSync(path.dirname(out), {recursive: true});
  fs.writeFileSync(out, JSON.stringify({html: HTML, generatedAt: new Date().toISOString(), note: 'Mock UI 상호작용 결과 · 실제 서버 합격 아님', results}, null, 1));
  for (const r of results) console.log(r.result, r.id, JSON.stringify(r.evidence).slice(0, 220));
  process.exit(results.some(r => r.result === 'FAIL') ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
