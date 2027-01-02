import {excelLimits} from './excel-limits';
import type {
  SettingsWorkbookPort, WorkbookChange, WorkbookFieldChange, WorkbookKind, WorkbookLayout, WorkbookResult, WorkbookValidation
} from '../src/shared/api/settings-workbook-port';
import type {RecordPort} from '../src/shared/api/record-port';
import type {CatalogPort, CatalogKind, Entry} from '../src/features/catalog-management/model/catalog-contract';
import {CatalogError, entryOf} from '../src/features/catalog-management/model/catalog-contract';
import type {DbExceptionPort, ExceptionValues} from '../src/features/log-settings/model/db-exception';
import {captures, logModes} from '../src/features/log-settings/model/db-policy';
import {recordSpecs} from '../src/app/router/record-specs';
import {optionsOf, validateValues, type FieldSpec, type Values} from '../src/shared/ui/forms/record-spec';
import {codeNames, type CodeBook, type CodeGroupId} from '../src/shared/codes/code-book';
import {adapterTypeCode, idCompareKey, idError} from '../src/shared/config/id-standards';
import {familyChannels, functionDirection, type ChannelFunction} from '../src/shared/config/adapter-channels';
import {excelMode} from '../src/shared/config/excel-policy';
import {screen as screenOf} from '../src/app/router/catalog';
import {permKey} from '../src/app/router/permissions';
import {reviewEvents} from './review-events';
import {
  adapterSeed, apiSeed, bindConflictWith, channelIdFor, channelPairError, channelUsers, createItems, key, normalNodes,
  validateChannels, type AdapterChannel, type AdapterConfig, type Item, issuedSeq
} from './design-model';
import {isAdapterProtocol, validateRoute, type AdapterProtocol, type ApiRouteDraft} from './messaging-model';
import {isPolicy, newPolicy, ruleDefaults, validatePolicy, type PolicyDraft, type PolicyRoute} from './policy-review-model';
import {policySeed} from './policy-detail';
import {fixtures} from './fixtures';
import {apiReferenceTables} from './api-references';
import {CHANNEL_SEQ_MAX} from './AdapterChannelEditor';
import {buildSheets} from './xlsx-writer';
import {readWorkbook} from './xlsx-reader';

/**
 * 설정 전체 엑셀 검토 대역(운영 번들 제외). 서버의 양식 생성·XLSX 해석·검증·원자 후보 저장을 흉내 낸다(02 UI-48 · 04 U83).
 * 원칙: 단건 등록 화면과 같은 검증·저장 경로를 쓴다(명세 등록 = record-store, 공통 코드·메시지 = catalog, DB 로그 예외 = db-exception,
 * Adapter·거래·정책 = 설정 시안 후보). 고정 건수·가정 메시지로 성공을 만들지 않으며, 모든 결과는 올린 파일의 실제 내용으로 계산한다.
 * 검토용 장애 주입: window.__jagWorkbookFault = 'SAVE' | 'UNKNOWN' (저장 실패·응답 유실). 경합은 실제 revision 차이로만 생긴다.
 */
export const FORM_VERSION = 'UI48-3-REVIEW';
type R = Record<string, string>;
interface Col {
  key: string;
  title: string;
  required?: boolean;
  /** 허용 값(공통 코드 그룹 또는 고정 값 목록). */
  codeGroup?: CodeGroupId;
  /** 저장 값이 코드 자체인 열(거래 설정처럼 엔진 값을 그대로 받는 열): 공통 코드 그룹의 코드 값을 허용한다. */
  codeValues?: CodeGroupId;
  values?: readonly string[];
  note?: string;
}
interface Sheet {
  name: string;
  title: string;
  purpose: string;
  /** 자식 시트면 부모 ID를 담는 열 키. */
  parent?: string;
  /** 자식 행의 안정 키 열(복합 키 가능). 신규 행은 비우거나 NEW-로 시작한다. */
  rowKey?: readonly string[];
  /** 순서 열이 있는가(규칙처럼 위에서부터 평가하는 목록). */
  order?: boolean;
  cols: Col[];
}
interface Obj {
  id: string;
  name: string;
  rev: number;
  data: R;
  children: Record<string, R[]>;
}
interface Issue {
  sheet: string;
  row: number;
  column: string;
  cause: string;
  fix: string;
}
interface Family {
  title: string;
  idTitle: string;
  /** 신규 행의 ID를 비워 두면 서버가 발급하는 메뉴(Adapter·서비스 통제). */
  autoId?: boolean;
  /** 수정 양식(EDIT)을 제공하지 않는 이유. 있으면 신규 등록 양식만 받는다. */
  editUnavailable?: string;
  /** 설정 전체의 대상이 목록 행이 아닌 고정 범위면 그 이름(목록 ID는 쓰지 않음). */
  editScope?: string;
  sheets(): Sheet[];
  excluded: readonly string[];
  /** 현재 설정(EDIT 양식·비교 기준). ids가 없으면 전체. */
  snapshot(ids?: readonly string[]): Promise<Obj[]>;
  /** 단건 등록과 같은 도메인 검증. 오류는 시트·열 단위로 돌려준다(행은 엔진이 채움). */
  check(o: Obj, creating: boolean, all: readonly Obj[]): Promise<{sheet?: string; rowKey?: string; column: string; cause: string; fix?: string}[]>;
  impact?(before: Obj | undefined, after: Obj): string[];
  /** reason: 저장 화면에서 받은 파일 공통 변경 사유(1~500자). 후보·이력에 남는다. */
  save(list: readonly {o: Obj; creating: boolean}[], reason: string): Promise<{ids: string[]; message: string}>;
}
/** 검증 단계의 변경 사유 자리값. 변경 사유는 저장할 때 파일 단위로 받으므로 행 검증에서는 요구하지 않는다. */
const PENDING_REASON = '(저장 시 입력)';
export interface WorkbookDeps {
  rows: () => Record<string, string[][]>;
  user: () => string;
  can: (key: string) => boolean;
  records: RecordPort;
  catalog: CatalogPort;
  dbException: DbExceptionPort;
  codes: () => Promise<CodeBook>;
}

const ACTION_DELETE = 'DELETE';
const clearCol: Col = {key:'clear', title:'CLEAR (비울 필드)', note:'비울 선택 항목의 필드 키를 쉼표로 구분합니다. 값 칸은 비우세요.'};
/** 검토용 양식도 빈 셀은 유지한다. 식별자와 의무 입력값은 삭제할 수 없다. */
function mergeCells(sheet: Sheet, cols: Col[], input: R, previous: R | undefined, line: number, issues: Issue[]): R {
  const result: R = {};
  const clear = input.clear?.trim();
  const fields = clear ? clear.split(',').map(key => key.trim()) : [];
  const removed = new Set(fields);
  const invalid = fields.some(key => {
    const target = cols.find(c => c.key === key);
    return !key || !previous || !target || target.required || sheet.rowKey?.includes(key) || ['id','order'].includes(key) || input[key];
  });
  if (invalid || removed.size !== fields.length)
    issues.push({sheet:sheet.name,row:line,column:'CLEAR',cause:'필드 키가 중복되었거나 비울 수 없습니다.',fix:'선택 필드 키를 쉼표로 구분하고 해당 값 칸은 비우세요.'});
  for (const c of cols) result[c.key] = removed.has(c.key) ? '' : input[c.key] || previous?.[c.key] || '';
  return result;
}
const childCols = (s: Sheet): Col[] => [
  {key: s.parent!, title: '부모 ID', required: true},
  ...s.cols,
  ...(s.order ? [{key: 'order', title: '순서', note: '1부터. 순서 값이 작은 행을 먼저 적용합니다.'}] : []),
  {key: 'action', title: '동작', values: ['ADD','UPDATE', ACTION_DELETE], required:true, note: 'ADD 추가 · UPDATE 수정 · DELETE 삭제. 파일에 없는 기존 행은 유지합니다.'},clearCol
];
const dataCols = (s: Sheet, kind: WorkbookKind): Col[] =>
  kind === 'EDIT' ? [...s.cols, clearCol, {key: 'revision', title: '기준 revision', note: '내려받을 때의 버전(보호 값). 바꾸지 마세요.'}] : s.cols;
const allCols = (s: Sheet, kind: WorkbookKind) => (s.parent ? childCols(s) : dataCols(s, kind));
const rowKeyOf = (s: Sheet, r: R) => (s.rowKey || []).map(k => r[k] || '').join(' · ');
/** 저장 때 ID를 발급받는 신규 행: 빈 칸·NEW-n, 또는 Adapter 추천 앞부분 + NEW(예: ADH-ACC-NEW, ADH-ACC-NEW-2 → ADH-ACC-다음 번호, 04 U97). */
/** 검증과 저장에서 같은 ID 공간을 쓴다. 요청 거래와 처리 단계 거래는 번호를 공유한다. */
function reservedIds(route: string, rows: readonly {id: string}[]) {
  const ids = new Set(rows.map(r => idCompareKey(r.id)));
  for (const entry of Object.values(reviewEvents.workbookItems?.() || {})) {
    if (entry.route === route || (route === 'jobs' && entry.route === 'apis')) ids.add(idCompareKey(entry.id));
  }
  if (route === 'apis') for (const row of reviewEvents.listRows?.('jobs') || []) ids.add(idCompareKey(row[0]));
  return ids;
}

const newPrefixOf = (v: string) => /^(AD[HTKRSLJ]-[A-Z]{2,4})-NEW(?:-\d+)?$/i.exec(v)?.[1].toUpperCase() ?? null;
const isNewKey = (v: string) => !v || /^NEW-(?:row)?\d+$/i.test(v) || !!newPrefixOf(v);
const flat = (o: unknown, prefix = '', out: R = {}): R => {
  if (o && typeof o === 'object' && !Array.isArray(o)) for (const [k, v] of Object.entries(o)) flat(v, prefix ? prefix + '.' + k : k, out);
  else if (prefix) out[prefix] = Array.isArray(o) ? JSON.stringify(o) : o === undefined || o === null ? '' : String(o);
  return out;
};
/** 평평한 키를 원래 구조로 되돌린다. 기준 값의 타입(숫자·참/거짓·배열)을 유지한다. */
const unflat = (r: R, base: unknown): Record<string, unknown> => {
  const out: Record<string, unknown> = base && typeof base === 'object' ? JSON.parse(JSON.stringify(base)) : {};
  for (const [path, v] of Object.entries(r)) {
    const parts = path.split('.');
    let cur = out as Record<string, unknown>;
    parts.slice(0, -1).forEach(p => {
      if (!cur[p] || typeof cur[p] !== 'object') cur[p] = {};
      cur = cur[p] as Record<string, unknown>;
    });
    const last = parts[parts.length - 1];
    const prev = cur[last];
    // 기준 값이 없으면(신규 통신 설정) 내려받을 때의 표기 규칙으로 되돌린다: 배열은 JSON, 참/거짓은 true/false.
    const json = () => { try { return JSON.parse(v); } catch { return prev ?? v; } };
    cur[last] =
      typeof prev === 'boolean' ? v === 'true'
      : typeof prev === 'number' ? Number(v)
      : Array.isArray(prev) ? json()
      : prev === undefined && /^\[.*\]$/s.test(v.trim()) ? json()
      : prev === undefined && (v === 'true' || v === 'false') ? v === 'true'
      : v;
  }
  return out;
};

/** 명세 기반 등록 메뉴(Client·Scope·인증 정책·파일 로그 예외·통신·비동기·알림·서비스 통제): 등록 화면의 같은 필드·검증·저장. */
function recordFamily(route: string, d: WorkbookDeps): Family {
  const spec = recordSpecs[route];
  const form = (spec.form || []).filter(f => !['secret', 'file', 'readonly', 'check'].includes(f.kind));
  const idField = form.find(f => f.kind === 'id') || form.find(f => f.key === 'id');
  const single = form.filter(f => f.kind !== 'multi');
  const multi = form.filter(f => f.kind === 'multi');
  // 엑셀로 받는 값의 고정 전제(서비스 통제 = 계획 점검). 조건부 필수 칸은 이 전제로 필수 여부를 정하고, 그 밖의 조건부 칸은 GUIDE에 조건부로 적는다.
  const preset: Values = route === 'service-controls' ? {type: '점검 제한'} : {};
  const colOf = (f: FieldSpec): Col => {
    const conditional = !!f.required && !!f.when && !Object.keys(preset).length;
    const note = [conditional ? '조건부 필수(등록 화면과 같은 조건)' : '', f.kind === 'datetime' ? '형식: YYYY-MM-DDTHH:mm (예: 2027-01-15T02:00)' : '', f.hint || ''].filter(Boolean).join(' · ');
    return {key: f.key, title: f.label, required: !!f.required && (!f.when || (!!Object.keys(preset).length && f.when(preset))), codeGroup: f.codeGroup, note: note || undefined};
  };
  const title = screenOf(route).title;
  // ID 입력 칸이 없는 메뉴(서버 발급 ID)는 행 식별용 ID 열을 따로 둔다. 신규 행은 비워 둔다.
  const idCols: Col[] = idField ? [] : [{key: 'id', title: 'ID', note: '신규 행은 비워 두면 서버가 발급합니다.'}];
  return {
    title,
    idTitle: idField?.label || 'ID',
    autoId: !idField,
    editUnavailable:
      spec.editable === false && route!=='service-controls'
        ? `${title}는 등록 후 수정하지 않습니다(상세의 처리 버튼으로 예약 변경·해제). 엑셀은 신규 등록 양식만 받습니다.`
        : undefined,
    excluded: ['비밀번호·Secret·개인키·Webhook 주소(전용 화면에서만 입력)', '실행·승인·적용 상태(시스템이 기록)', ...(route === 'service-controls' ? ['긴급 차단(화면에서만 즉시 실행)'] : [])],
    sheets: () => [
      {name: 'DATA', title, purpose: '설정 1개 = 1행', cols: [...idCols, ...single.map(colOf)]},
      ...multi.map(f => ({
        name: 'REF_' + f.key.toUpperCase(),
        title: f.label,
        purpose: `${f.label} 1개 = 1행(1:N)`,
        parent: 'parentId',
        rowKey: ['value'],
        cols: [{key: 'value', title: f.label, required: true}]
      }))
    ],
    async snapshot(ids) {
      const all = (d.rows()[route] || []).filter(r=>route!=='service-controls' || r[5]==='편집 저장').map(r => r[0]);
      const pick = ids ? all.filter(x => ids.includes(x)) : all;
      return Promise.all(
        pick.map(async id => {
          const {values, revision} = await d.records.read(route, id);
          const data: R = {};
          for (const f of single) data[f.key] = values[f.key] || '';
          data[idField?.key || 'id'] = id;
          const children: Record<string, R[]> = {};
          for (const f of multi)
            children['REF_' + f.key.toUpperCase()] = (values[f.key] || '').split(', ').filter(Boolean).map(v => ({parentId: id, value: v}));
          return {id, name: values.name || id, rev: revision, data, children};
        })
      );
    },
    async check(o, creating) {
      const v = toValues(o);
      const out: {sheet?: string; column: string; cause: string; fix?: string}[] = [];
      for (const [k, msg] of Object.entries(validateValues(route, spec.form || [], v, creating))) {
        const f = (spec.form || []).find(x => x.key === k);
        if (f && ['secret', 'file', 'check'].includes(f.kind)) continue; // 비밀·확인 칸은 엑셀 대상이 아니다(전용 화면).
        out.push({sheet: f?.kind === 'multi' ? 'REF_' + k.toUpperCase() : 'DATA', column: f?.label || k, cause: msg, fix: '등록 화면과 같은 규칙입니다. 값을 고쳐 다시 올리세요.'});
      }
      // 선택지 밖 값(등록 목록·공통 코드)은 서버가 거부한다(단건 저장과 같은 판정).
      const lists = await d.records.lists(),
        codes = await d.codes();
      for (const f of form)
        if ((f.kind === 'select' || f.kind === 'multi') && v[f.key]) {
          const allowed = optionsOf(f, lists, codes, v);
          const bad = v[f.key].split(', ').filter(x => !allowed.includes(x));
          if (bad.length)
            out.push({sheet: f.kind === 'multi' ? 'REF_' + f.key.toUpperCase() : 'DATA', column: f.label, cause: `허용되지 않은 값: ${bad.slice(0, 3).join(', ')}`, fix: f.codeGroup ? 'GUIDE 시트의 허용 값 중에서 고르세요.' : '등록된 대상 ID를 쓰세요(목록에서 확인).'});
        }
      return out;
    },
    async save(list, reason) {
      const ids: string[] = [];
      for (const {o, creating} of list) {
        if (route==='service-controls' && !creating && !d.rows()[route].some(r=>r[0]===o.id && r[5]==='편집 저장'))
          throw Error('편집 저장 상태의 자료만 수정할 수 있습니다.');
        const rev = creating ? 0 : (await d.records.read(route, o.id)).revision;
        await d.records.save(route, creating ? null : o.id, toValues(o), rev);
        // 서버 발급 ID는 저장 결과(목록 맨 앞 행)에서 읽는다.
        const savedId=creating && !idField ? d.rows()[route]?.[0]?.[0] || o.id : o.id;
        if (route==='service-controls') {
          const row=d.rows()[route]?.find(r=>r[0]===savedId);
          if (row) {
            const values=toValues(o);
            row[3]=values.start.replace('T',' ');
            row[4]=values.end.replace('T',' ');
            row[5]='편집 저장';
          }
        }
        ids.push(savedId);
      }
      if (route==='service-controls') return {ids,message:'편집 자료를 저장했습니다. 예약은 상세에서 진행하세요.'};
      return {ids, message: spec.approval ? `변경 ${ids.length}건을 저장했습니다. 승인·적용 후 운영에 반영됩니다.` : `${ids.length}건을 저장했습니다.`};
    }
  };
  function toValues(o: Obj): Values {
    const v: Values = {...o.data};
    for (const f of multi) v[f.key] = (o.children['REF_' + f.key.toUpperCase()] || []).map(r => r.value).join(', ');
    if (idField) v[idField.key] = o.id;
    else v.id = isNewKey(o.id) || o.id.startsWith('NEW-row') ? '' : o.id;
    // 서비스 통제는 계획 점검만 엑셀로 받는다. 긴급 차단은 화면의 [긴급 차단]으로 즉시 실행한다(확인 절차 생략 금지).
    if (route === 'service-controls') v.type = '점검 제한';
    return v;
  }
}

/** 시안 항목(Adapter·거래·정책)의 현재 값. 설정 시안이 아직 열리지 않았으면 표본으로 만든다. */
const itemsOf = (): Record<string, Item> => reviewEvents.workbookItems?.() || createItems(normalNodes());
const stage = (route: string, entries: Parameters<NonNullable<typeof reviewEvents.workbookStage>>[1]) => {
  if (!reviewEvents.workbookStage) throw Error('설정 저장소가 준비되지 않았습니다.');
  return reviewEvents.workbookStage(route, entries);
};

/**
 * 설정 시안 항목의 수정 기준 버전(낙관적 잠금 토큰). 적용 revision과 변경 후보 내용을 함께 반영해, 후보가 새로 저장되면
 * 이전에 내려받은 파일은 충돌로 거절된다. 제품 서버는 설정 revision(후보 저장 시 증가)을 같은 용도로 쓴다.
 */
const revOf = (i: Item) => {
  if (!i.candidate) return i.rev * 1000;
  let h = 0;
  for (const ch of JSON.stringify(i.candidate)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return i.rev * 1000 + 1 + (h % 999);
};
/** 값 추출·검증·설정·응답 코드·호출량 정책: DATA(정책) + SELECTOR 또는 RULE(1:N, 순서 있음). 정책 편집 화면과 같은 validatePolicy. */
function policyFamily(route: PolicyRoute): Family {
  const extraction = route === 'value-extraction';
  const child = extraction ? 'SELECTOR' : 'RULE';
  const names: Record<string,string> = extraction ? {
    type:'타입', maxLength:'최대 문자 수', required:'필수 여부', sensitivity:'민감도', purpose:'허용 용도', override:'거래별 재정의',
    source:'출처', selector:'추출 위치', encoding:'문자셋', namespace:'XML 네임스페이스', offset:'시작 위치',
    length:'길이', unit:'길이 단위', delimiter:'구분자', index:'순번', escape:'이스케이프', quote:'따옴표',
    missing:'누락 처리', multiple:'다중값 처리'
  } : route === 'value-assignment' ? {
    action:'전달 동작',source:'값 출처',fixed:'고정값',item:'추출 항목 ID',selector:'헤더명 / JSON 경로',
    destination:'대상 위치',rename:'새 헤더명',conflict:'충돌 처리'
  } : {};
  const sample = newPolicy(route);
  const fieldKeys = Object.keys(sample.fields);
  const ruleKeys = Object.keys(ruleDefaults(route));
  const title = screenOf(route).title;
  // 수정 기준은 단건 수정 화면과 같다: 변경 후보가 있으면 후보 내용, 없으면 현재값.
  const draftOf = (i: Item): PolicyDraft => {
    if (i.candidate?.policy && !i.candidate.retire) return i.candidate.policy;
    if (i.policy) return i.policy;
    const row = fixtures[route]?.find(r => r[0] === i.id);
    const d = newPolicy(route, i.id, i.name, row?.[2] === '응답' ? '응답' : '요청');
    const seed = row ? policySeed(route, row) : undefined;
    if (seed) {
      d.description = seed.description;
      if (seed.rules.length) d.rules = seed.rules.map(r => ({...d.rules[0], ...r}));
      if (seed.fields) d.fields = {...d.fields, ...seed.fields};
    }
    d.enabled = i.enabled;
    return d;
  };
  const toObj = (i: Item): Obj => {
    const p = draftOf(i);
    return {
      id: i.id,
      name: p.name,
      rev: revOf(i),
      data: {id: i.id, name: p.name, direction: p.direction, description: p.description, enabled: p.enabled ? '사용' : '미사용', ...Object.fromEntries(fieldKeys.map(k => ['f.' + k, p.fields[k] ?? '']))},
      children: {[child]: p.rules.map((r, n) => ({parentId: i.id, ruleKey: 'R' + String(n + 1).padStart(2, '0'), order: String(n + 1), ...Object.fromEntries(ruleKeys.map(k => ['r.' + k, r[k] ?? '']))}))}
    };
  };
  const toDraft = (o: Obj, reason = PENDING_REASON): PolicyDraft => {
    const d = newPolicy(route, o.id, o.data.name || '', o.data.direction || '요청');
    d.description = o.data.description || '';
    d.reason = reason;
    d.enabled = o.data.enabled !== '미사용';
    d.fields = {...d.fields, ...Object.fromEntries(fieldKeys.map(k => [k, o.data['f.' + k] ?? '']))};
    const rules = [...(o.children[child] || [])].sort((a, b) => Number(a.order) - Number(b.order));
    d.rules = rules.map(r => ({...ruleDefaults(route), ...Object.fromEntries(ruleKeys.map(k => [k, r['r.' + k] ?? '']))}));
    d.example = false;
    return d;
  };
  return {
    title,
    idTitle: '정책 ID',
    excluded: ['샘플 시험 입력·결과(화면 전용)', '승인·적용 상태(시스템이 기록)'],
    sheets: () => [
      {
        name: 'DATA',
        title,
        purpose: '정책 1개 = 1행',
        cols: [
          {key: 'id', title: route === 'value-extraction' ? '항목 ID' : '정책 ID', required: true},
          {key: 'name', title: extraction ? '항목 이름' : '이름', required: true},
          {key: 'direction', title: '방향', codeGroup: 'VALUE_DIRECTION'},
          {key: 'description', title: '설명'},
          {key: 'enabled', title: '사용 여부', codeGroup: 'USE_STATE'},
          ...fieldKeys.map(k => ({key: 'f.' + k, title: names[k] ?? k, note: '정책 공통 값(정책 편집 화면의 같은 칸)'}))
        ]
      },
      {
        name: child,
        title: extraction ? '추출 위치' : '규칙',
        purpose: extraction ? '항목별 추출 위치를 한 행씩 입력합니다. 순서는 1부터 연속으로 지정하세요.' : '규칙 1개 = 1행 · 순서대로 적용',
        parent: 'parentId',
        rowKey: ['ruleKey'],
        order: true,
        cols: [{key: 'ruleKey', title: extraction ? '위치 키' : '규칙 키', note: '기존 규칙은 R01처럼 유지 · 새 규칙은 NEW-1처럼 적거나 비움'}, ...ruleKeys.map(k => ({key: 'r.' + k, title: names[k] ?? k}))]
      }
    ],
    async snapshot(ids) {
      return Object.values(itemsOf())
        .filter(i => i.route === route && !i.retired && (!ids || ids.includes(i.id)))
        .map(toObj);
    },
    async check(o, creating) {
      const out: {sheet?: string; column: string; cause: string; fix?: string}[] = [];
      if (creating) {
        const e = idError(route, o.id);
        if (e) out.push({column: 'ID', cause: e, fix: '영문·숫자·- _ . : 만, 2~64자로 고치세요(추천 형식은 GUIDE 시트, 다른 형식도 허용).'});
      }
      for (const m of validatePolicy(route, toDraft(o))) out.push({column: '정책 내용', cause: m, fix: '정책 편집 화면과 같은 규칙입니다.'});
      return out;
    },
    impact(_, after) {
      const n = apiReferenceTables[1].slice(1).filter(r => String(r[1]).split(',').map(v => v.trim()).includes(after.id)).length;
      return n ? [`이 정책을 쓰는 거래 ${n}건이 함께 재승인 대상이 됩니다.`] : [];
    },
    async save(list, reason) {
      const message = stage(route, list.map(({o, creating}) => ({id: o.id, name: o.data.name || o.id, created: creating, enabled: o.data.enabled !== '미사용', reason, policy: toDraft(o, reason)})));
      return {ids: list.map(x => x.o.id), message: message || `변경 ${list.length}건을 저장했습니다. 승인·적용 후 운영에 반영됩니다.`};
    }
  };
}

/** 통합 Adapter(04 U79): DATA(Adapter) + CHANNEL(통신 설정 1:N) + OPTION(프로토콜별 세부 값 1:N). */
function adapterFamily(): Family {
  const fnName = (p: AdapterProtocol, fn: ChannelFunction) => {
    const f = familyChannels[p as keyof typeof familyChannels];
    return f ? (f.in[0] === fn ? f.in[1] : f.out[0] === fn ? f.out[1] : fn) : fn;
  };
  const fnCode = (p: AdapterProtocol, name: string): ChannelFunction | undefined => {
    const f = familyChannels[p as keyof typeof familyChannels];
    return f ? (f.in[1] === name || f.in[0] === name ? f.in[0] : f.out[1] === name || f.out[0] === name ? f.out[0] : undefined) : undefined;
  };
  const DETAIL = ['http', 'tcp', 'messaging', 'jdbc', 'file', 'tls'] as const;
  const toObj = (i: Item): Obj => {
    const a = (i.candidate?.adapter || adapterSeed(i))!;
    const p = a.protocol!;
    return {
      id: a.id,
      name: a.name,
      rev: revOf(i),
      data: {id: a.id, name: a.name, protocol: p, description: a.description || '', autoProtection: a.autoProtection || 'INHERIT'},
      children: {
        CHANNEL: a.channels.map(c => ({
          parentId: a.id,
          channelId: channelIdFor(a.id, a.channels, c),
          name: c.name,
          fn: fnName(p, c.fn),
          enabled: c.enabled ? '사용' : '미사용',
          endpoint: c.endpoint,
          timeoutMode: c.timeout ? '직접' : '상속',
          timeout: c.timeout || ''
        })),
        OPTION: a.channels.flatMap(c =>
          DETAIL.flatMap(k => Object.entries(flat(c[k] as unknown, k)).map(([optionKey, value]) => ({parentId: a.id, channelId: channelIdFor(a.id, a.channels, c), optionKey, value})))
        )
      }
    };
  };
  const toConfig = (o: Obj, base: AdapterConfig | undefined, items: Record<string, Item>): {config: AdapterConfig; issues: {sheet: string; rowKey: string; column: string; cause: string}[]} => {
    const p = o.data.protocol as AdapterProtocol;
    const issues: {sheet: string; rowKey: string; column: string; cause: string}[] = [];
    const old = base?.channels || [];
    // 발급된 순번의 최댓값(지운 번호 포함, 서버는 별도 high-water로 보관). 새 설정은 그 다음 번호를 받는다(재사용 금지, 99 상한).
    const kept = issuedSeq(old, base?.issued);
    const high = {IN: kept.in, OUT: kept.out};
    const channels: AdapterChannel[] = (o.children.CHANNEL || []).map((r, n) => {
      const prev = old.find(c => channelIdFor(o.id, old, c) === r.channelId);
      const fn = fnCode(p, r.fn) || prev?.fn;
      if (!fn) issues.push({sheet: 'CHANNEL', rowKey: r.channelId, column: '통신 기능', cause: `${p}에 없는 통신 기능입니다: ${r.fn}`});
      const dir = fn ? functionDirection(fn) : 'IN';
      if (prev && fn && functionDirection(prev.fn) !== dir) issues.push({sheet: 'CHANNEL', rowKey: r.channelId, column: '통신 기능', cause: '수신·송신 방향은 바꿀 수 없습니다(통신 설정 ID가 방향을 담음).'});
      let seq = prev?.seq;
      if (!prev) {
        seq = ++high[dir];
        if (seq > CHANNEL_SEQ_MAX) issues.push({sheet: 'CHANNEL', rowKey: r.channelId || 'NEW', column: '통신 설정 ID', cause: `${dir === 'IN' ? '수신' : '송신'} 통신 설정 번호(01~${CHANNEL_SEQ_MAX})를 모두 발급했습니다.`});
      }
      const opts = Object.fromEntries((o.children.OPTION || []).filter(x => x.channelId === r.channelId).map(x => [x.optionKey, x.value]));
      const detail: Partial<AdapterChannel> = {};
      for (const k of DETAIL) {
        const part = Object.fromEntries(Object.entries(opts).filter(([x]) => x.startsWith(k + '.')).map(([x, v]) => [x.slice(k.length + 1), v]));
        if (Object.keys(part).length || prev?.[k]) (detail as Record<string, unknown>)[k] = unflat(part, prev?.[k]);
      }
      return {
        ...(prev || {}),
        ...detail,
        key: prev?.key || `wb-${o.id}-${dir}-${seq}-${n}`,
        seq,
        name: r.name,
        fn: fn || 'SERVER',
        enabled: r.enabled !== '미사용',
        endpoint: r.endpoint,
        ...(r.timeoutMode === '직접' ? {timeout: r.timeout} : {timeout: undefined})
      } as AdapterChannel;
    });
    void items;
    return {
      config: {
        ...(base || {inherit: true, limit: '80', policy: 'TRF-COM-001', level: '상속', mode: '등록' as const}),
        id: o.id,
        name: o.data.name,
        protocol: p,
        description: o.data.description,
        autoProtection: (o.data.autoProtection || 'INHERIT') as AdapterConfig['autoProtection'],
        channels,
        issued: {in: high.IN, out: high.OUT},
        mode: base ? '수정' : '등록'
      } as AdapterConfig,
      issues
    };
  };
  return {
    title: 'Adapter 관리',
    idTitle: 'Adapter ID',
    autoId: true,
    excluded: ['TLS 개인키·인증서 원문·송신 인증 Secret(키·인증서 관리에서 참조 ID로만 연결)', '운영 상태·인스턴스별 연결 상태(실시간 관측값)'],
    sheets: () => [
      {
        name: 'DATA',
        title: 'Adapter',
        purpose: 'Adapter 1개 = 1행',
        cols: [
          {key: 'id', title: 'Adapter ID', required: true, note: '직접 ID를 적거나(추천 ADH-ACC-0001, 다른 형식 허용), ADH-ACC-NEW로 적으면 그 앞부분의 다음 번호를, 비우거나 NEW-1이면 프로토콜별 번호를 저장할 때 발급합니다.'},
          {key: 'name', title: 'Adapter 이름', required: true},
          {key: 'protocol', title: '프로토콜', required: true, values: Object.keys(familyChannels), note: '등록 후 바꿀 수 없습니다.'},
          {key: 'description', title: '설명'},
          {key: 'autoProtection', title: '자동 보호', values: ['INHERIT', 'MONITOR', 'AUTO'], note: 'INHERIT = 공통 정책 상속'}
        ]
      },
      {
        name: 'CHANNEL',
        title: '통신 설정',
        purpose: '통신 설정 1개 = 1행(Adapter당 최대 16개)',
        parent: 'parentId',
        rowKey: ['channelId'],
        cols: [
          {key: 'channelId', title: '통신 설정 ID', note: '기존 ID 유지 · 신규는 NEW-1처럼 적으면 다음 번호로 발급(지운 번호는 다시 쓰지 않음)'},
          {key: 'name', title: '설정명', required: true},
          {key: 'fn', title: '통신 기능', required: true, note: 'HTTP·TCP: Server/Client · Kafka·RabbitMQ: Consumer/Producer'},
          {key: 'enabled', title: '사용 여부', codeGroup: 'USE_STATE'},
          {key: 'endpoint', title: '연결 위치', note: 'Server: 수신 주소·포트 · Client: 대상 서버(쉼표로 여러 대)'},
          {key: 'timeoutMode', title: '응답 제한 시간 입력', values: ['상속', '직접'], note: '상속 = 통신·비동기 관리 공통 정책'},
          {key: 'timeout', title: '응답 제한 시간', note: '직접일 때만 입력(예: 5초)'}
        ]
      },
      {
        name: 'OPTION',
        title: '세부 값',
        purpose: '프로토콜별 세부 값 1개 = 1행(요청 한도·연결 풀·상태 확인·TLS 정책 참조 등)',
        parent: 'parentId',
        rowKey: ['channelId', 'optionKey'],
        cols: [
          {key: 'channelId', title: '통신 설정 ID', required: true},
          {key: 'optionKey', title: '항목 키', required: true, note: '예: http.maxBody · tcp.lengthField · tls.mode'},
          {key: 'value', title: '값'}
        ]
      }
    ],
    async snapshot(ids) {
      return Object.values(itemsOf())
        .filter(i => i.route === 'adapters' && !i.retired && (i.candidate?.adapter || adapterSeed(i)) && (!ids || ids.includes(i.id)))
        .map(toObj);
    },
    async check(o, creating, all) {
      const items = itemsOf();
      const p = o.data.protocol;
      const out: {sheet?: string; rowKey?: string; column: string; cause: string; fix?: string}[] = [];
      if (!isAdapterProtocol(p) || !adapterTypeCode(p)) {
        out.push({column: '프로토콜', cause: `지원 범위가 아닌 프로토콜입니다: ${p || '(빈 값)'}`, fix: 'GUIDE의 허용 값(HTTP·TCP·KAFKA·RABBITMQ·SFTP·LOCAL_FILE·JDBC) 중 고르세요. 미지원 프로토콜에는 Adapter ID를 발급하지 않습니다.'});
        return out;
      }
      const base = items[key('adapters', o.id)]?.candidate?.adapter || items[key('adapters', o.id)]?.adapter;
      if (base && base.protocol !== p) out.push({column: '프로토콜', cause: '프로토콜은 등록 후 바꿀 수 없습니다.', fix: '새 Adapter로 등록하세요.'});
      if (creating && !isNewKey(o.id)) {
        const e = idError('adapters', o.id);
        if (e) out.push({column: 'Adapter ID', cause: e, fix: '직접 ID를 적거나, ADH-ACC-NEW(추천 앞부분 + NEW)·NEW-1·빈 칸으로 두면 저장할 때 발급합니다.'});
      }
      const {config, issues} = toConfig(o, base, items);
      out.push(...issues);
      const others = Object.fromEntries(Object.entries(items).filter(([k]) => !all.some(x => key('adapters', x.id) === k)));
      const e = validateChannels(p as AdapterProtocol, config.channels, true) || bindConflictWith(others, {id: o.id, protocol: p as AdapterProtocol, channels: config.channels});
      if (e) out.push({sheet: 'CHANNEL', column: '통신 설정', cause: e, fix: 'Adapter 편집 화면과 같은 규칙입니다.'});
      return out;
    },
    impact(before, after) {
      if (!before) return [];
      const items = itemsOf();
      const a = items[key('adapters', after.id)]?.adapter;
      if (!a) return [];
      const changed = (after.children.CHANNEL || []).filter(r => {
        const b = (before.children.CHANNEL || []).find(x => x.channelId === r.channelId);
        return b && JSON.stringify(b) !== JSON.stringify(r);
      });
      const removed = (before.children.CHANNEL || []).filter(b => !(after.children.CHANNEL || []).some(r => r.channelId === b.channelId));
      return [...changed, ...removed].flatMap(r => {
        const c = a.channels.find(x => channelIdFor(a.id, a.channels, x) === r.channelId);
        const users = c ? channelUsers(items, a.id, c.key) : [];
        return users.length ? [`${r.channelId}${removed.includes(r) ? ' 삭제' : ' 변경'} · 사용 거래 ${users[0]}${users.length > 1 ? ` 외 ${users.length - 1}건` : ''}`] : [];
      });
    },
    async save(list, reason) {
      const items = itemsOf();
      const used = reservedIds('adapters', Object.values(items).filter(i => i.route === 'adapters'));
      // 같은 파일의 직접 입력 ID부터 예약해야 자동 발급 결과가 행 순서에 따라 충돌하지 않는다.
      for (const {o, creating} of list) if (creating && !isNewKey(o.id)) used.add(idCompareKey(o.id));
      const entries = list.map(({o, creating}) => {
        let id = o.id;
        if (creating && isNewKey(id)) {
          // 서버 발급: ADH-ACC-NEW면 그 추천 앞부분의 다음 번호, 빈 칸·NEW-n이면 프로토콜 접두어의 다음 번호(0001~9999, 04 U98).
          const prefix = newPrefixOf(id) || adapterTypeCode(o.data.protocol);
          const num = new RegExp(`^${prefix}-(\\d{4})$`);
          let n = Math.max(0, ...[...used].map(x => Number(num.exec(x)?.[1] || 0))) + 1;
          while (used.has(`${prefix}-${String(n).padStart(4, '0')}`)) n++;
          if (n > 9999) throw Error(`${prefix} 자동 번호가 소진되었습니다. 다른 ID를 직접 입력하세요.`);
          id = `${prefix}-${String(n).padStart(4, '0')}`;
          used.add(id);
        }
        const base = items[key('adapters', o.id)];
        const {config} = toConfig({...o, id}, base?.candidate?.adapter || base?.adapter, items);
        return {id, name: o.data.name, created: creating, enabled: true, reason, adapter: config};
      });
      const message = stage('adapters', entries);
      return {ids: entries.map(e => e.id), message: message || `변경 ${entries.length}건을 저장했습니다. 승인·적용 후 운영에 반영됩니다.`};
    }
  };
}

/** 요청·메시지 거래(04 U76·U79): DATA(거래) + SRC(추가 SRC 1:N, 순서). 통신 설정은 ID(ADH-0001-IN01)로 적는다. */
function tradeFamily(): Family {
  const refOf = (items: Record<string, Item>, adapterId: string, channelKey?: string) => {
    const a = items[key('adapters', adapterId)]?.adapter;
    const c = a?.channels.find(x => x.key === channelKey);
    return a && c ? channelIdFor(a.id, a.channels, c) : adapterId;
  };
  const resolve = (items: Record<string, Item>, ref: string): {id: string; channel?: string} | undefined => {
    const m = /^(AD[A-Z]-\d{4})-(IN|OUT)(\d{2})$/.exec(ref.trim());
    if (!m) return undefined;
    const a = items[key('adapters', m[1])]?.adapter;
    const c = a?.channels.find(x => channelIdFor(a.id, a.channels, x) === ref.trim());
    return a && c ? {id: a.id, channel: c.key} : undefined;
  };
  const F = ['method', 'sourcePath', 'targetPath', 'transferType', 'processingMode', 'asyncPolicyRef', 'principalRef', 'matchKind', 'matchName', 'matchValue', 'priority', 'sourceAllow'] as const;
  const toObj = (i: Item, items: Record<string, Item>): Obj | undefined => {
    const d = i.candidate?.api || apiSeed(i, items);
    if (!d) return undefined;
    return {
      id: i.id,
      name: d.name,
      rev: revOf(i),
      data: {id: i.id, name: d.name, src: refOf(items, d.sourceId, d.sourceChannel), tgt: refOf(items, d.targetId, d.targetChannel), ...Object.fromEntries(F.map(k => [k, String(d[k] ?? '')]))},
      children: {SRC: (d.extraSources || []).map((x, n) => ({parentId: i.id, channelRef: refOf(items, x.id, x.channel), order: String(n + 1), allow: x.allow || ''}))}
    };
  };
  // 거래 입력 화면의 'description'은 저장할 때마다 쓰는 변경 사유라 양식 열로 두지 않고 저장 화면의 변경 사유로 채운다.
  const toDraft = (o: Obj, items: Record<string, Item>, base?: ApiRouteDraft, reason = PENDING_REASON): ApiRouteDraft => {
    const s = resolve(items, o.data.src || ''),
      t = resolve(items, o.data.tgt || '');
    const extra = [...(o.children.SRC || [])].sort((a, b) => Number(a.order) - Number(b.order)).map(r => ({...(resolve(items, r.channelRef) || {id: '', channel: ''}), allow: r.allow || ''}));
    return {
      ...(base || {}),
      id: o.id,
      name: o.data.name,
      sourceId: s?.id || '',
      sourceChannel: s?.channel,
      targetId: t?.id || '',
      targetChannel: t?.channel,
      extraSources: extra,
      ...Object.fromEntries(F.map(k => [k, o.data[k] ?? ''])),
      description: reason,
      mode: base ? '수정' : '등록'
    } as ApiRouteDraft;
  };
  return {
    title: '거래 등록 관리',
    idTitle: '거래 코드',
    excluded: ['실제 Client 권한 부여·승인 상태(승인 절차로만 변경)', '가상 응답 본문(거래 수정 화면 전용)', '처리 단계 거래(같은 등록 화면에서 SRC로 파일·DB·Polling을 골라 등록, 엑셀은 목록 내려받기만)'],
    sheets: () => [
      {
        name: 'DATA',
        title: '거래',
        purpose: '요청·메시지 거래 1개 = 1행 · 수백 건도 한 파일로 등록',
        cols: [
          {key: 'id', title: '거래 코드', required: true},
          {key: 'name', title: '거래 이름', required: true},
          {key: 'src', title: 'SRC 통신 설정 ID', required: true, note: '수신 계열 통신 설정 ID(예: ADH-0001-IN01)'},
          {key: 'method', title: 'HTTP Method', note: 'HTTP 수신만'},
          {key: 'sourcePath', title: 'SRC Endpoint', required: true, note: 'HTTP: /경로 · TCP: 전문 코드 · Kafka·RabbitMQ: 등록된 토픽·큐'},
          {key: 'tgt', title: 'TGT 통신 설정 ID', required: true, note: '송신 계열 통신 설정 ID(예: ADH-0010-OUT01)'},
          {key: 'targetPath', title: 'TGT Endpoint', note: 'HTTP 송신의 상대 경로'},
          {key: 'transferType', title: '전송 유형', codeValues: 'API_TRANSFER'},
          {key: 'processingMode', title: '처리 방식', codeValues: 'API_MODE'},
          {key: 'asyncPolicyRef', title: '비동기 정책 참조'},
          {key: 'principalRef', title: '업무 인가 참조'},
          {key: 'matchKind', title: '경로 조건', codeValues: 'ROUTE_MATCH'},
          {key: 'matchName', title: '조건 이름'},
          {key: 'matchValue', title: '조건 값'},
          {key: 'priority', title: '조건 순위'},
          {key: 'sourceAllow', title: 'SRC 허용 조건'},
          {key: 'description', title: '설명'}
        ]
      },
      {
        name: 'SRC',
        title: '추가 SRC',
        purpose: '대표 SRC 외 추가 수신 통신 설정 1개 = 1행(HTTP 계열)',
        parent: 'parentId',
        rowKey: ['channelRef'],
        order: true,
        cols: [
          {key: 'channelRef', title: 'SRC 통신 설정 ID', required: true},
          {key: 'allow', title: '허용 조건'}
        ]
      }
    ],
    async snapshot(ids) {
      const items = itemsOf();
      return Object.values(items)
        .filter(i => i.route === 'apis' && !i.retired && (!ids || ids.includes(i.id)))
        .map(i => toObj(i, items))
        .filter((x): x is Obj => !!x);
    },
    async check(o, creating) {
      const items = itemsOf();
      const out: {sheet?: string; rowKey?: string; column: string; cause: string; fix?: string}[] = [];
      if (creating) {
        const e = idError('apis', o.id);
        if (e) out.push({column: '거래 코드', cause: e, fix: '영문·숫자·- _ . : 만, 2~64자로 고치세요(추천 형식은 GUIDE 시트, 다른 형식도 허용).'});
      }
      const s = resolve(items, o.data.src || ''),
        t = resolve(items, o.data.tgt || '');
      if (!s) out.push({column: 'SRC 통신 설정 ID', cause: `등록된 통신 설정 ID가 아닙니다: ${o.data.src || '(빈 값)'}`, fix: '[Adapter 관리]의 통신 설정 ID(예: ADH-0001-IN01)를 적으세요.'});
      if (!t) out.push({column: 'TGT 통신 설정 ID', cause: `등록된 통신 설정 ID가 아닙니다: ${o.data.tgt || '(빈 값)'}`, fix: '[Adapter 관리]의 통신 설정 ID(예: ADH-0010-OUT01)를 적으세요.'});
      for (const r of o.children.SRC || []) if (!resolve(items, r.channelRef)) out.push({sheet: 'SRC', rowKey: r.channelRef, column: 'SRC 통신 설정 ID', cause: `등록된 통신 설정 ID가 아닙니다: ${r.channelRef}`});
      if (!s || !t) return out;
      const d = toDraft(o, items, items[key('apis', o.id)] ? items[key('apis', o.id)]?.candidate?.api || apiSeed(items[key('apis', o.id)], items) : undefined);
      const pair = channelPairError(items, d.sourceId, d.sourceChannel, d.targetId, d.targetChannel);
      if (pair) out.push({column: 'SRC·TGT 통신 설정 ID', cause: pair, fix: '거래 등록 화면과 같은 규칙입니다.'});
      const p = items[key('adapters', d.sourceId)]?.adapter?.protocol,
        q = items[key('adapters', d.targetId)]?.adapter?.protocol;
      if (p && q) {
        const e = validateRoute(d, p as never, q as never);
        if (e) out.push({column: '거래 내용', cause: e, fix: '거래 등록 화면과 같은 규칙입니다.'});
      }
      return out;
    },
    impact(before, after) {
      if (!before) return [];
      const out: string[] = [];
      if (before.data.src !== after.data.src || before.data.sourcePath !== after.data.sourcePath || before.data.method !== after.data.method)
        out.push('호출 경로(SRC)가 바뀝니다 · 호출하는 Client가 새 경로로 바꿔야 합니다.');
      if (before.data.tgt !== after.data.tgt) out.push(`송신 대상이 ${before.data.tgt} → ${after.data.tgt}로 바뀝니다.`);
      return out;
    },
    async save(list, reason) {
      const items = itemsOf();
      const message = stage(
        'apis',
        list.map(({o, creating}) => ({id: o.id, name: o.data.name, created: creating, enabled: true, reason, api: toDraft(o, items, creating ? undefined : items[key('apis', o.id)]?.candidate?.api || apiSeed(items[key('apis', o.id)], items), reason)}))
      );
      return {ids: list.map(x => x.o.id), message: message || `변경 ${list.length}건을 저장했습니다. 운영 설정은 아직 바뀌지 않았습니다. [설정 적용 관리]에서 적용하면 반영됩니다.`};
    }
  };
}

/** 공통 코드·메시지: 카탈로그 화면과 같은 검증(validate)·저장(save). */
function catalogFamily(route: 'common-codes' | 'common-messages', d: WorkbookDeps): Family {
  const kind: CatalogKind = route === 'common-codes' ? 'code' : 'message';
  const title = screenOf(route).title;
  const entryOfObj = (o: Obj, base?: Entry): Entry => ({
    ...(base || {protected: false, variables: [], references: 0}),
    id: o.id,
    group: o.data.group,
    name: o.data.name,
    text: o.data.text,
    enabled: o.data.enabled !== '미사용'
  } as Entry);
  const cause = (e: unknown) => (e instanceof CatalogError ? ({VALIDATION: '입력 규칙에 맞지 않습니다(보호 항목·변수·형식).', CONFLICT: '다른 관리자가 먼저 바꿨습니다.', FORBIDDEN: '권한이 없습니다.'} as Record<string, string>)[e.code] || e.code : e instanceof Error ? e.message : String(e));
  return {
    title,
    idTitle: '식별 코드',
    excluded: ['보호 의미·변수 계약·참조 수(제품이 고정)', '적용 상태'],
    sheets: () => [
      {
        name: 'DATA',
        title,
        purpose: '항목 1개 = 1행',
        cols: [
          {key: 'id', title: '식별 코드', required: true, note: '수정 시 바꿀 수 없습니다.'},
          {key: 'group', title: '그룹', required: true},
          {key: 'name', title: '이름', required: true},
          {key: 'text', title: '표시 내용', required: true},
          {key: 'enabled', title: '사용 여부', codeGroup: 'USE_STATE'}
        ]
      }
    ],
    async snapshot(ids) {
      const snap = await d.catalog.read(kind);
      return snap.items
        .map(i => ({i, e: entryOf(i)}))
        .filter(({e}) => !ids || ids.includes(e.id))
        .map(({i, e}) => ({id: e.id, name: e.name, rev: i.revision, data: {id: e.id, group: e.group, name: e.name, text: e.text, enabled: e.enabled ? '사용' : '미사용'}, children: {}}));
    },
    async check(o, creating) {
      const snap = await d.catalog.read(kind);
      const base = snap.items.map(entryOf).find(e => e.id === o.id);
      try {
        await d.catalog.validate({kind, entry: entryOfObj(o, base), version: snap.version, previousId: creating ? null : o.id});
        return [];
      } catch (e) {
        return [{column: '항목', cause: cause(e), fix: '공통 코드·메시지 등록 화면과 같은 규칙입니다.'}];
      }
    },
    async save(list, reason) {
      for (const {o, creating} of list) {
        const snap = await d.catalog.read(kind);
        const base = snap.items.map(entryOf).find(e => e.id === o.id);
        await d.catalog.save({kind, entry: entryOfObj(o, base), version: snap.version, previousId: creating ? null : o.id});
      }
      return {ids: list.map(x => x.o.id), message: `변경 ${list.length}건을 저장했습니다. 운영 설정은 아직 바뀌지 않았습니다. [설정 적용 관리]에서 적용하면 반영됩니다.`};
    }
  };
}

/** DB 로그 예외: 로그 설정 관리의 예외 등록과 같은 검증·저장. INHERIT = 공통 정책 상속. */
function dbLogFamily(d: WorkbookDeps): Family {
  const toValues = (o: Obj): ExceptionValues => ({
    id: o.id,
    // 화면 용어는 '거래'(04 U76). 내부 대상 구분 값 API로 바꿔 저장한다.
    kind: (o.data.kind === '거래' || o.data.kind === 'API' ? 'API' : 'Adapter') as ExceptionValues['kind'],
    targetId: o.data.targetId,
    requestMode: o.data.requestMode as ExceptionValues['requestMode'],
    responseMode: o.data.responseMode as ExceptionValues['responseMode'],
    requestCapture: o.data.requestCapture as ExceptionValues['requestCapture'],
    responseCapture: o.data.responseCapture as ExceptionValues['responseCapture'],
    retentionDays: o.data.retentionDays ? Number(o.data.retentionDays) : null,
    maxBytes: o.data.maxBytes ? Number(o.data.maxBytes) : null
  });
  const inherit = (xs: readonly string[]) => ['INHERIT', ...xs];
  return {
    title: '로그 설정 관리 · DB 로그 예외',
    idTitle: '예외 ID',
    // 목록은 공통 정책(LOG-DEFAULT) 한 줄이고 엑셀 대상은 그 아래 예외 전체다(공통 정책은 화면에서 바꾼다).
    editScope: 'DB 로그 예외 전체',
    excluded: ['공통 정책·정리 시각(공통 정책 화면에서 변경)', '실제 기록된 로그'],
    sheets: () => [
      {
        name: 'DATA',
        title: 'DB 로그 예외',
        purpose: '예외 1개 = 1행 · INHERIT = 공통 정책 상속',
        cols: [
          {key: 'id', title: '예외 ID', required: true},
          {key: 'kind', title: '대상 유형', required: true, values: ['Adapter', '거래']},
          {key: 'targetId', title: '대상 ID', required: true},
          {key: 'requestMode', title: '요청 저장 방식', values: inherit(logModes)},
          {key: 'responseMode', title: '응답 저장 방식', values: inherit(logModes)},
          {key: 'requestCapture', title: '요청 수집 범위', values: inherit(captures)},
          {key: 'responseCapture', title: '응답 수집 범위', values: inherit(captures)},
          {key: 'retentionDays', title: '보존 일수', note: '빈 칸 = 상속'},
          {key: 'maxBytes', title: '최대 크기(bytes)', note: '빈 칸 = 상속'}
        ]
      }
    ],
    async snapshot(ids) {
      const s = await d.dbException.read();
      return s.records
        .filter(r => !ids || ids.includes(r.values.id))
        .map(r => ({
          id: r.values.id,
          name: r.values.id,
          rev: r.revision,
          data: Object.fromEntries(Object.entries(r.values).map(([k, v]) => [k, k === 'kind' && v === 'API' ? '거래' : v === null ? '' : String(v)])),
          children: {}
        }));
    },
    async check(o, creating) {
      const s = await d.dbException.read();
      try {
        await d.dbException.validate({revision: s.revision, commonRevision: s.common.revision, previousId: creating ? null : o.id, values: toValues(o)});
        return [];
      } catch (e) {
        return [{column: '예외', cause: e instanceof Error ? e.message : String(e), fix: 'DB 로그 예외 등록 화면과 같은 규칙입니다.'}];
      }
    },
    async save(list, reason) {
      for (const {o, creating} of list) {
        const s = await d.dbException.read();
        await d.dbException.save({revision: s.revision, commonRevision: s.common.revision, previousId: creating ? null : o.id, values: toValues(o)});
      }
      return {ids: list.map(x => x.o.id), message: `${list.length}건을 저장했습니다.`};
    }
  };
}

export function createSettingsWorkbookStore(d: WorkbookDeps): SettingsWorkbookPort {
  const families = new Map<string, Family>();
  const familyOf = (route: string): Family => {
    if (excelMode(route) !== 'both') throw Error('이 메뉴는 설정 엑셀 등록·수정을 제공하지 않습니다.');
    let f = families.get(route);
    if (!f) {
      f =
        route === 'adapters'
          ? adapterFamily()
          : route === 'apis'
            ? tradeFamily()
            : isPolicy(route)
              ? policyFamily(route)
              : route === 'common-codes' || route === 'common-messages'
                ? catalogFamily(route, d)
                : route === 'log-settings'
                  ? dbLogFamily(d)
                  : recordFamily(route, d);
      families.set(route, f);
    }
    return f;
  };
  const validations = new Map<string, {route: string; env: string; kind: WorkbookKind; objs: {o: Obj; creating: boolean; before?: Obj}[]; issues: Issue[]; fileName: string; revs: Record<string, number>; changed: Set<string>}>();
  const results = new Map<string, WorkbookResult>();
  const session = () => {
    if (!d.user()) throw Error('로그인이 필요합니다.');
  };
  const download = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const now = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 19).replace('T', ' ');
  const allowedValues = (c: Col, codes: CodeBook) =>
    c.codeGroup ? codeNames(codes, c.codeGroup) : c.codeValues ? [...(codes[c.codeValues] || []).map(x => x.code), ''] : c.values;

  return {
    available: true,
    supports: route => excelMode(route) === 'both',
    editUnavailable: route => (excelMode(route) === 'both' ? familyOf(route).editUnavailable || '' : ''),
    async layout(route) {
      const f = familyOf(route);
      return {
        route,
        title: f.title,
        formVersion: FORM_VERSION,
        sheets: f.sheets().map(s => ({name: s.name, title: s.title, purpose: s.purpose, key: s.parent ? `부모 ID + ${(s.rowKey || []).map(k => s.cols.find(c => c.key === k)?.title || k).join(' + ')}` : f.idTitle, columns: allCols(s, 'EDIT').length, newColumns: allCols(s,'NEW').length})),
        excluded: f.excluded,
        editScope: f.editScope
      } satisfies WorkbookLayout;
    },
    async download(route, env, kind, ids) {
      session();
      if (!d.can(permKey(route, 'view'))) throw Error('조회 권한이 없습니다.');
      if (!d.can(permKey(route,'edit'))) throw Error('설정 등록·수정 권한이 없습니다.');
      if (kind==='EDIT' && !d.can(permKey(route, 'export'))) throw Error('엑셀 다운로드 권한이 없습니다. [권한 그룹 관리]에서 부여받으세요.');
      const f = familyOf(route);
      const codes = await d.codes();
      if (kind === 'EDIT' && f.editUnavailable) throw Error(f.editUnavailable);
      const objs = kind === 'EDIT' ? await f.snapshot(f.editScope ? undefined : ids) : [];
      if (kind === 'EDIT' && !objs.length)
        throw Error(f.editScope ? `등록된 ${f.editScope.replace(/ 전체$/, '')}가 없습니다. 신규 등록은 [신규 등록 양식 내려받기]를 쓰세요.` : '내려받을 설정이 없습니다. 검색 조건을 확인하세요.');
      const sheets = f.sheets();
      const meta = [
        ['항목', '값'],
        ['menu', route],
        ['menuTitle', f.title],
        ['kind', kind],
        ['environment', env],
        ['formVersion', FORM_VERSION],
        ['generatedAt', now() + ' KST'],
        ['generatedBy', d.user()],
        ['objects', String(objs.length)]
      ];
      const guide: string[][] = [
        ['시트', '필드 키', '표시 이름', '필수', '허용 값', '설명'],
        ...sheets.flatMap(s =>
          allCols(s, kind).map(c => [s.name, c.key, c.title, c.required ? '필수' : '', (allowedValues(c, codes) || []).filter(Boolean).join(' / '), c.note || ''])
        ),
        [],
        ['사용 방법', '', '', '', '', ''],
        ['1', '1행은 필드 키, 2행은 표시 이름입니다. 3행부터 고치거나 추가하세요. 머리글은 바꾸지 마세요.'],
        ['2', kind === 'EDIT' ? '수정 양식입니다. ID·기준 revision은 바꾸지 마세요. 신규 등록은 [신규 등록 양식]을 받아 쓰세요.' : '신규 양식입니다. 이미 있는 ID는 쓸 수 없습니다.' + (f.autoId ? ' ID는 서버가 발급합니다: 비워 두거나, 자식 시트와 묶을 때는 NEW-1·NEW-2처럼 파일 안 임시 키를 적으세요.' : '')],
        ['3', '자식 시트(1:N)는 부모 ID로 묶습니다. 동작은 추가 ADD, 수정 UPDATE, 삭제 DELETE입니다. 누락한 행은 유지합니다.'],
        ['4', '수정 시 빈 칸은 유지합니다. 선택 항목을 비울 때는 CLEAR에 필드 키를 입력합니다. 상속은 입력 방식 칸(상속/직접) 또는 INHERIT로 적습니다.'],
        ['5', '수식·매크로·외부 링크가 있으면 올릴 수 없습니다. 비밀번호·Secret·개인키는 넣지 않습니다(전용 화면에서 입력).'],
        ['6', '올리면 전건 검증 후 변경 미리보기를 보입니다. 저장한 변경은 승인·적용 후 운영에 반영됩니다.'],
        [],
        ['양식에 넣지 않는 정보', f.excluded.join(' · ')]
      ];
      const out = [
        {name: 'META', rows: meta, header: 1},
        {name: 'GUIDE', rows: guide, header: 1},
        ...sheets.map(s => {
          const cols = allCols(s, kind);
          const rows = s.parent
            ? objs.flatMap(o => (o.children[s.name] || []).map(r => cols.map(c => (c.key === s.parent ? o.id : c.key === 'action' ? 'UPDATE' : r[c.key] ?? ''))))
            : objs.map(o => cols.map(c => (c.key === 'revision' ? String(o.rev) : o.data[c.key] ?? '')));
          return {name: s.name, rows: [cols.map(c => c.key), cols.map(c => c.title + (c.required ? ' *' : '')), ...rows], header: 2};
        })
      ];
      const fileName = `JAG_${route}_${kind === 'EDIT' ? '설정' : '신규양식'}_${now().slice(0, 10).replace(/-/g, '')}.xlsx`;
      const limits = excelLimits(codes);
      const oversized = out.slice(2).find(sheet => sheet.rows.length - sheet.header > limits.rows);
      if (oversized) throw Error(`${oversized.name} 시트가 업로드 한도 ${limits.rows}행을 넘습니다. 검색 범위를 좁혀 주세요.`);
      const blob = buildSheets(out);
      if (blob.size > Math.min(limits.output, limits.input))
        throw Error('다시 올릴 수 있는 파일 크기를 넘었습니다. 검색 범위를 좁혀 주세요.');
      download(blob, fileName);
      return {fileName, count: objs.length};
    },
    async validate(route, env, file) {
      session();
      // 서버 2차 검증: 파일 검증은 엑셀 업로드 권한이 있어야 한다(화면이 버튼을 막아도 다시 확인).
      if (!d.can(permKey(route, 'import'))) throw Error('엑셀 업로드 권한이 없습니다. [권한 그룹 관리]에서 부여받으세요.');
      const f = familyOf(route);
      const codes = await d.codes();
      const issues: Issue[] = [];
      const fatal = (cause: string, fix: string, sheet = 'META') => {
        throw Object.assign(Error(cause), {issue: {sheet, row: 1, column: '', cause, fix}});
      };
      let kind: WorkbookKind = 'EDIT';
      let objs: {o: Obj; creating: boolean; before?: Obj}[] = [];
      try {
        if (!/\.xlsx$/i.test(file.name)) fatal('XLSX 파일만 올릴 수 있습니다(CSV·XLS·XLSM 불가).', '[설정 전체 내려받기]로 받은 파일을 쓰세요.', '파일');
        const limits = excelLimits(codes);
        const wb = await readWorkbook(file, limits).catch(e => fatal(e instanceof Error ? e.message : 'XLSX를 읽을 수 없습니다.', '엑셀에서 다시 저장(.xlsx)하세요.', '파일') as never);
        if (wb.macro) fatal('매크로가 포함된 파일은 올릴 수 없습니다.', '매크로를 지우고 .xlsx로 저장하세요.', '파일');
        if (wb.externalLinks) fatal('외부 링크가 포함된 파일은 올릴 수 없습니다.', '외부 링크를 끊고 저장하세요.', '파일');
        const meta = Object.fromEntries((wb.sheets.META || []).slice(1).map(r => [r[0], r[1] || '']));
        if (!wb.sheets.META) fatal('META 시트가 없습니다.', '[설정 전체 내려받기]·[신규 등록 양식]으로 받은 파일을 쓰세요.');
        if (meta.menu !== route) fatal(`다른 메뉴의 양식입니다(${meta.menu || '알 수 없음'}).`, `${f.title} 양식을 받아 쓰세요.`);
        if (meta.formVersion !== FORM_VERSION) fatal(`양식 버전이 다릅니다(${meta.formVersion || '없음'} → 현재 ${FORM_VERSION}).`, '양식을 새로 내려받아 옮겨 적으세요.');
        if (meta.environment !== env) fatal(`다른 환경의 양식입니다(${meta.environment} → 현재 ${env}).`, '현재 환경에서 내려받은 양식을 쓰세요.');
        if (meta.kind !== 'NEW' && meta.kind !== 'EDIT') fatal('META의 양식 유형(NEW/EDIT)을 읽을 수 없습니다.', '양식을 새로 내려받으세요.');
        kind = meta.kind as WorkbookKind;
        if (kind === 'EDIT' && f.editUnavailable) fatal(f.editUnavailable, '[신규 등록 양식]으로 받은 파일만 올리세요.');
        const sheets = f.sheets();
        const titleAt = (sheet: string, letter: string) => {
          const x = letter.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
          const k = wb.sheets[sheet]?.[0]?.[x];
          const c = sheets.find(s => s.name === sheet) && allCols(sheets.find(s => s.name === sheet)!, kind).find(c => c.key === k);
          return c ? `${letter}열 · ${c.title}` : `${letter}열`;
        };
        for (const cell of wb.formulas.slice(0, 50)) {
          const [sheet, ref] = cell.split('!');
          issues.push({sheet, row: Number(ref.replace(/^[A-Z]+/, '')) || 0, column: titleAt(sheet, ref.replace(/\d+$/, '')), cause: '수식이 있습니다.', fix: '계산 결과를 값으로 붙여 넣으세요(수식·매크로·외부 링크는 받지 않음).'});
        }
        const known = new Set(['META', 'GUIDE', 'ERRORS', ...sheets.map(s => s.name)]);
        for (const n of Object.keys(wb.sheets)) if (!known.has(n)) issues.push({sheet: n, row: 1, column: '', cause: '양식에 없는 시트입니다.', fix: '시트를 지우세요.'});
        if (!wb.sheets.DATA) fatal('DATA 시트가 없습니다.', '양식을 새로 내려받으세요.', 'DATA');
        // 구조(머리글) 검사를 행 검사보다 먼저 한다. 구조가 틀리면 행 값이 엉뚱한 열로 읽혀 오류가 쏟아지므로 여기서 멈추고 원인만 보인다.
        for (const s of sheets) {
          const head = wb.sheets[s.name]?.[0];
          if (!head) continue;
          const cols = allCols(s, kind);
          for (const c of cols) if (!head.includes(c.key)) issues.push({sheet: s.name, row: 1, column: c.title, cause: `필수 머리글이 없습니다(${c.key}).`, fix: '머리글 1행은 바꾸지 마세요.'});
          head.forEach((h, x) => {
            if (h && !cols.some(c => c.key === h))
              issues.push({sheet: s.name, row: 1, column: h, cause: /secret|password|private|key$/i.test(h) && !/Key$/.test(h) ? '비밀·민감 정보 열은 올릴 수 없습니다.' : '양식에 없는 열입니다.', fix: `${String.fromCharCode(65 + x)}열을 지우세요.`});
          });
        }
        if (issues.length) throw Object.assign(Error('structure'), {stop: true});
        const current = await f.snapshot();
        const byId = new Map(current.map(o => [o.id, o]));
        const reserved = reservedIds(route, current);
        const rowsOf = (s: Sheet) => {
          const cols = allCols(s, kind);
          const grid = wb.sheets[s.name] || [];
          const head = grid[0] || [];
          const body = grid.slice(2).map((r, i) => ({line: i + 3, r: Object.fromEntries(head.map((h, x) => [h, (r[x] ?? '').trim()])) as R})).filter(x => Object.values(x.r).some(Boolean));
          if (body.length > limits.rows) issues.push({sheet: s.name, row: 3, column: '', cause: `행이 너무 많습니다(최대 ${limits.rows}행).`, fix: '나눠서 올리세요.'});
          for (const {line, r} of body)
            for (const c of cols) {
              const v = r[c.key] ?? '';
              if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v)) issues.push({sheet: s.name, row: line, column: c.title, cause: '제어 문자는 쓸 수 없습니다.', fix: '값을 다시 입력하세요.'});
              const allowed = allowedValues(c, codes);
              if (v && allowed && !allowed.includes(v)) issues.push({sheet: s.name, row: line, column: c.title, cause: `허용되지 않은 값: ${v}`, fix: `허용 값: ${allowed.filter(Boolean).join(' / ')}`});
              if (c.required && !v && c.key !== 'id' && (kind === 'NEW' || r.action === 'ADD' || c.key === 'action' || c.key === s.parent || s.rowKey?.includes(c.key))) issues.push({sheet: s.name, row: line, column: c.title, cause: '필수 값이 비어 있습니다.', fix: `${c.title}을(를) 입력하세요.`});
            }
          return body;
        };
        const dataSheet = sheets.find(s => !s.parent)!;
        const dataRows = rowsOf(dataSheet);
        const lineOf = new Map<string, number>();
        const seen = new Set<string>();
        for (const {line, r} of dataRows) {
          const id = r.id || '';
          if (!id && !f.autoId) {
            issues.push({sheet: 'DATA', row: line, column: f.idTitle, cause: 'ID가 비어 있습니다.', fix: 'ID를 적으세요(추천 형식은 GUIDE 시트, 다른 형식도 허용).'});
            continue;
          }
          const k = id || 'NEW-row' + line;
          if (seen.has(idCompareKey(k))) issues.push({sheet: 'DATA', row: line, column: f.idTitle, cause: `같은 ID가 파일에 두 번 있습니다: ${id}`, fix: '한 행만 남기세요.'});
          seen.add(idCompareKey(k));
          lineOf.set(k, line);
          const before = byId.get(id);
          if (kind === 'EDIT') {
            if (!before) {
              issues.push({sheet: 'DATA', row: line, column: f.idTitle, cause: `수정 양식에 없는 ID입니다: ${id}`, fix: '신규 등록은 [신규 등록 양식]으로 따로 올리세요(한 파일에 신규·수정을 섞지 않음).'});
              continue;
            }
            if (String(before.rev) !== r.revision)
              issues.push({sheet: 'DATA', row: line, column: '기준 revision', cause: `다른 사용자가 먼저 바꿨습니다(내려받을 때 ${r.revision || '없음'} → 현재 ${before.rev}).`, fix: '최신 설정을 다시 내려받아 고친 뒤 올리세요.'});
          } else if (reserved.has(idCompareKey(id))) {
            issues.push({sheet: 'DATA', row: line, column: f.idTitle, cause: `이미 등록된 ID입니다: ${id}`, fix: '수정은 [설정 전체 내려받기] 양식으로 하세요.'});
            continue;
          }
          const data = mergeCells(dataSheet,[...dataSheet.cols],r,before?.data,line,issues);
          data.id = id || k;
          objs.push({o: {id: id || k, name: data.name || id, rev: before?.rev || 0, data, children: before ? JSON.parse(JSON.stringify(before.children)) : {}}, creating: kind === 'NEW', before});
        }
        const childLines = new Map<string, number>();
        for (const s of sheets.filter(x => x.parent)) {
          const body = rowsOf(s);
          const keySeen = new Set<string>();
          for (const {line, r} of body) {
            const pid = r[s.parent!] || '';
            const target = objs.find(x => x.o.id === pid);
            if (!target) {
              issues.push({sheet: s.name, row: line, column: '부모 ID', cause: `DATA 시트에 없는 부모 ID입니다: ${pid || '(빈 값)'}`, fix: 'DATA 시트에 그 행을 함께 두거나 부모 ID를 고치세요.'});
              continue;
            }
            const list = (target.o.children[s.name] = target.o.children[s.name] || []);
            const rk = rowKeyOf(s, r);
            const exists = list.findIndex(x => rowKeyOf(s, x) === rk);
            const fresh = (s.rowKey || []).some(k => isNewKey(r[k] || '')) && exists < 0 && s.rowKey?.[0] !== 'value';
            const dupKey = pid + '|' + (fresh && !rk ? 'new' + line : rk);
            if (keySeen.has(dupKey)) issues.push({sheet: s.name, row: line, column: '행 키', cause: `같은 행 키가 두 번 있습니다: ${rk}`, fix: '한 행만 남기세요.'});
            keySeen.add(dupKey);
            childLines.set(s.name + '|' + pid + '|' + rk, line);
            if (!['ADD','UPDATE',ACTION_DELETE].includes(r.action) || (r.action === 'ADD') === (exists >= 0) || (r.action === ACTION_DELETE && r.clear)) {
              issues.push({sheet:s.name,row:line,column:'동작',cause:'행 키와 동작이 일치하지 않습니다.',fix:'기존 행은 UPDATE 또는 DELETE, 신규 행은 ADD를 지정하세요. 삭제 시 CLEAR는 비우세요.'});
              continue;
            }
            if (r.action === ACTION_DELETE) {
              if (exists < 0) issues.push({sheet: s.name, row: line, column: '동작', cause: '없는 행은 삭제할 수 없습니다.', fix: '동작 칸을 비우거나 행 키를 확인하세요.'});
              else list.splice(exists, 1);
              continue;
            }
            if (s.order && r.order && !/^[1-9]\d*$/.test(r.order)) issues.push({sheet: s.name, row: line, column: '순서', cause: '순서는 1 이상의 정수입니다.', fix: '1, 2, 3…으로 적으세요.'});
            const row = mergeCells(s,[...s.cols,...(s.order ? [{key:'order',title:'순서'}] : [])],r,list[exists],line,issues);
            row[s.parent!] = pid;
            if (!fresh && exists < 0 && kind === 'EDIT' && s.rowKey?.[0] !== 'value' && s.name !== 'OPTION' && !isNewKey(rk))
              issues.push({sheet: s.name, row: line, column: '행 키', cause: `이 부모에 없는 행 키입니다: ${rk}`, fix: '기존 키를 그대로 쓰거나 신규는 NEW-1처럼 적으세요.'});
            if (exists >= 0) list[exists] = row;
            else list.push(row);
          }
          if (s.order)
            for (const x of objs) {
              const os = (x.o.children[s.name] || []).map(r => r.order).filter(Boolean);
              if (new Set(os).size !== os.length) issues.push({sheet: s.name, row: lineOf.get(x.o.id) || 0, column: '순서', cause: `${x.o.id}의 순서 번호가 겹칩니다.`, fix: '1부터 겹치지 않게 적으세요.'});
            }
        }
        // 도메인 검증(단건 등록과 같은 규칙). 오류 행은 DATA 행 또는 해당 자식 행으로 표시한다.
        for (const x of objs) {
          for (const e of await f.check(x.o, x.creating, objs.map(y => y.o)))
            issues.push({
              sheet: e.sheet || 'DATA',
              row: (e.rowKey && childLines.get((e.sheet || '') + '|' + x.o.id + '|' + e.rowKey)) || lineOf.get(x.o.id) || 0,
              column: e.column,
              cause: `${x.o.id}: ${e.cause}`,
              fix: e.fix || '값을 고쳐 다시 올리세요.'
            });
        }
        if (!objs.length && !issues.length) issues.push({sheet: 'DATA', row: 3, column: '', cause: '올린 파일에 데이터 행이 없습니다.', fix: '3행부터 값을 적으세요.'});
      } catch (e) {
        const {issue, stop} = e as {issue?: Issue; stop?: boolean};
        if (!issue && !stop) throw e;
        if (issue) issues.push(issue);
        objs = [];
      }
      const changes: WorkbookChange[] = objs.map(({o, creating, before}) => {
        const fields: WorkbookFieldChange[] = [];
        const children: {sheet: string; add: number; update: number; remove: number}[] = [];
        const s0 = f.sheets();
        for (const c of s0.find(s => !s.parent)!.cols)
          if ((before?.data[c.key] ?? '') !== (o.data[c.key] ?? '')) fields.push({sheet: 'DATA', rowKey: o.id, column: c.title, before: before?.data[c.key] ?? '', after: o.data[c.key] ?? ''});
        for (const s of s0.filter(x => x.parent)) {
          const b = before?.children[s.name] || [],
            a = o.children[s.name] || [];
          let add = 0,
            update = 0;
          for (const r of a) {
            const prev = b.find(x => rowKeyOf(s, x) === rowKeyOf(s, r));
            if (!prev) add++;
            else
              for (const c of [...s.cols, ...(s.order ? [{key: 'order', title: '순서'} as Col] : [])])
                if ((prev[c.key] ?? '') !== (r[c.key] ?? '')) {
                  fields.push({sheet: s.name, rowKey: rowKeyOf(s, r), column: c.title, before: prev[c.key] ?? '', after: r[c.key] ?? ''});
                  update++;
                }
          }
          const remove = b.filter(x => !a.some(r => rowKeyOf(s, r) === rowKeyOf(s, x))).length;
          if (add || update || remove) children.push({sheet: s.title, add, update, remove});
        }
        const changed = creating || fields.length > 0 || children.length > 0;
        return {
          action: creating ? 'CREATE' : changed ? 'UPDATE' : 'UNCHANGED',
          id: o.id,
          name: o.data.name || o.name,
          fields: creating ? [] : fields,
          children,
          impact: changed && f.impact ? f.impact(before, o) : []
        };
      });
      const validationId = 'WBV-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      // 저장 대상 = 미리보기에서 신규·수정으로 판정된 항목만(변경 없음 행은 후보를 만들지 않는다).
      const changedIds = new Set(changes.filter(c => c.action !== 'UNCHANGED').map(c => c.id));
      validations.set(validationId, {route, env, kind, objs, issues, fileName: file.name, revs: Object.fromEntries(objs.map(x => [x.o.id, x.o.rev])), changed: changedIds});
      return {
        validationId,
        fileName: file.name,
        kind,
        environment: env,
        issues: issues.slice(0, 500),
        changes,
        summary: {
          create: changes.filter(c => c.action === 'CREATE').length,
          update: changes.filter(c => c.action === 'UPDATE').length,
          unchanged: changes.filter(c => c.action === 'UNCHANGED').length,
          errorRows: new Set(issues.map(i => i.sheet + i.row)).size
        }
      } satisfies WorkbookValidation;
    },
    async downloadIssues(route, validationId) {
      const v = validations.get(validationId);
      if (!v || v.route !== route) throw Error('검증 결과가 만료되었습니다. 파일을 다시 올리세요.');
      const rows = [['시트', '행', '열', '원인', '해결 방법'], ...v.issues.map(i => [i.sheet, String(i.row), i.column, i.cause, i.fix])];
      download(buildSheets([{name: 'ERRORS', rows, header: 1}]), v.fileName.replace(/\.xlsx$/i, '') + '_오류.xlsx');
    },
    async save(route, env, validationId, requestId, reason) {
      session();
      const done = results.get(requestId);
      if (done) return done; // 같은 요청을 다시 보내도 두 번 저장하지 않는다(멱등).
      // 서버 2차 검증: 화면이 막아도 변경 사유를 다시 확인한다.
      if (!reason?.trim() || reason.trim().length > 500) return {state: 'REJECTED', reason: 'VALIDATION', error: '변경 사유를 1~500자로 입력하세요(전건 미저장).'};
      const v = validations.get(validationId);
      const finish = (r: WorkbookResult) => {
        results.set(requestId, r);
        return r;
      };
      if (!v || v.route !== route || v.env !== env) return finish({state: 'REJECTED', reason: 'VALIDATION', error: '검증 결과가 없거나 다른 메뉴·환경입니다. 파일을 다시 올려 검증하세요.'});
      if (v.issues.length) return finish({state: 'REJECTED', reason: 'VALIDATION', error: `오류 ${v.issues.length}건이 있어 저장하지 않았습니다(전건 미저장).`});
      // 변경 후보 저장은 업로드와 등록·수정 권한이 모두 있어야 한다(저장 직전 권위 재확인: 작업창을 연 뒤 회수돼도 막는다).
      if (!d.can(permKey(route, 'import')) || !d.can(permKey(route, 'edit')))
        return finish({state: 'REJECTED', reason: 'FORBIDDEN', error: '엑셀 업로드와 등록·수정 권한이 모두 필요합니다(전건 미저장). [권한 그룹 관리]에서 부여받으세요.'});
      const f = familyOf(route);
      // 신규 ID는 표기가 다른 동시 등록도 찾도록 전체 후보와 비교한다. 수정은 원래 ID와 revision을 유지한다.
      const current = await f.snapshot(v.objs.some(x => x.creating) ? undefined : v.objs.map(x => x.o.id));
      // 저장 직전 권위 재확인: 검증 뒤 다른 사람이 바꿨으면 전건 미저장.
      const moved = v.objs.filter(x => !x.creating && current.find(c => c.id === x.o.id)?.rev !== v.revs[x.o.id]);
      if (moved.length) return finish({state: 'REJECTED', reason: 'CONFLICT', error: `${moved.map(x => x.o.id).slice(0, 3).join(', ')}${moved.length > 3 ? ` 외 ${moved.length - 3}건` : ''}이(가) 검증 뒤에 바뀌었습니다(전건 미저장). 최신 설정을 다시 내려받으세요.`});
      const reserved = reservedIds(route, current);
      const taken = v.objs.filter(x => x.creating && reserved.has(idCompareKey(x.o.id)));
      if (taken.length) return finish({state: 'REJECTED', reason: 'CONFLICT', error: `${taken[0].o.id}이(가) 검증 뒤에 다른 사용자에 의해 등록되었습니다(전건 미저장).`});
      // 검증 뒤 바뀐 항목은 위에서 충돌로 거절했으므로, 검증 때의 변경 판정을 그대로 쓴다(미리보기 = 저장 대상).
      const changed = v.objs.filter(x => v.changed.has(x.o.id));
      if (!changed.length) return finish({state: 'NO_CHANGE'});
      const fault = (globalThis as {__jagWorkbookFault?: string}).__jagWorkbookFault;
      if (fault === 'SAVE') return finish({state: 'REJECTED', reason: 'SAVE', error: '저장 중 오류가 발생해 전체를 되돌렸습니다(전건 미저장). 잠시 후 다시 저장하세요.'});
      try {
        const r = await f.save(changed, reason.trim());
        const saved: WorkbookResult = {state: 'SAVED', candidateIds: r.ids, message: r.message};
        results.set(requestId, saved);
        if (fault === 'UNKNOWN') return {state: 'UNKNOWN'}; // 서버는 저장했지만 응답이 유실된 상황.
        return saved;
      } catch (e) {
        return finish({state: 'REJECTED', reason: 'SAVE', error: (e instanceof Error ? e.message : '저장 실패') + ' (전건 미저장)'});
      }
    },
    async result(_route, _env, requestId) {
      session();
      return results.get(requestId) || {state: 'UNKNOWN'};
    }
  };
}
