# 정본·README 공용 그림 생성기(04 U62). 실행: python docs/tools/build-diagrams.py
# 그림은 손으로 고치지 않는다. 구조가 바뀌면 이 파일의 해당 함수만 고치고 다시 실행한다.
# 산출: docs/images/*.svg(내부 문서), .github/readme/*.svg(공개 README용 — 제품 소개 수준만)
# 색은 관리 콘솔과 같은 브랜드 두 색(--brand, --brand-nav)과 그 옅은 톤만 쓴다.
import math
import os
from xml.sax.saxutils import escape

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
NAVY, BRAND = '#0c1a33', '#2f5fe3'
INK, SUB, LINE = '#14213a', '#5c6b84', '#d5dde9'
T1, T2, T3 = '#eef3ff', '#dfe8ff', '#f6f8fb'   # 브랜드 옅은 톤 2단계, 중립 바탕
FONT = "Pretendard, 'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif"


class Svg:
    def __init__(self, w, h, title, sub=''):
        self.w, self.h, self.o = w, h, []
        self.title = title
        self.sub = sub
        self.text(36, 48, title, 22, INK, 700)
        if sub: self.text(36, 74, sub, 13.5, SUB)

    def add(self, x): self.o.append(x)

    def text(self, x, y, s, size=13, fill=INK, weight=500, anchor='start'):
        self.add(f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}" font-weight="{weight}" text-anchor="{anchor}">{escape(s)}</text>')

    def rect(self, x, y, w, h, fill='#fff', stroke=LINE, r=12, dash='', sw=1.2):
        d = f' stroke-dasharray="{dash}"' if dash else ''
        self.add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>')

    def box(self, x, y, w, h, title, lines=(), kind='plain', center=False, num=None):
        """kind: plain 흰 상자 · tint 옅은 브랜드 · key 남색(핵심) · soft 중립 바탕"""
        fill, stroke, tc, lc = {'plain': ('#fff', LINE, INK, SUB), 'tint': (T1, '#c4d4fb', INK, '#42527080'[:7]),
                                'key': (NAVY, NAVY, '#fff', '#b9c6e4'), 'soft': (T3, LINE, INK, SUB)}[kind]
        self.rect(x, y, w, h, fill, stroke)
        tx = x + w / 2 if center else x + 16
        anc = 'middle' if center else 'start'
        n = len(lines)
        block = 16 + n * 19
        ty = y + (h - block) / 2 + 13 if center or h < 70 else y + 27
        if num is not None:
            self.add(f'<circle cx="{x + 24}" cy="{ty - 5}" r="11" fill="{BRAND}"/>')
            self.text(x + 24, ty - 0.8, str(num), 12, '#fff', 700, 'middle')
            tx = x + 43
        self.text(tx, ty, title, 14.5, tc, 650, anc)
        for i, s in enumerate(lines):
            self.text(x + 16 if num is not None else tx, ty + 21 + i * 19, s, 12.3, lc, 450, anc)

    def arrow(self, pts, color=BRAND, label='', lx=None, ly=None, dash='', both=False, sw=1.8):
        d = 'M' + ' L'.join(f'{x} {y}' for x, y in pts)
        m = 'b' if color == BRAND else 'g'
        s = f' marker-start="url(#{m}s)"' if both else ''
        da = f' stroke-dasharray="{dash}"' if dash else ''
        self.add(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{sw}" stroke-linejoin="round" marker-end="url(#{m})"{s}{da}/>')
        if label:
            if lx is None: lx, ly = (pts[0][0] + pts[-1][0]) / 2, (pts[0][1] + pts[-1][1]) / 2 - 9
            self.text(lx, ly, label, 12, SUB, 500, 'middle')

    def out(self):
        mk = ''.join(f'<marker id="{i}" viewBox="0 0 10 10" refX="8.6" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0.8 L9 5 L0 9.2 Z" fill="{c}"/></marker>'
                     for i, c in (('b', BRAND), ('bs', BRAND), ('g', SUB), ('gs', SUB)))
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.w} {self.h}" width="{self.w}" height="{self.h}" role="img" aria-label="{escape(self.title)}" font-family="{FONT}">'
                f'<title>{escape(self.title)}</title><desc>{escape(self.sub)}</desc><defs>{mk}</defs>'
                f'<rect x="0.6" y="0.6" width="{self.w - 1.2}" height="{self.h - 1.2}" rx="18" fill="#fff" stroke="{LINE}"/>' + ''.join(self.o) + '</svg>\n')


def overview():
    s = Svg(1200, 560, '전체 구성', 'WAR 하나 · 관리 평면과 거래 실행 평면 분리 · 필수 외부 서버는 PostgreSQL뿐')
    s.rect(330, 104, 540, 288, T1, '#c4d4fb', 16)
    s.text(350, 132, 'JAG (외부 Tomcat 11 · Java 25)', 14.5, INK, 700)
    s.text(850, 132, '1대부터 여러 대까지 같은 구조', 12.3, SUB, 500, 'end')
    s.box(350, 150, 500, 92, '거래 실행 평면', ['라우팅 · 인증·인가 · 호출량 제어 · 값 정책 · Adapter별 격리 · 응답 처리', '메모리에 올린 불변 설정으로만 판단 (거래 중 설정 조회 없음)'], 'key')
    s.box(350, 262, 240, 110, '운영 콘솔 · 관리 API', ['등록 → 승인 → 동기화', '권한 · 감사 · 통계 · 알림'], 'plain')
    s.box(610, 262, 240, 110, '거래 기록 저널', ['응답 전에 로컬 디스크에 보존', '묶어서 DB에 적재'], 'plain')
    s.box(36, 150, 214, 92, '수신 시스템 (SRC)', ['HTTP/HTTPS · Kafka', 'RabbitMQ'], 'plain')
    s.box(950, 150, 214, 92, '대상 시스템 (TGT)', ['HTTP/HTTPS · Kafka', 'RabbitMQ'], 'plain')
    s.box(36, 271, 214, 92, '운영자 브라우저', ['관리 전용 포트로만 접속'], 'plain')
    s.arrow([(250, 184), (346, 184)], label='요청')
    s.arrow([(346, 212), (250, 212)], SUB, '응답', 298, 230)
    s.arrow([(854, 184), (946, 184)], label='요청')
    s.arrow([(946, 212), (854, 212)], SUB, '응답', 900, 230)
    s.arrow([(250, 317), (346, 317)])
    s.box(350, 440, 500, 88, 'PostgreSQL 17', ['설정·승인·권한·감사의 기준 · 거래 기록 · 통계 · 전역 한도', '인스턴스 사이의 변경 신호(LISTEN/NOTIFY)도 여기서'], 'soft')
    s.arrow([(470, 374), (470, 436)], SUB, '저장·조회', 432, 411, both=True)
    s.arrow([(730, 374), (730, 436)], SUB, '묶음 적재', 768, 411)
    s.arrow([(600, 436), (600, 246)], BRAND, '', dash='5 4')
    s.text(612, 411, '활성 설정', 12, SUB, 500)
    return s


def app_architecture():
    # 프로토콜 갈래를 구분하려고 이 그림만 HTTP 파랑 · Camel 초록 · 실행 엔진 보라 세 색을 쓴다.
    B,G,V='#2f5fe3','#0d9488','#7c5ce0'
    TB,TG,TV='#eef3ff','#e9f8f5','#f3effe'
    s=Svg(1200,850,'애플리케이션 아키텍처','프로토콜마다 검증된 엔진이 받고 보내며, 업무 판단은 공통 실행기 한 곳에서 한다')
    for c,n in((B,'b1'),(G,'g1'),(V,'v1')):
        s.add(f'<defs><marker id="{n}" viewBox="0 0 10 10" refX="8.6" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto"><path d="M0 0.8 L9 5 L0 9.2 Z" fill="{c}"/></marker></defs>')
    def ar(x1,x2,y,c):
        n={B:'b1',G:'g1',V:'v1'}[c]
        s.add(f'<path d="M{x1} {y} L{x2} {y}" stroke="{c}" stroke-width="2.2" marker-end="url(#{n})"/>')
    def pill(x,y,w,t,c,fill='#fff',h=30,size=13.5,tc=INK):
        s.rect(x,y,w,h,fill,c,h/2,sw=1.3); s.text(x+w/2,y+h/2+4.8,t,size,tc,600,'middle')
    # WAR 컨테이너
    s.rect(206,98,788,606,'#f8fafd','#c9d5ea',18,sw=1.5)
    s.text(228,130,'JAG · WAR 하나',16.5,INK,700)
    x=974
    for t,w in(('Spring Boot 4.1',126),('Java 25 가상 스레드',158),('Tomcat 11',94)):
        x-=w; pill(x,110,w,t,'#c4d4fb','#fff',29,13,'#33476e'); x-=8
    s.text(105,140,'수신 시스템 (SRC)',13.5,SUB,650,'middle'); s.text(1095,140,'대상 시스템 (TGT)',13.5,SUB,650,'middle')
    lanes=[(156,100,B,TB,['HTTP / HTTPS']),(270,184,G,TG,['TCP','Kafka','RabbitMQ','SFTP','로컬 파일']),(468,104,V,TV,None)]
    for i,(y,h,c,t,ps) in enumerate(lanes):
        for side,px in(('in',34),('out',1024)):
            p=ps or (['스케줄','DB'] if side=='in' else ['DB'])
            H=len(p)*30+(len(p)-1)*7; y0=y+(h-H)/2
            for k,q in enumerate(p): pill(px,y0+k*37,142,q,c)
        for bx in(228,752): s.rect(bx,y,220,h,t,c,14,sw=1.5)
        m=y+h/2
        ar(182,224,m,c); ar(452,484,m,c); ar(716,748,m,c); ar(976,1020,m,c)
    def eng(x,y,t,ls,c):
        s.text(x+18,y,t,16.5,c,750)
        for k,l in enumerate(ls): s.text(x+18,y+23+k*20,l,13.2,'#42526f',500)
    eng(228,186,'Spring Cloud Gateway',['Server Web MVC','라우팅 · 헤더 · 경로 재작성'],B)
    eng(752,186,'Apache HttpClient 5',['연결 풀 · TLS / mTLS','대상 서버별 분배'],B)
    for bx,sub in((228,'연결 · 수신 · 소비'),(752,'연결 · 송신 · 전송 확인')):
        eng(bx,300,'Apache Camel',[sub],G)
        for k,(a,w) in enumerate((('netty',86),('kafka',90),('rabbitmq',86),('sftp',90),('file',86))):
            pill(bx+18+(k%2)*94,338+(k//2)*36,w,a,'#8fd3c8','#fff',29,13,'#0b5f57')
    eng(228,498,'JAG 실행 엔진',['CronExpression · 근무일','DB 작업 큐 · 중복 실행 방지'],V)
    eng(752,498,'Spring JDBC',['HikariCP · 청크 처리','EDI 변환 StAEDI'],V)
    # 공통 실행기
    s.rect(488,156,224,416,NAVY,NAVY,16)
    s.text(600,188,'공통 실행기',18,'#fff',750,'middle'); s.text(600,210,'모든 거래가 같은 단계로',13,'#b9c6e4',500,'middle')
    for k,(a,b) in enumerate((('인증 · 인가','Spring Security OAuth2'),('호출량 제어','Bucket4j'),('전문 처리 · 정책','Jackson · CEL · RE2/J'),('장애 격리 · 재시도','Resilience4j'),('거래 기록 보존','Artemis 저널'))):
        y=224+k*67; s.rect(502,y,196,59,'#1a2d52','#31487a',10)
        s.text(600,y+25,a,14.5,'#fff',650,'middle'); s.text(600,y+45,b,13,'#9dbbff',600,'middle')
    # 설정·기록 줄
    for bx,w,a,b in((228,220,'관리 API','Spring MVC · 관리 전용 포트'),(488,224,'설정 스냅샷','메모리 보관 · 한 번에 교체'),(752,220,'기록 적재기','저널 → DB 묶음 적재')):
        s.rect(bx,616,w,68,'#fff','#c4d4fb',12); s.text(bx+w/2,645,a,15,INK,700,'middle'); s.text(bx+w/2,667,b,13,SUB,500,'middle')
    s.rect(34,606,142,88,'#fff','#c4d4fb',12); s.text(105,633,'운영 콘솔',15,INK,700,'middle'); s.text(105,655,'React 19',13,SUB,500,'middle'); s.text(105,674,'Ant Design 6',13,SUB,500,'middle')
    ar(180,224,650,B)
    s.arrow([(570,612),(570,576)],BRAND); s.text(560,599,'설정 읽기',12.5,SUB,500,'end')
    s.arrow([(660,574),(660,594),(862,594),(862,612)],SUB)
    # 저장소
    s.rect(228,758,744,64,T3,'#b9c7de',14,sw=1.5)
    s.text(600,786,'PostgreSQL 17',16.5,INK,750,'middle'); s.text(600,808,'설정 · 권한 · 감사 · 거래 기록 · 통계 · 작업 큐',13,SUB,500,'middle')
    s.arrow([(338,688),(338,754)],SUB); s.text(350,732,'저장',12.5,SUB)
    s.arrow([(600,754),(600,688)],BRAND); s.text(612,732,'LISTEN / NOTIFY',12.5,SUB)
    s.arrow([(862,688),(862,754)],SUB); s.text(874,732,'JDBC 일괄 저장',12.5,SUB)
    return s


def request_flow():
    s = Svg(1200, 470, '거래 한 건이 지나가는 길', '모든 프로토콜이 같은 단계를 거친다. 어느 단계에서 멈춰도 이유가 기록되고 응답은 한 번만 나간다')
    st = [('수신·식별', ['거래 UID 발급', '제한 시간 시작']), ('거래 찾기', ['수신 경로(URI·전문 코드)', '메모리 색인 조회']), ('인증·인가', ['Client · 허용 IP', 'Scope · 사용 권한']),
          ('통제', ['점검·긴급 차단', '호출량·동시 처리']), ('요청 정책', ['값 추출·검증', '값 설정'])]
    st2 = [('송신 기록', ['저널에 먼저 보존', '(보낸 사실의 증거)']), ('대상 호출', ['Adapter별 연결 풀', 'Circuit Breaker']), ('응답 정책', ['응답 코드 변환', '원본 바이트 보존']),
           ('최종 기록', ['결과를 저널에 보존', '']), ('응답', ['한 번만 종료', '자원 회수'])]
    w, gap, x0 = 206, 24.5, 36
    for i, (t, l) in enumerate(st):
        x = x0 + i * (w + gap)
        s.box(x, 104, w, 92, t, l, 'tint' if i else 'plain', num=i + 1)
        if i: s.arrow([(x - gap + 2, 150), (x - 3, 150)])
    for i, (t, l) in enumerate(st2):
        x = x0 + (4 - i) * (w + gap)
        s.box(x, 250, w, 92, t, [k for k in l if k], 'key' if i == 1 else ('tint' if i < 4 else 'plain'), num=i + 6)
        if i: s.arrow([(x + w + gap - 2, 296), (x + w + 3, 296)])
    xr = x0 + 4 * (w + gap) + w / 2
    s.arrow([(xr, 198), (xr, 246)])
    s.rect(36, 376, 1128, 62, T3, LINE)
    s.text(56, 402, '막히면', 13.5, INK, 700)
    for x, t in ((112, '3단계 인증·인가 실패  401 · 403'), (390, '4단계 한도 초과 429 · 차단·점검 503'), (700, '7단계 대상 지연 504 · 대상 오류 502')):
        s.text(x, 402, t, 12.8, INK, 500)
    s.text(112, 424, '보냈지만 결과를 모르는 거래는 성공·실패로 단정하지 않고 "결과 미확인"으로 남기며 자동으로 다시 보내지 않는다.', 12.8, SUB, 500)
    return s


def config_sync():
    s = Svg(1200, 500, '설정이 반영되는 길', 'DB에 먼저 저장하고, 서버를 끄지 않고 모든 인스턴스에 반영한다')
    for i, (t, l) in enumerate([('변경 후보 저장', ['운영 콘솔에서 입력', '서버가 다시 검증']), ('승인', ['거래·값 설정에만 필요', '승인 권한자는 즉시 승인']), ('적용', ['승인된 변경을 골라 적용', '관리 메뉴는 저장하면 바로'])]):
        x = 36 + i * 250
        s.box(x, 112, 218, 92, t, l, 'tint', num=i + 1)
        if i: s.arrow([(x - 30, 158), (x - 4, 158)])
    s.box(36, 270, 718, 74, 'PostgreSQL — 단 하나의 기준', ['후보 · 승인 · 활성 설정 버전 · 인스턴스별 적용 결과'], 'soft')
    for x in (145, 395, 645): s.arrow([(x, 206), (x, 266)], SUB)
    s.rect(836, 104, 328, 300, T1, '#c4d4fb', 16)
    s.text(856, 132, '각 인스턴스', 14.5, INK, 700)
    s.text(1144, 132, '거래 처리는 계속', 12.3, SUB, 500, 'end')
    s.box(856, 148, 288, 58, '변경분을 가져와 전부 준비', ['거래 스레드 밖에서 검증·컴파일'], 'plain', num=4)
    s.box(856, 232, 288, 58, '한 번에 교체', ['처리 중 거래는 시작할 때 설정으로 끝'], 'key', num=5)
    s.box(856, 316, 288, 58, '적용 결과 보고', ['버전 · 시각 · 실패 사유'], 'plain', num=6)
    s.arrow([(1000, 208), (1000, 228)]); s.arrow([(1000, 292), (1000, 312)])
    s.arrow([(756, 290), (796, 290), (796, 177), (852, 177)], label='신호 + 조회', lx=796, ly=166)
    s.arrow([(852, 345), (796, 345), (796, 326), (758, 326)], SUB)
    s.rect(36, 424, 1128, 46, T3, LINE)
    s.text(56, 452, '놓치지 않는 이유', 13.2, INK, 700)
    s.text(172, 452, '신호가 유실돼도 10초마다 스스로 DB와 대조한다 · 준비에 실패하면 기존 설정으로 계속 처리한다 · 일부만 적용되면 "일부 적용"으로 표시한다', 12.6, SUB)
    return s


def journal():
    s = Svg(1200, 440, '거래 기록이 사라지지 않는 길', '거래마다 DB를 기다리지 않는다. 먼저 로컬 저널에 확실히 남기고, 묶어서 DB에 옮긴다')
    s.box(36, 128, 200, 100, '거래 처리', ['송신 직전 · 응답 직전에', '기록을 남기고 진행'], 'tint')
    s.box(312, 128, 236, 100, '내장 저널 (Artemis)', ['디스크에 쓴 것을 확인(fsync)', '여러 거래를 한 번에 커밋'], 'key')
    s.box(624, 128, 212, 100, '적재기', ['최대 1,000건 또는 5초 묶음', '전용 DB 연결 2개'], 'tint')
    s.box(912, 104, 252, 148, 'PostgreSQL', ['거래 기록 · 단계 · 전문', '인증·차단 사건', '시간별 통계 (같은 트랜잭션)', '', ''][:3], 'soft')
    s.text(928, 222, '중복 적재돼도 한 번만 반영', 12.3, BRAND, 600)
    s.arrow([(238, 178), (308, 178)], label='보존')
    s.arrow([(550, 178), (620, 178)], label='읽기')
    s.arrow([(838, 178), (908, 178)], label='저장')
    s.arrow([(1038, 254), (1038, 290), (430, 290), (430, 232)], SUB, 'DB 저장을 확인한 뒤에만 저널에서 정리', 734, 282)
    for i, (t, l) in enumerate([('DB가 멈추면', ['거래는 계속 · 기록은 저널에 쌓임', '복구되면 자동 적재']), ('서버가 갑자기 꺼지면', ['저널에서 다시 읽어 적재', '결과 없는 거래는 "결과 미확인"']),
                                ('디스크가 차면', ['버리지 않고 먼저 경고', '위험 수위에서 새 거래를 거절'])]):
        s.box(36 + i * 384, 324, 360, 86, t, l, 'plain')
    return s


def roles():
    s = Svg(1200, 430, '서버 배치 — 같은 WAR, 실행 역할만 다르게', 'jag.node.roles 값 하나로 정한다. 별도 제품·별도 빌드·별도 DB는 없다')
    s.rect(36, 104, 440, 286, T3, LINE, 16)
    s.text(56, 132, '겸용 (기본)', 15, INK, 700); s.text(456, 132, '서버를 나눌 수 없는 환경', 12.3, SUB, 500, 'end')
    s.box(56, 152, 400, 108, 'GATEWAY,ADMIN', ['업무 포트 + 관리 포트', '1대로 시작해 그대로 여러 대로 늘림'], 'key')
    s.box(56, 306, 400, 58, 'PostgreSQL', [], 'plain', center=True)
    s.arrow([(256, 262), (256, 302)], SUB, both=True)
    s.rect(512, 104, 652, 286, T1, '#c4d4fb', 16)
    s.text(532, 132, '분리', 15, INK, 700); s.text(1144, 132, '관리 작업이 업무 처리에 부하를 주지 않게', 12.3, SUB, 500, 'end')
    s.box(532, 152, 196, 108, 'GATEWAY ①', ['업무 포트만', '관리 경로 없음(404)'], 'key')
    s.box(740, 152, 196, 108, 'GATEWAY ②…N', ['업무 포트만', '필요한 만큼 추가'], 'key')
    s.box(948, 152, 196, 108, 'ADMIN', ['관리 포트만', '거래 처리 안 함'], 'plain')
    s.box(532, 306, 612, 58, 'PostgreSQL — 서로 직접 부르지 않고 DB로만 주고받음', [], 'plain', center=True)
    for x in (630, 838, 1046): s.arrow([(x, 262), (x, 302)], SUB, both=True)
    return s


def modules():
    s = Svg(1200, 590, '모듈 지도 — io.utililabs.jag', '화살표는 의존 방향. 거꾸로 부르는 코드는 구조 검사(ArchUnit)가 막는다')
    def group(x, y, w, h, title, sub, items, cols, kind='plain'):
        s.rect(x, y, w, h, T1 if kind == 'tint' else T3, '#c4d4fb' if kind == 'tint' else LINE, 16)
        s.text(x + 20, y + 28, title, 14.5, INK, 700); s.text(x + w - 20, y + 28, sub, 12, SUB, 500, 'end')
        cw = (w - 40 - (cols - 1) * 12) / cols
        for i, (n, d) in enumerate(items):
            s.box(x + 20 + (i % cols) * (cw + 12), y + 44 + (i // cols) * 62, cw, 52, n, [d], 'plain')
    s.box(36, 108, 1128, 70, 'bootstrap — 조립 · 설치 · 종료', ['실행 역할(GATEWAY·ADMIN)에 따라 아래 모듈을 조립하고 순서대로 종료한다. 업무 로직 없음'], 'key')
    group(36, 214, 548, 236, '거래 실행 평면', '메모리 설정으로 거래 처리', [('gateway', '거래 조립·수명주기'), ('adapter', '연결·전송·TLS'), ('apicatalog', '라우팅·사용 권한'), ('policy', '추출·검증·설정·응답'), ('traffic', '호출량·동시 처리'), ('asyncjob', '비동기·Callback'), ('oauth', '인증·토큰'), ('keymaterial', '키·인증서·암호'), ('transaction', '거래 기록·저널')], 3, 'tint')
    group(616, 214, 548, 236, '관리 평면', '콘솔 · 승인 · 운영', [('admin', '계정·세션·권한·메뉴'), ('approval', '신청·승인'), ('transfer', '설정 이관'), ('configuration', '설정 버전·동기화'), ('logconfig', '로그 정책'), ('operations', '상태·통제·통계'), ('notification', '알림'), ('audit', '감사 기록')], 3)
    s.box(36, 486, 1128, 70, 'shared — 업무를 모르는 공통', ['오류 · 입력 검증 · 조회 상한 · 시간 · 식별자 · 엑셀. 어떤 업무 모듈도 참조하지 않는다'], 'soft')
    s.arrow([(310, 180), (310, 210)], SUB); s.arrow([(890, 180), (890, 210)], SUB)
    s.arrow([(310, 452), (310, 482)], SUB); s.arrow([(890, 452), (890, 482)], SUB)
    return s


def data_model():
    s = Svg(1200, 620, '데이터 모델 한눈에 보기', '파란 선은 설정이 거래로 이어지는 길, 회색 선은 참조. 전체 열은 §6.3·§6.4')
    def grp(x, y, w, h, t, kind='soft'):
        s.rect(x, y, w, h, T1 if kind == 'tint' else T3, '#c4d4fb' if kind == 'tint' else LINE, 16); s.text(x + 18, y + 26, t, 14, INK, 700)
    grp(36, 100, 1128, 130, '설정·적용', 'tint')
    for i, (t, l) in enumerate([('config_object', '설정 대상 (고유 ID)'), ('config_version', '바꿀 때마다 새 버전'), ('config_reference', '설정 사이의 참조'), ('release_snapshot', '함께 적용할 묶음'), ('active_release', '지금 쓰는 버전')]):
        x = 54 + i * 222
        s.box(x, 142, 196, 70, t, [l], 'key' if i == 4 else 'plain')
        if i: s.arrow([(x - 24, 177), (x - 3, 177)])
    grp(36, 262, 360, 150, '권한·승인·감사')
    s.box(54, 302, 156, 46, 'admin_user', [], 'plain', center=True); s.box(222, 302, 156, 46, 'admin_role', [], 'plain', center=True)
    s.box(54, 356, 156, 46, 'approval_request', [], 'plain', center=True); s.box(222, 356, 156, 46, 'audit_event', [], 'plain', center=True)
    grp(420, 262, 360, 150, '인증·인가')
    s.box(438, 302, 156, 46, 'oauth_client', [], 'plain', center=True); s.box(606, 302, 156, 46, 'api_access_grant', [], 'plain', center=True)
    s.box(438, 356, 156, 46, 'oauth_token', [], 'plain', center=True); s.box(606, 356, 156, 46, 'certificate_profile', [], 'plain', center=True)
    grp(804, 262, 360, 150, '인스턴스·적용 결과')
    s.box(822, 302, 156, 46, 'node_instance', [], 'plain', center=True); s.box(990, 302, 156, 46, 'endpoint_health', [], 'plain', center=True)
    s.box(822, 356, 324, 46, 'node_deployment_status', [], 'plain', center=True)
    s.arrow([(1040, 214), (1040, 258)], BRAND, '인스턴스마다 적용', 1104, 250)
    s.arrow([(216, 260), (216, 232)], SUB, '승인된 버전만', 270, 250); s.arrow([(600, 260), (600, 232)], SUB)
    grp(36, 444, 744, 146, '거래 기록 — 내부 UID(tx_id)로 연결', 'tint')
    x = 54
    for t, l, w in (('transaction_trace', '거래 한 건', 160), ('transaction_attempt', '송신 시도', 170), ('transaction_step', '처리 단계', 150), ('transaction_payload_log', 'Header·Body', 198)):
        s.box(x, 490, w, 78, t, [l], 'key' if x == 54 else 'plain')
        x += w + 10
    grp(804, 444, 360, 146, '통계')
    for i, (t, l) in enumerate([('hourly', '35일'), ('daily', '400일'), ('monthly', '10년')]):
        s.box(822 + i * 110, 490, 104, 78, t, [l], 'plain', center=True)
    s.text(1146, 470, 'api_usage_*', 12, SUB, 500, 'end')
    s.arrow([(782, 528), (818, 528)], BRAND)
    s.arrow([(600, 414), (600, 440)], SUB)
    return s


def roadmap():
    s = Svg(1200, 480, '개발 순서 — I0에서 I8까지', '묶음 하나가 통합 시험을 통과해야 다음으로 간다. 뒤 묶음은 앞 묶음의 엔진을 다시 만들지 않는다')
    st = [('I0', '기준선', ['빌드 · WAR 기동', '의존성 잠금·검사']), ('I1', '관리 기반', ['로그인·권한·감사', '서버 2차 검증']), ('I2', '첫 거래', ['HTTP 중계·동기화', '거래 기록 저널']),
          ('I3', '설정 전 메뉴', ['승인·이관·엑셀', '적용 이력·롤백']), ('I4', '인증·보안', ['OAuth·TLS·mTLS', '키 교체']), ('I5', '정책·부하', ['값 정책·호출량', 'Circuit·통제']),
          ('I6', '메시징·비동기', ['Kafka·RabbitMQ', 'Callback']), ('I7', '기록·관측', ['로그·통계', '대시보드·알림']), ('I8', '전체 회귀', ['화면 전수 연결', '독립 QA 인계'])]
    w, gap = 208, 22
    for i, (c, t, l) in enumerate(st):
        r, k = divmod(i, 5)
        x = 36 + k * (w + gap)
        y = 108 + r * 158
        s.rect(x, y, w, 118, NAVY if i == 2 else ('#fff' if i else T1), NAVY if i == 2 else ('#c4d4fb' if i in (0, 8) else LINE), 14)
        dark = i == 2
        s.text(x + 16, y + 30, c, 13, '#9db4f5' if dark else BRAND, 700); s.text(x + 42, y + 30, t, 15, '#fff' if dark else INK, 700)
        for j, q in enumerate(l): s.text(x + 16, y + 58 + j * 21, q, 12.5, '#b9c6e4' if dark else SUB, 500)
        if k: s.arrow([(x - gap + 2, y + 59), (x - 3, y + 59)])
    s.arrow([(36 + 4 * (w + gap) + w / 2, 228), (36 + 4 * (w + gap) + w / 2, 247), (140, 247), (140, 262)])
    s.rect(36, 412, 1128, 44, T3, LINE)
    s.text(56, 439, '가장 중요한 고비', 13.2, INK, 700)
    s.text(172, 439, 'I2. 여기서 중계·동기화·기록 구조를 실제 장애 시험(P02·P07)으로 확정해야 뒤에서 다시 만들지 않는다.', 12.6, SUB)
    return s


def oklch(l, c, h):
    """oklch → #rrggbb. 로그인 화면(theme.css .flow-c1~6)과 같은 흐름 색을 그림 파일에서도 쓰기 위한 변환."""
    a, b = c * math.cos(math.radians(h)), c * math.sin(math.radians(h))
    L, M, S = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3, (l - 0.1055613458 * a - 0.0638541728 * b) ** 3, (l - 0.0894841775 * a - 1.2914855480 * b) ** 3
    rgb = (4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.7076147010 * S)
    return '#' + ''.join(f'{round(255 * max(0, min(1, 12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055))):02x}' for v in rgb)


# 브랜드 색(#2f5fe3)의 색상각 약 264도에서 벌린 여섯 색. theme.css의 값과 같은 각도다.
FLOWS = [oklch(0.8, 0.13, 189), oklch(0.83, 0.13, 79), oklch(0.76, 0.13, 309), oklch(0.82, 0.13, 149), oklch(0.76, 0.14, 24), oklch(0.8, 0.11, 229)]
STAR = 'M0 -11 C 1.3 -3, 3 -1.3, 11 0 C 3 1.3, 1.3 3, 0 11 C -1.3 3, -3 1.3, -11 0 C -3 -1.3, -1.3 -3, 0 -11 Z'


class Hero:
    """README 대문. 로그인 화면과 같은 장면: 여섯 흐름이 SRC에서 들어와 가운데 게이트웨이를 지나 TGT로 나간다.
    움직임은 SVG 자체 애니메이션이라 GitHub에서도 보이고, 지원하지 않거나 움직임 줄이기 설정이면 길만 남는다."""

    def out(self):
        w, h, cy = 1280, 460, 230
        src = [34, 98, 164, 230, 296, 362, 426]
        tgt = [50, 122, 194, 266, 338, 410]
        inn = lambda y: f'M-20 {y} C 230 {y}, 260 {cy}, 440 {cy}'
        out = lambda y: f'C 1020 {cy}, 1050 {y}, 1300 {y}'
        o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img" aria-label="JAG Java Application Gateway. Every flow, in one view." font-family="{FONT}">',
             '<title>JAG — Java Application Gateway</title><defs>'
             f'<radialGradient id="bg" cx="50%" cy="46%" r="75%"><stop offset="0" stop-color="#1a3470"/><stop offset="0.55" stop-color="#10224a"/><stop offset="1" stop-color="{NAVY}"/></radialGradient>'
             '<linearGradient id="edge" x1="0" x2="1"><stop offset="0" stop-color="#000"/><stop offset="0.12" stop-color="#fff"/><stop offset="0.88" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>'
             f'<mask id="m"><rect width="{w}" height="{h}" fill="url(#edge)"/></mask><clipPath id="r"><rect width="{w}" height="{h}" rx="20"/></clipPath></defs>'
             '<style>.s{animation:t 1.9s ease-in-out infinite}@keyframes t{50%{opacity:.45;transform:scale(.72)}}@media (prefers-reduced-motion:reduce){.k{display:none}}</style>'
             f'<g clip-path="url(#r)"><rect width="{w}" height="{h}" fill="url(#bg)"/><g mask="url(#m)" fill="none">']
        o += [f'<path d="{inn(y)}" stroke="#8fa9ee" stroke-opacity="0.2"/>' for y in src]
        o += [f'<path d="M840 {cy} {out(y)}" stroke="#8fa9ee" stroke-opacity="0.2"/>' for y in tgt]
        for i, (a, b, dur) in enumerate([(0, 3, 9), (1, 1, 7.6), (2, 5, 9.6), (4, 0, 8.2), (5, 4, 9.2), (6, 2, 7.9)]):
            d, c, bg = f'{inn(src[a])} L840 {cy} {out(tgt[b])}', FLOWS[i], (i * 1.37) % dur
            mv = lambda sh: f'<animateMotion path="{d}" dur="{dur}s" begin="-{bg + sh:.2f}s" repeatCount="indefinite"/>'
            o.append(f'<path d="{d}" stroke="{c}" stroke-opacity="0.42" stroke-width="1.6"/>'
                     f'<g class="k" fill="{c}"><circle r="12" opacity="0.2"/><circle r="5"/>{mv(0)}</g><g class="k" fill="{c}"><path class="s" d="{STAR}"/>{mv(dur / 2)}</g>')
        o.append('</g>')
        # 가운데 관문(흐름이 이 뒤로 지나간다)
        o.append(f'<rect x="392" y="62" width="496" height="336" rx="26" fill="#0b1730" stroke="#5b7fe8" stroke-opacity="0.45"/>')
        o.append(f'<g transform="translate(478 106)"><rect width="92" height="92" rx="24" fill="{BRAND}"/><g transform="translate(5.4 5.4) scale(1.85)" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round">'
                 '<path d="M8 12.5 C 15 12.5, 15.5 22, 21 22 M8 22 H21 M8 31.5 C 15 31.5, 15.5 22, 21 22"/><path d="M26 22 H33"/><rect x="20.5" y="14" width="5.5" height="16" rx="2.75" fill="#fff" stroke="none"/><circle cx="35.5" cy="22" r="2.6" fill="#fff" stroke="none"/></g></g>')
        t = lambda x, y, z, f, wt, txt, an='middle', ls='0': f'<text x="{x}" y="{y}" font-size="{z}" fill="{f}" font-weight="{wt}" text-anchor="{an}" letter-spacing="{ls}">{escape(txt)}</text>'
        o += [t(594, 172, 78, '#fff', 800, 'JAG', 'start', '-1'), t(597, 197, 16, '#9fb4ea', 600, 'Java Application Gateway', 'start', '0.6'),
              t(640, 258, 32, '#fff', 750, 'Every flow, in one view.', ls='-0.4'),
              t(640, 290, 14, '#b4c3ea', 500, 'Route, secure and trace enterprise integrations from a single console.'),
              t(90, 34, 13, '#8fa9ee', 700, 'SRC', 'start', '2'), t(1190, 34, 13, '#8fa9ee', 700, 'TGT', 'end', '2')]
        x = 418
        for name, cw in (('Java 25', 76), ('Tomcat 11', 92), ('Spring Boot 4.1', 128), ('PostgreSQL 17', 124)):
            o.append(f'<rect x="{x}" y="328" width="{cw}" height="30" rx="15" fill="#fff" fill-opacity="0.08" stroke="#8fa9ee" stroke-opacity="0.3"/>' + t(x + cw / 2, 347.5, 12.8, '#d5dffa', 600, name))
            x += cw + 8
        return ''.join(o) + '</g></svg>\n'


def isolation():
    s = Svg(1200, 400, '한 곳이 느려져도 나머지는 그대로', '대상 시스템마다 연결과 동시 처리 한도가 따로 있다. 문제가 생긴 길만 닫고, 나아지면 조금씩 다시 연다')
    s.box(36, 112, 176, 196, '들어오는 거래', ['가득 차면 기다리지', '않고 바로 거절'], 'plain')
    s.rect(262, 104, 604, 212, T1, '#c4d4fb', 16)
    for i, (n, d, st, bad) in enumerate([('주문 시스템 길', '전용 연결 · 전용 한도', '정상', 0), ('결제 시스템 길', '전용 연결 · 전용 한도', '차단 중 · 즉시 안내 응답', 1), ('배송 시스템 길', '전용 연결 · 전용 한도', '정상', 0)]):
        y = 118 + i * 64
        s.box(280, y, 320, 54, n, [d], 'plain')
        s.rect(614, y, 234, 54, '#fdf1ef' if bad else NAVY, '#e9b8b0' if bad else NAVY)
        s.text(731, y + 32, st, 13.5, '#b3382a' if bad else '#fff', 650, 'middle')
        s.box(950, y, 214, 54, ['주문 시스템', '결제 시스템', '배송 시스템'][i], ['느려지거나 멈춤' if bad else '평소 속도'], 'soft' if bad else 'plain')
        s.arrow([(214, y + 27), (276, y + 27)])
        if not bad: s.arrow([(850, y + 27), (946, y + 27)])
        else:
            s.add(f'<path d="M850 {y + 27} H890" stroke="#b3382a" stroke-width="1.8" stroke-dasharray="4 4"/><path d="M894 {y + 20} l14 14 m0 -14 l-14 14" stroke="#b3382a" stroke-width="2.4" stroke-linecap="round"/>')
    s.rect(36, 336, 1128, 42, T3, LINE)
    s.text(56, 362, '그래서', 13.2, INK, 700)
    s.text(112, 362, '결제 시스템 장애가 주문·배송 거래의 연결이나 대기 자리를 빼앗지 않는다. 차단·복구 시점은 화면과 알림에 남는다.', 12.8, SUB)
    return s


ALL = {'overview': overview, 'app-architecture': app_architecture, 'request-flow': request_flow, 'config-sync': config_sync, 'journal': journal, 'node-roles': roles,
       'isolation': isolation, 'hero': Hero, 'modules': modules, 'data-model': data_model, 'roadmap': roadmap}
README_ONLY = ('app-architecture',)   # 리드미에서만 쓰는 그림
PUBLIC = ('hero', 'overview', 'request-flow', 'isolation', 'config-sync', 'journal', 'node-roles')

if __name__ == '__main__':
    inner, pub = os.path.join(ROOT, 'docs', 'images'), os.path.join(ROOT, '.github', 'readme')
    os.makedirs(inner, exist_ok=True); os.makedirs(pub, exist_ok=True)
    for name, fn in ALL.items():
        svg = fn().out()
        for d in (pub,) if name in README_ONLY else (inner, pub) if name in PUBLIC else (inner,):
            with open(os.path.join(d, name + '.svg'), 'w', encoding='utf-8', newline='\n') as f: f.write(svg)
    print(f'그림 {len(ALL) - len(README_ONLY)}장 → docs/images, 공개용 {len(PUBLIC) + len(README_ONLY)}장 → .github/readme')
