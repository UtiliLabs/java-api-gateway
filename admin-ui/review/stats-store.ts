/**
 * 검토(Mock) 전용 거래 통계 저장소(04 U55). 표본 거래·Adapter·Client로 결정적인(같은 조건이면 같은 값) 집계를 만든다.
 * 실제 제품은 서버의 api_usage_hourly/daily/monthly 집계 테이블을 조회한다. 원본 거래를 세지 않는다.
 */
import {blockedOutcomes, groupLabels, HOURLY_RETENTION_DAYS, outcomeLabels, periodLabels, rate, usageProblem, type StatHour, type StatOutcome, type StatisticsPort, type StatOptions, type StatRow, type StatTrend, type UsageQuery, type UsageResult, type StatCode} from '../src/features/statistics/model/statistics';
import {buildWorkbook} from './xlsx-writer';
import {adapterSample, adapterSamples, sampleChannelId} from './adapter-catalog';
import {adapterOfChannelId, channelRef, functionDirection} from '../src/shared/config/adapter-channels';

/** 'Adapter ID · 설정명' → 통계 차원 키 = 통신 설정 ID(설정명이 바뀌어도 집계가 이어지는 불변 ID, 04 U80). */
const channelKey = (ref: string) => {
  const [id, name] = ref.split(' · ');
  const a = adapterSample(id);
  const c = a?.channels.find(x => x.name === name);
  return a && c ? sampleChannelId(a, c) : id;
};
/** 통신 설정 ID → 설정명. 삭제된 설정이면 빈 값(과거 집계는 ID로 보존). */
const channelName = (key: string) => {
  const a = adapterSample(adapterOfChannelId(key));
  return a?.channels.find(c => sampleChannelId(a, c) === key)?.name || '';
};
const channelOptions = (dir: 'IN' | 'OUT') =>
  adapterSamples.flatMap(a => a.channels.filter(c => functionDirection(c.fn) === dir).map(c => [sampleChannelId(a, c), channelRef(a.id, c.name)] as const));

type Rows = Record<string, string[][]>;
const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

interface Cell {
  api: string;
  src: string;
  client: string;
  tgt: string;
  node: string;
  /** 실행 계기(04 U89). 요청·메시지 거래는 수신 종류, 스케줄·수동 내부 실행은 그 계기. */
  trigger: string;
  outcome: StatOutcome;
  code: string;
  total: number;
  fail: number;
  avg: number;
  p95: number;
  max: number;
}
/** 응답 코드 → 처리 유형(서버는 거래 완료 시 게이트웨이 판정 값을 그대로 센다. 대역은 코드로 흉내 낸다). */
const outcomeOf = (code: string): StatOutcome =>
  code.startsWith('2') ? 'OK' : code === '400' ? 'INVALID' : code === '401' || code === '403' ? 'AUTH_REJECT' : code === '429' ? 'LIMITED' : code === '503' ? 'BLOCKED' : code === '504' ? 'TIMEOUT' : 'TARGET_ERROR';
const codes: [string, string, number][] = [
  ['200', '정상', 0],
  ['201', '등록 완료', 0],
  ['400', '요청 형식 오류', 1],
  ['401', '인증 실패', 1],
  ['403', '권한 없음', 1],
  ['429', '호출량 초과', 1],
  ['503', '차단(Circuit 열림)', 1],
  ['502', '대상 서버 오류', 1],
  ['504', '대상 응답 시간 초과', 1]
];

/**
 * 시간대별 거래 비중(0~23시). 업무 시간 10~11시·14~15시가 가장 바쁘고 새벽이 가장 한가한 전형적인 업무 연계 모양.
 * 시간별 추이와 시간대 분포를 시연한다(실제 서버는 api_usage_hourly를 그대로 읽는다).
 */
const HOUR_WEIGHT = [0.15, 0.1, 0.08, 0.07, 0.07, 0.1, 0.25, 0.55, 1.0, 1.35, 1.62, 1.45, 0.95, 1.3, 1.52, 1.4, 1.2, 0.95, 0.6, 0.45, 0.38, 0.3, 0.24, 0.18];
const HOUR_SUM = HOUR_WEIGHT.reduce((a, b) => a + b, 0);
/** 표시 시간대(KST) 기준 지금: 오늘 날짜·현재 시·현재 시의 경과 비율. */
const kstNow = () => {
  const t = new Date(Date.now() + 9 * 3600000);
  return {today: t.toISOString().slice(0, 10), hour: t.getUTCHours(), minute: t.getUTCMinutes() / 60};
};
/** 오늘 칸은 지금까지 지난 시간만큼만 쌓인다(진행 중). */
const elapsedShare = (hour: number, minute: number) => (HOUR_WEIGHT.slice(0, hour).reduce((a, b) => a + b, 0) + HOUR_WEIGHT[hour] * minute) / HOUR_SUM;
const dayScale = (iso: string) => {
  const w = new Date(iso + 'T00:00:00Z').getUTCDay();
  return w === 0 || w === 6 ? 0.45 : 1;
};

/**
 * @param can 서버 권한 판정 대역(`statistics:view`·`statistics:export`). 화면 버튼 상태와 무관하게 매 요청 다시 검사한다.
 */
export function createStatsStore(rows: () => Rows, enabled = true, can: (action: 'view' | 'export') => boolean = () => true): StatisticsPort {
  const apis = () => rows().apis || [];
  const name = (list: string, id: string) => (rows()[list] || []).find(r => r[0] === id)?.[1] || id;
  const nodes = () => (rows().instances || []).filter(r => String(r[6]).includes('게이트웨이')).map(r => r[0]);
  const clientsOf = (apiId: string) => {
    const all = (rows().clients || []).filter(r => r[5] !== '미사용').map(r => r[0]);
    return all.filter(c => hash(apiId + c) % 4 === 0).slice(0, 3).concat(all.length ? [all[hash(apiId) % all.length]] : []);
  };
  /** 기간 한 칸의 세부 집계(거래 × SRC × Client × TGT × 응답 코드). 결제 TGT는 주기적으로 오류가 늘어 장애 분석을 시연한다. */
  const cells = (bucket: string, scale: number): Cell[] => {
    const out: Cell[] = [];
    for (const a of apis()) {
      const [id, , , tgtPath, srcList] = a;
      // 거래 행의 참조를 통신 설정 차원 키로 바꾼다(실제 서버는 거래 기록의 설정 키를 그대로 센다).
      const tgt = channelKey((/^(.+? · .+?)(?: \/.*)?$/.exec(String(tgtPath))?.[1]) || String(tgtPath).split(' ')[0]);
      const srcs = String(srcList).split(' / ').map(channelKey);
      const base = 400 + (hash(id) % 3600);
      for (const src of srcs)
        for (const client of [...new Set(clientsOf(id))]) {
          const vol = Math.round(((base * (0.6 + (hash(bucket + id + src + client) % 80) / 100)) / srcs.length / 2) * scale);
          if (vol <= 0) continue;
          const trouble = adapterOfChannelId(tgt) === 'ADH-0012' && hash(bucket) % 5 === 0 ? 0.06 : 0.004 + (hash(id + bucket) % 10) / 1000;
          const fails = Math.round(vol * trouble);
          const avg = 30 + (hash(tgt) % 120) + (trouble > 0.05 ? 400 : 0);
          const okCode = String(a[2]).startsWith('POST') ? '201' : '200';
          // 실행 계기: 메시지 SRC(Kafka ADK·RabbitMQ ADR)는 메시지 수신, 나머지는 요청 수신.
          const trigger = /^AD[KR]-/.test(adapterOfChannelId(src)) ? '메시지 수신' : '요청 수신';
          // 게이트웨이 역할 인스턴스에 고르게 나눈다(관리 전용 노드는 거래를 받지 않는다).
          nodes().forEach((node, ni) => {
            const share = (k: number) => Math.round(k * [0.4, 0.35, 0.25][ni % 3]);
            out.push({api: id, src, client, tgt, node, trigger, outcome: 'OK', code: okCode, total: share(vol - fails), fail: 0, avg, p95: avg * 3, max: avg * 9});
            if (fails) {
              const fc = trouble > 0.05 ? '504' : codes[2 + (hash(id + client + bucket) % 6)][0];
              const f = share(fails);
              if (f) out.push({api: id, src, client, tgt, node, trigger, outcome: outcomeOf(fc), code: fc, total: f, fail: f, avg: blockedOutcomes.has(outcomeOf(fc)) ? 4 : avg * 4, p95: blockedOutcomes.has(outcomeOf(fc)) ? 9 : avg * 10, max: blockedOutcomes.has(outcomeOf(fc)) ? 30 : avg * 30});
            }
          });
        }
    }
    return out;
  };
  const buckets = (q: UsageQuery): {label: string; scale: number}[] => {
    const out: {label: string; scale: number}[] = [];
    const now = kstNow();
    if (q.period === 'hour') {
      for (let t = Date.parse(q.from); t <= Date.parse(q.to); t += 86_400_000) {
        const day = new Date(t).toISOString().slice(0, 10);
        for (let h = 0; h < 24; h++) {
          // 오늘의 앞으로 올 시간은 아직 집계가 없다(칸을 만들지 않음). 지금 시는 지난 분만큼만.
          if (day === now.today && h > now.hour) break;
          const part = day === now.today && h === now.hour ? Math.max(0.05, now.minute) : 1;
          out.push({label: `${day} ${String(h).padStart(2, '0')}`, scale: (dayScale(day) * HOUR_WEIGHT[h] * part) / HOUR_SUM});
        }
      }
    } else if (q.period === 'day') {
      for (let t = Date.parse(q.from); t <= Date.parse(q.to); t += 86_400_000) {
        const day = new Date(t).toISOString().slice(0, 10);
        out.push({label: day, scale: dayScale(day) * (day === now.today ? elapsedShare(now.hour, now.minute) : 1)});
      }
    } else if (q.period === 'month') {
      let [y, m] = q.from.split('-').map(Number);
      const [ty, tm] = q.to.split('-').map(Number);
      while (y < ty || (y === ty && m <= tm)) {
        out.push({label: `${y}-${String(m).padStart(2, '0')}`, scale: 26 + (hash(`${y}${m}`) % 6)});
        m++;
        if (m > 12) {
          m = 1;
          y++;
        }
      }
    } else for (let y = Number(q.from); y <= Number(q.to); y++) out.push({label: String(y), scale: 300 + (hash(String(y)) % 40)});
    return out;
  };
  const match = (c: Cell, q: UsageQuery) =>
    (!q.api || c.api === q.api) && (!q.src || c.src === q.src) && (!q.client || c.client === q.client) && (!q.tgt || c.tgt === q.tgt) && (!q.adapter || adapterOfChannelId(c.src) === q.adapter || adapterOfChannelId(c.tgt) === q.adapter) && (!q.node || c.node === q.node) && (!q.trigger || c.trigger === q.trigger) && (!q.result || (q.result === '실패' ? c.fail > 0 : c.fail === 0));
  const add = (r: StatRow, c: Cell) => {
    const w = r.total + c.total;
    r.avgMs = w ? Math.round((r.avgMs * r.total + c.avg * c.total) / w) : 0;
    // 대역 근삿값: 건수 가중 평균. 실제 서버는 고정 응답시간 구간(히스토그램)을 더해 P95를 계산한다.
    r.p95Ms = w ? Math.round((r.p95Ms * r.total + c.p95 * c.total) / w) : 0;
    r.maxMs = Math.max(r.maxMs, c.max);
    r.total = w;
    r.fail += c.fail;
    if (blockedOutcomes.has(c.outcome)) r.blocked += c.fail;
    r.success = r.total - r.fail;
    r.inBytes += c.total * 380;
    r.outBytes += c.total * 1450;
  };
  const empty = (key: string, n: string): StatRow => ({key, name: n, total: 0, success: 0, fail: 0, blocked: 0, avgMs: 0, p95Ms: 0, maxMs: 0, inBytes: 0, outBytes: 0});
  return {
    enabled: () => enabled,
    async options(): Promise<StatOptions> {
      const r = rows();
      const pick = (k: string) => (r[k] || []).map(x => [x[0], x[1]] as const);
      return {apis: pick('apis'), srcs: channelOptions('IN'), clients: pick('clients'), tgts: channelOptions('OUT'), adapters: pick('adapters'), nodes: nodes().map(n => [n, n] as const),
        // 집계가 있는 최근 일자 = 마지막 적재 시각의 날짜(자정 직후 첫 적재 전이면 어제가 된다).
        latestDay: new Date(Date.now() + 9 * 3600000 - 5000).toISOString().slice(0, 10)};
    },
    async usage(q: UsageQuery): Promise<UsageResult> {
      return usage(q, 'view');
    },
    async exportUsage(q: UsageQuery) {
      const r = await usage(q, 'export');
      const head = [groupLabels[q.group], '이름', '거래 건수', '성공', '실패', '차단·제한', '실패율(%)', '평균 응답(ms)', 'P95(ms)', '최대(ms)'];
      const data = [head, ...[r.summary, ...r.rows].map(x => [x.key, x.name, x.total, x.success, x.fail, x.blocked, rate(x.fail, x.total), x.avgMs, x.p95Ms, x.maxMs].map(String))];
      const guide = [
        ['항목', '내용'],
        ['메뉴', '거래 통계'],
        ['조회 조건', `${periodLabels[q.period]} ${q.from} ~ ${q.to} · 구분 ${groupLabels[q.group]}${q.result ? ' · ' + q.result : ''}`],
        ['원천', '서버 집계 테이블(api_usage_*) · 거래 원문·개인정보 미포함'],
        ['다시 올리기', '시스템이 만든 집계입니다. 올리기(업로드)는 지원하지 않습니다.']
      ];
      const fileName = `JAG_statistics_${q.period}_${q.from}_${q.to}.xlsx`;
      const url = URL.createObjectURL(buildWorkbook(data, guide));
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return {fileName, count: r.rows.length};
    }
  };
  /** 서버 조회 대역: 수집 여부 → 권한 → 입력 2차 검증 순서로 거절한다(04 U56). */
  async function usage(q: UsageQuery, action: 'view' | 'export'): Promise<UsageResult> {
      if (!enabled) throw new Error('통계 수집이 꺼져 있습니다(jag.stats.enabled=false).');
      if (!can(action)) throw new Error(action === 'export' ? '엑셀 다운로드 권한이 없습니다.' : '조회 권한이 없습니다.');
      const problem = usageProblem(q, kstNow().today);
      if (problem) throw new Error(problem);
      const summary = empty('전체', '기간 합계');
      const trend: StatTrend[] = [];
      const groups = new Map<string, StatRow>();
      const codeCount = new Map<string, number>();
      for (const b of buckets(q)) {
        const t = {label: b.label, success: 0, fail: 0};
        for (const c of cells(b.label, b.scale)) {
          if (!match(c, q)) continue;
          add(summary, c);
          t.fail += c.fail;
          t.success += c.total - c.fail;
          // Adapter 기준은 SRC·TGT Adapter 각각에 센다(같은 Adapter가 양쪽이면 한 번).
          const keys = q.group === 'adapter' ? [...new Set([adapterOfChannelId(c.src), adapterOfChannelId(c.tgt)])] : [q.group === 'code' ? c.code : c[q.group]];
          for (const gk of keys) {
            const gn =
              q.group === 'api' ? name('apis', gk) : q.group === 'src' || q.group === 'tgt' ? channelName(gk) : q.group === 'adapter' ? name('adapters', gk) : q.group === 'client' ? name('clients', gk) : q.group === 'node' ? name('instances', gk) : q.group === 'trigger' ? gk : q.group === 'outcome' ? outcomeLabels[gk as StatOutcome] : codes.find(x => x[0] === gk)?.[1] || '';
            // 통신 설정 차원: 기준 값은 통신 설정 ID, 이름은 'Adapter 이름 · 설정명'.
            const channel = q.group === 'src' || q.group === 'tgt';
            if (!groups.has(gk)) groups.set(gk, channel ? empty(gk, [name('adapters', adapterOfChannelId(gk)), gn].filter(Boolean).join(' · ')) : empty(gk, gn));
            add(groups.get(gk)!, c);
          }
          codeCount.set(c.code, (codeCount.get(c.code) || 0) + c.total);
        }
        trend.push(t);
      }
      // 시간대 분포(0~23시): 시간별은 시간 칸을 그대로 더하고, 일별은 보존 35일 안일 때만 날별 합계를 시간 비중으로 나눈다.
      let hours: StatHour[] | undefined;
      const now = kstNow();
      const [ty, tm, td] = now.today.split('-').map(Number);
      const oldest = new Date(Date.UTC(ty, tm - 1, td - HOURLY_RETENTION_DAYS + 1)).toISOString().slice(0, 10);
      if (q.period === 'hour') {
        hours = Array.from({length: 24}, (_, hour) => ({hour, total: 0, fail: 0, days: 0}));
        for (const t of trend) {
          const h = hours[Number(t.label.slice(11, 13))];
          h.total += t.success + t.fail;
          h.fail += t.fail;
          h.days++;
        }
      } else if (q.period === 'day' && q.from >= oldest) {
        hours = Array.from({length: 24}, (_, hour) => ({hour, total: 0, fail: 0, days: 0}));
        for (const t of trend) {
          const live = t.label === now.today;
          const upto = live ? now.hour : 23;
          const share = HOUR_WEIGHT.slice(0, upto + 1).reduce((a, b) => a + b, 0);
          for (let h = 0; h <= upto; h++) {
            hours[h].total += Math.round(((t.success + t.fail) * HOUR_WEIGHT[h]) / share);
            hours[h].fail += Math.round((t.fail * HOUR_WEIGHT[h]) / share);
            hours[h].days++;
          }
        }
      }
      const list: StatCode[] = [...codeCount].map(([code, count]) => ({code, meaning: codes.find(x => x[0] === code)?.[1] || '기타', count})).sort((a, b) => b.count - a.count);
      return {
        summary,
        trend,
        rows: [...groups.values()].sort((a, b) => b.total - a.total).slice(0, 100),
        codes: list,
        hours,
        // 집계 기준 시각: 적재 주기(기본 5초)만큼 늦다(U59 저널 적재 시 집계).
        collectedUntil: new Date(Date.now() + 9 * 3600000 - 5000).toISOString().slice(0, 19).replace('T', ' ') + ' (적재 주기 5초)'
      };
  }
}
