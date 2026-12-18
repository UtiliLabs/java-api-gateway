"""로컬 정본-UI 동기화 증거를 검사한다. 제품 빌드/업무 의미/시각 전수 시험은 별도다."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from hashlib import sha256
from docx import Document
import argparse, base64, json, os, re, subprocess, sys

ROOT = Path(__file__).resolve().parents[2]
UI = ROOT / 'admin-ui'
CACHE = ROOT / '.jag-local/admin-ui-review'
GALLERY = ROOT / '.jag-local/ui-preview'
BASE = ROOT / 'docs/artifacts/ui-sync-baseline.json'
# 02 B 원천표는 0부터 시작하는 python-docx 표 번호. 개정으로 순서 변경 시 원천 헤더/내용을 검토해 수정한다.
SOURCE = {'adapters':383,'adapters-tgt':384,'apis':385,'clients':386,'transaction-logs':387,'admin-accounts':422,'api-requests':424,'scopes':425,'keys-certificates':426,'tokens':427,'auth-history':428,'admin-audit':429}
# 31개 A절과 실제 초기 화면 소유 경계. 이 연결은 모든 행위 구현/통과를 뜻하지 않는다.
OWNERS = ['dashboard','adapters','adapters-tgt','adapters','apis','api-requests','auth-policies','keys-certificates','clients','scopes','tokens','auth-history','transaction-logs','adapters','instances','service-controls','log-settings','log-settings-file','notifications','value-extraction','value-validation','value-assignment','response-mapping','traffic-control','communication-policies','admin-accounts','role-groups','admin-audit','approvals','deployment-history','config-transfer']

def digest(data):
    return sha256(data).hexdigest()

def require(ok, message):
    if not ok:
        raise ValueError(message)

def parse_ts(path, pattern):
    return json.loads(re.search(pattern, path.read_text(encoding='utf-8'), re.S)[1])

def current_state():
    docs = sorted(ROOT.glob('JAG-Phase1-0[123]-*.docx'))
    require(len(docs) == 3, '정본 Word 3종이 필요합니다')
    ui_doc = next(p for p in docs if '-02-' in p.name)
    doc = Document(ui_doc)
    catalog = parse_ts(UI/'src/app/router/catalog.ts', r'screens:Screen\[\] = (\[.*?\]);')
    fixtures = parse_ts(UI/'review/fixtures.ts', r'= (\{.*\});')
    ids = [s['id'] for s in catalog]
    require(len(ids) == len(set(ids)) == 32 and set(ids) == set(fixtures), '화면/표본 집합 불일치')
    for s in catalog:
        require(len(s['columns']) == len(set(s['columns'])), f"{s['id']}: 중복 열")
        require(all(len(row) == len(s['columns']) for row in fixtures[s['id']]), f"{s['id']}: 열/값 불일치")
        for f in s.get('filters', []):
            require(0 <= f['column'] < len(s['columns']), f"{s['id']}: 필터/열 인덱스 불일치")
            # 합성 표시 열과 검색 레이블이 다른 원본 시안은 별도 전사 기준에서 정확 대조한다.
            if s['id'] not in ('instances','service-controls','log-settings','notifications','role-groups','auth-policies','deployment-history','api-requests','keys-certificates','scopes','tokens','admin-accounts'):
                require(s['columns'][f['column']] == f['label'] or (s['id']=='apis' and f=={'column':3,'label':'TGT Adapter ID','kind':'text','match':'exact','projection':'routeTarget'}), f"{s['id']}: 필터/열 불일치")
        if s['id'] in SOURCE:
            rows = [[c.text for c in r.cells] for r in doc.tables[SOURCE[s['id']]].rows]
            # r141 사용자 시간 표시 지시: 원본 인증 이력의 시간 전사값은 변경하지 않는다.
            expected_columns = list(rows[0])
            if s['id']=='auth-history':
                require(expected_columns[1]=='발생시간','인증 이력 시간 원천 변경')
                expected_columns[1]='발생일시'
            require(s['columns'] == expected_columns and fixtures[s['id']] == rows[1:], f"{s['id']}: 정본 표본 불일치")
    # API 목록의 비표시 참조 관계도 누락/중복/오연결을 허용하지 않는다.
    refs = parse_ts(UI/'review/api-references.ts', r'apiReferenceTables = (\[.*\]);')
    require(len(refs)==2, 'API 참조 원천표 2개 필요')
    for i, table in zip([419,420],refs):
        expected = [[c.text for c in r.cells] for r in doc.tables[i].rows]
        require(table == expected, f'API 참조 원천표 {i} 불일치')
        keys = [r[0] for r in table[1:]]
        require(len(keys)==len(set(keys)) and set(keys)=={r[0] for r in fixtures['apis']}, f'API 참조 원천표 {i} 식별자 불일치')
    api = next(s for s in catalog if s['id']=='apis')
    require([f['column'] for f in api['filters']]==[0,1,4,3] and api['filters'][2].get('projection')=='idList' and api['filters'][3]=={'column':3,'label':'TGT Adapter ID','kind':'text','match':'exact','projection':'routeTarget'}, 'API 기존 검색 및 추가 TGT 참조 검색 불일치')
    # 현행 A.18 파일 로그 조회의 6열/3조건 및 I100 표본을 명시적으로 대조한다.
    filelog = next(s for s in catalog if s['id'] == 'log-settings-file')
    require('기본 목록 대상 ID/구분/설정 레벨/실효 레벨/출처/적용 상태' in doc.tables[319].cell(1,1).text, 'A.18 조회 원천 변경: 재검수 필요')
    require(filelog['columns'] == ['대상 ID','대상 구분','설정 레벨','실효 레벨','출처','적용 상태'], '파일 로그 6열 불일치')
    require([f['label'] for f in filelog['filters']] == ['대상 ID','대상 구분','실효 레벨'], '파일 로그 필터 불일치')
    require(fixtures['log-settings-file'] == [['JAG-GATEWAY','환경 공통','INFO','INFO','환경 공통','적용 완료']], 'I100 표본 불일치')
    # 시안 기반 표본은 목록 원천표와 별도 분류한다. 기대 건수를 실제 fixture로부터 계산하지 않는다.
    policy = json.loads((ROOT/'docs/artifacts/ui-review/policy-list-source.json').read_text(encoding='utf-8'))['screens']
    expected_counts = {r.cells[0].text:r.cells[3].text for r in doc.tables[423].rows[1:]}
    policy_titles = {'value-extraction':'요청·응답 값 추출','value-validation':'요청·응답 값 검증','value-assignment':'요청·응답 값 설정','response-mapping':'응답 코드·메시지','traffic-control':'호출량·부하 제어','communication-policies':'통신·비동기 정책','approvals':'승인 관리','config-transfer':'설정 이관'}
    require(set(policy)==set(policy_titles), '대상 8개 시안 기준 누락')
    for key, expected in policy.items():
        screen = next(s for s in catalog if s['id']==key)
        require(expected_counts[policy_titles[key]]==str(len(expected['rows'])), f'{key}: 정본 표본 건수 불일치')
        require(screen['columns']==expected['columns'] and screen['filters']==expected['filters'] and fixtures[key]==expected['rows'], f'{key}: 원본 시안 전사 열/값/검색 불일치')
        require(digest((GALLERY/'images'/f"{expected['scene']}.png").read_bytes())==expected['sha256'], f'{key}: 시안 변경, 재전사·육안 검수 필요')
    # 원본 I086/I089/I095/I104/I110/I162의 목록 열·표본 및 내부 탭은 독립 기준으로 비교한다.
    operations_file = ROOT/'docs/artifacts/ui-review/operations-list-source.json'
    operations = json.loads(operations_file.read_text(encoding='utf-8'))['screens']
    require(set(operations)=={'instances','service-controls','log-settings','notifications','notification-recipients','role-groups'}, '운영 목록 원천 6종 누락')
    rec = parse_ts(UI/'src/features/notifications/model/recipient-screen.ts',r'recipientScreen:Screen = (\{.*\});')
    rec_rows = parse_ts(UI/'review/notification-recipients.ts',r'recipientRows = (\[.*\]);')
    for key, expected in operations.items():
        current = rec if key=='notification-recipients' else next(s for s in catalog if s['id']==key)
        current_rows = rec_rows if key=='notification-recipients' else fixtures[key]
        expected_columns=list(expected['columns'])
        if key=='instances':
            require(expected_columns[3]=='설정 세대','인스턴스 설정 버전 원천 변경')
            expected_columns[3]='설정 버전'
        require(current['columns']==expected_columns and current['filters']==expected['filters'] and current_rows==expected['rows'], f'{key}: 운영 시안 전사 불일치')
        require(digest((GALLERY/'images'/f"{expected['scene']}.png").read_bytes())==expected['sha256'], f'{key}: 원본 시안 변경')
    for key,title in {'instances':'인스턴스 관리','service-controls':'서비스 통제 관리','log-settings':'로그 설정 — DB 로그','role-groups':'권한 그룹 관리'}.items():
        require(expected_counts[title]==str(len(operations[key]['rows'])),f'{key}: 정본 기대 건수 불일치')
    require(expected_counts['알림 설정 관리']==f"수신 대상 {len(rec_rows)} / 발송 규칙 {len(fixtures['notifications'])}", '알림 정본 기대 건수 불일치')
    require({r[3] for r in fixtures['notifications']} <= {r[1] for r in rec_rows}, '알림 수신 그룹 참조 불일치')
    require(fixtures['approvals']==fixtures['api-requests'], '승인 관리/API 신청 표본 원천 불일치')
    # 원본 I198의 관리자 그룹 배치와 02 §4.33 기본 업무 수를 별도 기준으로 검사한다.
    menu = fixtures['menu-management']
    require(len(menu)==40 and sum(r[2]=='업무 화면' for r in menu)==30 and sum(r[2]=='탐색 그룹' for r in menu)==10, '메뉴 기본 업무/그룹 수 불일치')
    require([(r[0],r[4],r[5]) for r in menu if r[0] in ('ADM','RBAC','MENU','AUDIT')]==[('ADM','10','표시 (보호)'),('RBAC','20','표시 (보호)'),('MENU','30','표시 (보호)'),('AUDIT','40','표시')], 'I198 관리자 그룹 보호/순서 불일치')
    require([(r[0],r[1],r[3]) for r in menu if r[0] in ('CATALOG-GROUP','COMMON-CODES','COMMON-MESSAGES')]==[('CATALOG-GROUP','공통 설정 관리','시스템 관리'),('COMMON-CODES','공통 코드 관리','공통 설정 관리'),('COMMON-MESSAGES','공통 메시지 관리','공통 설정 관리')], 'C220 신규 메뉴 연결 불일치')
    require(all(next(s for s in catalog if s['id']==key)['filters'][0].get('match')=='exact' for key in ('value-extraction','value-validation','value-assignment','response-mapping','traffic-control','communication-policies','config-transfer')), '업무 ID 정확 일치 누락')

    # 02 I048/I173의 독립 전사본. 미확보 5행을 임의 합성하거나 전체 수용으로 기록하지 않는다.
    extra_source = ROOT/'docs/artifacts/ui-review/source-lists-r107.json'
    extra = json.loads(extra_source.read_text(encoding='utf-8'))['screens']
    require(set(extra)=={'auth-policies','deployment-history'}, '인증/적용 원본 목록 누락')
    for key, item in extra.items():
        screen=next(s for s in catalog if s['id']==key)
        title=screen['title']
        require(expected_counts[title]==str(item['expectedCount']), f'{key}: 원천 기대 건수 불일치')
        expected_columns=list(item['columns'])
        if key=='deployment-history':
            require(expected_columns[1]=='Generation' and expected_columns[4]=='ACK','적용 이력 원천 변경')
            expected_columns[1]='설정 버전';expected_columns[4]='인스턴스 적용 현황'
        require(screen['columns']==expected_columns and screen['filters']==item['filters'] and fixtures[key]==item['rows'], f'{key}: 독립 원본 전사 불일치')
        require(digest((GALLERY/'images'/f"{item['scene']}.png").read_bytes())==item['sha256'], f'{key}: 시안 변경')
    require(len(extra['auth-policies']['rows'])==2 and len(extra['deployment-history']['rows'])==20, '원본 확인 행 범위 변경')
    # 기존 원천표의 기본 검색 계약 누락을 회귀 방지한다. PII 조회는 정확 일치만 허용하는 검토 표본이다.
    search_source = json.loads((ROOT/'docs/artifacts/ui-review/search-contract-r107.json').read_text(encoding='utf-8'))['filters']
    require(set(search_source)=={'api-requests','keys-certificates','scopes','tokens','admin-accounts'}, '추가 기본 검색 5업무 누락')
    for key, expected in search_source.items():
        screen=next(s for s in catalog if s['id']==key)
        require(screen['filters']==expected and len(expected)==3, f'{key}: 원천 기본 검색 3조건 불일치')
    require(search_source['admin-accounts'][1]['match']=='exact', '가상 개인정보 부분 검색 금지')
    actions = []
    for table in doc.tables:
        if table.cell(0,0).text != '행위 ID / 위치':
            continue
        idx = len(actions)
        require(idx < len(OWNERS), 'A절 수 변경')
        keys = [key for row in table.rows[1:] for line in row.cells[0].text.splitlines() for key in re.findall(r'\b[A-Z]+-(?:\d+|[A-Z]+)\b', line)]
        actions.append({'section':f'A.{idx+1:02}', 'route':OWNERS[idx], 'actionIds':keys, 'contractSha256':digest(json.dumps([[c.text for c in row.cells] for row in table.rows],ensure_ascii=False).encode())})
    require(len(actions) == len(OWNERS) and set(OWNERS) <= set(ids), '행위표 소유 연결 불일치')
    all_ids = [key for a in actions for key in a['actionIds']]
    require(len(all_ids) == len(set(all_ids)), 'A절 행위 ID 중복')
    manifest = json.loads((GALLERY/'manifest.json').read_text(encoding='utf-8'))
    require(manifest['source'] == ui_doc.name and manifest['sourceSha256'] == digest(ui_doc.read_bytes()), '시안 갤러리 정본 버전 불일치')
    with ZipFile(ui_doc) as z:
        for sc in manifest['scenes']:
            raw = z.read('word/'+sc['source']); copy = (GALLERY/sc['path']).read_bytes()
            require(digest(raw) == digest(copy) == sc['sha256'], f"{sc['id']}: 시안 사본 불일치")
    gallery_html = (GALLERY/'index.html').read_text(encoding='utf-8')
    data = re.search(r'<script[^>]*id="data"[^>]*>(.*?)</script>', gallery_html, re.S)
    require(data and json.loads(data[1])['scenes'] == manifest['scenes'], '시안 탐색 HTML 색인 불일치')
    html = (UI/'preview.html').read_text(encoding='utf-8')
    scripts = re.findall(r'<script>(.*?)</script>', html, re.S)
    require(len(scripts) == 3, '단일 HTML script 수 불일치')
    for value,name in zip(scripts,['react.js','react-dom.js','app.js']):
        require(value == (CACHE/name).read_text(encoding='utf-8'), f'{name}: HTML 내장 소스 불일치')
        require("'sha256-"+base64.b64encode(sha256(value.encode()).digest()).decode()+"'" in html, f'{name}: CSP 해시 불일치')
    require(re.search(r'<style>(.*?)</style>',html,re.S)[1] == (UI/'src/styles/theme.css').read_text(encoding='utf-8') == (CACHE/'theme.css').read_text(encoding='utf-8'), 'CSS 불일치')
    # 별도 임시 위치에 현재 TSX를 다시 변환하여 실제 산출물과 바이트 단위 비교한다.
    with TemporaryDirectory() as tmp:
        env = os.environ.copy()
        if not env.get('NODE_PATH'):
            env['NODE_PATH'] = subprocess.check_output(['npm','root','-g'],text=True).strip()
        subprocess.run(['node',str(UI/'tools/offline-preview.cjs'),str(CACHE/'react.js'),str(CACHE/'react-dom.js'),tmp],check=True,env=env,capture_output=True)
        for name in ['app.js','theme.css','index.html']:
            require((Path(tmp)/name).read_bytes() == (CACHE/name).read_bytes(), f'{name}: React 원천 재생성 결과 불일치')
    paths = sorted(p for p in UI.rglob('*') if p.is_file() and 'node_modules' not in p.parts and 'dist' not in p.parts)
    return {'word':{p.name:digest(p.read_bytes()) for p in docs},'uiFiles':{str(p.relative_to(ROOT)):digest(p.read_bytes()) for p in paths},'operationSceneRoutes':len(operations),'operationSceneRows':sum(len(v['rows']) for v in operations.values()),'operationSourceSha256':digest(operations_file.read_bytes()),'internalNotificationRows':len(rec_rows),'policySceneRoutes':len(policy),'policySceneRows':sum(len(v['rows']) for v in policy.values()),'policySourceSha256':digest((ROOT/'docs/artifacts/ui-review/policy-list-source.json').read_bytes()),'galleryScenes':len(manifest['scenes']),'routeCount':len(ids),'sourceTableRoutes':len(SOURCE),'sourceTableCount':len(SOURCE)+len(refs),'sourceRows':sum(len(fixtures[k]) for k in SOURCE)+sum(len(t)-1 for t in refs),'fixtureRows':sum(map(len,fixtures.values())),'actionCount':len(all_ids),'actionTables':actions,'additionalOwners':{'menu-management':'02 §4.33 / U29; 별도 7개 조작 계약','my-account/session':'02 §4.32 / U30; A절 31개 이외','adapters-tgt':'A.02/03/04/14 공유 계약'}}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--record', metavar='REVIEW_REASON', help='업무 의미/변경 영향 검수 후에만 현행 구조 기준선을 기록')
    args=parser.parse_args()
    state=current_state()
    if args.record:
        require(len(args.record.strip())>=15,'변경 이유/검수 범위를 구체적으로 기록')
        BASE.write_text(json.dumps({'reviewReason':args.record,'state':state},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    else:
        require(BASE.exists(),'검수 기준선 누락')
        require(json.loads(BASE.read_text(encoding='utf-8'))['state']==state,'정본 또는 UI 변경 감지: 영향 검수 및 HTML 재생성 후 기준선 갱신 필요')
    print(json.dumps({k:state[k] for k in ['routeCount','sourceTableRoutes','sourceTableCount','sourceRows','fixtureRows','galleryScenes','actionCount']},ensure_ascii=False))
    print('PASS: 정본-표본-시안-소스 재생성-HTML/CSP 구조 대조. 의미/운영 인수는 별도.')

if __name__ == '__main__':
    try: main()
    except Exception as exc:
        print(f'FAIL: {exc}',file=sys.stderr); sys.exit(1)
