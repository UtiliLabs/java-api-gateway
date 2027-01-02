import {codeNames, type CodeBook, type CodeGroupId} from '../../codes/code-book';
import type {Row} from '../../api/ui-port';
import {idError} from '../../config/id-standards';

/**
 * 메뉴별 등록 양식·상세 조치 명세(02 부록 A 버튼·행위 계약과 UI-xx 세부 입력 계약을 화면 데이터로 옮긴 것).
 * 공통 양식(SpecForm)과 공통 조치 패널(RecordActions)이 이 명세만으로 동작하므로, 메뉴를 추가할 때는
 * 명세만 작성하고 화면 코드를 복제하지 않는다. 서버는 같은 규칙으로 다시 검증한다(화면 검증은 안내용).
 */
export type Values = Record<string, string>;
export type FieldKind =
  | 'id'
  | 'text'
  | 'textarea'
  | 'number'
  | 'select'
  | 'multi'
  | 'date'
  | 'datetime'
  | 'secret'
  | 'file'
  | 'check'
  | 'readonly';

export interface FieldSpec {
  readonly key: string;
  readonly label: string;
  readonly kind: FieldKind;
  readonly required?: boolean;
  /**
   * 조건부 필수: 다른 칸의 값에 따라 필수가 된다(예: 근무일 기준 실행이면 캘린더 필수). 빈 값 처리보다 먼저 판정하고
   * 필수 표시도 그 조건에 따라 바뀐다. 단건·복사·엑셀·이관과 서버가 같은 명세로 검증한다.
   */
  readonly requiredWhen?: (v: Values) => string | false;
  /** 선택 상자 값의 공통 코드 그룹(04 U61). 업무·상태 값은 반드시 이 그룹으로 받는다(값 하드코딩 금지). */
  readonly codeGroup?: CodeGroupId;
  /**
   * 등록 목록 참조 선택지(다른 메뉴의 등록 ID 등). 함수로만 둔다 — 고정 값 배열은 codeGroup으로 옮긴다.
   * v는 같은 양식의 현재 값이다(예: 업무 유형에 맞는 Adapter만 고르게). 서버도 같은 함수로 허용 값을 다시 계산한다.
   */
  /** 등록 대상 선택지. codes는 켜진 기능 모듈로 거른 공통 코드다(모듈에 따라 고를 수 있는 조합이 달라지는 칸만 쓴다). */
  readonly options?: (lists: Lists, v: Values, codes?: CodeBook) => readonly string[];
  /**
   * 다른 칸과 등록 목록에서 정해지는 값(입력 칸이 아님, 04 U89). 화면은 값이 바뀔 때마다, 서버는 저장 직전에 같은 함수로 다시 계산한다
   * (예: 스케줄 대상 거래의 SRC 종류 → 요청 값 칸 표시). 보통 when: () => false로 숨긴다.
   */
  readonly derive?: (v: Values, lists: Lists) => string;
  readonly hint?: string;
  readonly placeholder?: string;
  readonly unit?: string;
  readonly min?: number;
  readonly max?: number;
  readonly maxLength?: number;
  readonly pattern?: RegExp;
  readonly patternMessage?: string;
  /**
   * ID 칸(kind 'id')의 추천 유형 코드. 다른 입력값(유형·용도 등)으로 추천 앞 세 글자가 정해지면 그 값을 돌려준다(04 U50). 예시·다음 번호 제안에만 쓰고 강제하지 않는다(04 U97).
   * 빈 문자열이면 아직 정해지지 않은 것으로 보고 잠그지 않는다.
   */
  readonly typeCode?: (v: Values) => string;
  /** 다시 보여 주지 않는 값(비밀·파일). 수정할 때 비워 두면 등록된 값을 그대로 쓰므로 필수로 묻지 않는다. 서버도 빈 값을 '변경 없음'으로 처리한다. */
  readonly keepOnEdit?: boolean;
  /** 수정 시 변경 불가. */
  readonly fixedOnEdit?: boolean;
  /** 조건부 표시(다른 입력값에 따라). 숨겨진 필드는 검증·저장하지 않는다. */
  readonly when?: (v: Values) => boolean;
  /** 입력 묶음 제목. 같은 section끼리 한 묶음으로 보인다. */
  readonly section?: string;
  /** 신규 기본값. */
  /** 현재 코드에서 신규 등록 기본값을 읽는다. 기존 저장값이 우선한다. */
  readonly initialFromCodes?: (book: CodeBook) => string;
  readonly initial?: string | ((lists: Lists) => string);
  /** 권한처럼 복사해서는 안 되는 값은 신규 등록의 기본값으로 초기화한다. */
  readonly resetOnCopy?: boolean;
  /** 목록 열 위치(상세 → 수정 양식 값 채우기). */
  readonly column?: number;
  readonly wide?: boolean;
  /**
   * 다른 입력값과의 조합 규칙(예: PUBLIC Client는 Secret 인증 불가). 오류 문구를 돌려주면 이 칸의 오류로 보인다.
   * 서버도 같은 규칙을 다시 검사한다(화면 검증은 안내용).
   */
  readonly check?: (v: Values) => string;
}

/** 다른 메뉴 목록(참조 선택지 원천). 화면은 권한 있는 조회 결과만 받는다. */
export type Lists = Readonly<Record<string, readonly Row[]>>;

export interface ActionSpec {
  readonly id: string;
  readonly label: string;
  /** 조치 묶음 제목(같은 성격끼리). */
  readonly group: string;
  readonly danger?: boolean;
  /** 버튼 설명(무엇을 하는지). */
  readonly help: string;
  /** 실행 결과(무엇이 바뀌는지). 확인창에 그대로 보인다. */
  readonly effect: string;
  /** 조치 양식을 열 때 영향 안내와 동시 변경 확인용 기준값을 함께 고정한다. 실행 직전 서버가 다시 대조한다. */
  readonly confirmation?: (row: Row, lists: Lists) => {impact: string; expected: Values};
  /** 같은 조치에서 저장 여부 등 입력에 따라 실제 제출할 동작을 표시한다. */
  readonly submitLabel?: (values: Values) => string;
  readonly fields?: readonly FieldSpec[];
  /** 처리 사유(1~500자, 감사 기록). 기본 필수. 조회·시험처럼 상태를 바꾸지 않는 조치는 false. */
  readonly reason?: boolean;
  /** 본인 비밀번호 재확인(비밀 발급·폐기·민감 조회 등). */
  readonly reauth?: boolean;
  /** 현재 행에서 사용할 수 없는 이유. 빈 문자열이면 사용 가능. 권한은 있으나 상태 때문에 못 쓰는 조치는 숨기지 않고 이유를 보여 준다(권한이 없는 조치는 화면이 그리지 않는다, 04 U88). */
  readonly blockedBy?: (row: Row, lists: Lists) => string;
  /**
   * 이 행에서 아예 해당 없는 조치(예: 비동기 정책 전용 시험)는 표시하지 않는다.
   * values는 대상의 현재 설정값이다. 목록 열에 없는 값(예: Client 인증 방식)으로 판정할 때 쓰며, 아직 읽지 못했으면 undefined다.
   */
  readonly appliesTo?: (row: Row, values?: Values) => boolean;
  /**
   * 다른 메뉴로 이동하는 조치(예: [승인 상세], [인스턴스 관리], [거래 등록 관리로 이동]). 이동은 상태를 바꾸지 않으므로
   * 사유·확인창 없이 바로 이동하며, 이동한 화면에서 대상 메뉴의 조회 권한을 다시 확인한다.
   */
  readonly route?: (row: Row) => string | RouteTarget;
  /**
   * 본문 전용 조치(04 U99): 그 기능이 딸린 본문(예: 연간 달력의 연도 생성·날짜 지정·연도 확정)의 도구 줄에만 두고 업무 조치 표에는 두지 않는다.
   * 본문은 같은 화면의 조치 통로(ActionBridge)로 열며 권한·사용 불가 사유·사유·본인 확인 규칙은 업무 조치와 같다.
   */
  readonly content?: boolean;
}
/**
 * 이동 대상. '대상 상세'는 openId로 한 건, '관련 N건'은 conditions로 같은 조건 목록, 메뉴만 주면 전체 목록이다.
 * 이동한 화면이 조회 권한을 다시 확인하고, 대상이 없거나 권한 밖이면 다른 건을 대신 열지 않고 이유를 보인다.
 */
export interface RouteTarget {
  readonly route: string;
  readonly openId?: string;
  readonly conditions?: readonly {readonly label: string; readonly value: string}[];
}
/** route 반환값을 이동 대상으로 맞춘다. */
export const routeTarget = (t: string | RouteTarget): RouteTarget => (typeof t === 'string' ? {route: t} : t);

/** 목록 상단 등록 버튼(유형별 등록이 여러 개인 메뉴: 점검 등록·긴급 차단, 내보내기·가져오기 등). */
export interface CreateVariant {
  readonly label: string;
  /** 양식 기본값(유형 고정 등). */
  readonly preset?: Values;
  readonly danger?: boolean;
  /** 양식 제목. */
  readonly title?: string;
}

export interface ScreenSpec {
  /** 등록·수정 양식. 없으면 등록 버튼을 두지 않는다. */
  readonly form?: readonly FieldSpec[];
  /** 승인·동기화 대상이면 저장은 "변경 후보 저장"이고 실제 반영은 승인·동기화 후다. */
  readonly approval?: boolean;
  /** 수정·복사등록 허용(이력형 등록은 false). */
  readonly editable?: boolean;
  readonly createVariants?: readonly CreateVariant[];
  readonly actions?: readonly ActionSpec[];
  /** 양식 설명(무엇을 등록하는지 한 줄). */
  readonly description?: string;
}

export const visibleFields = (fields: readonly FieldSpec[], v: Values) => fields.filter(f => !f.when || f.when(v));
/** 묶음 이름이 없는 칸이 들어가는 첫 묶음. */
export const BASIC_SECTION = '기본 정보';
/** 첫 묶음 안의 자리: ID → 이름 → 사용 여부 → 나머지(명세 순서) → 설명. */
const fieldRank = (f: FieldSpec) => (f.kind === 'id' ? 0 : f.key === 'name' ? 1 : f.key === 'enabled' ? 2 : f.key === 'description' ? 4 : 3);
/**
 * 지금 보이는 칸을 묶음별로 나눈다. 등록·수정·상세가 이 함수 하나를 함께 써서 세 화면의 묶음·항목 이름·순서가 언제나 같다(04 U124).
 * 묶음을 적지 않은 칸은 바로 앞 칸의 묶음을 따른다. 설명은 어느 메뉴에서나 첫 묶음의 마지막 줄이다.
 */
export function fieldGroups(fields: readonly FieldSpec[], v: Values): {title: string; fields: FieldSpec[]}[] {
  const groups = new Map<string, FieldSpec[]>([[BASIC_SECTION, []]]);
  let current = BASIC_SECTION;
  for (const f of visibleFields(fields, v)) {
    if (f.key === 'description') {
      groups.get(BASIC_SECTION)!.push(f);
      continue;
    }
    current = f.section ?? current;
    if (!groups.has(current)) groups.set(current, []);
    groups.get(current)!.push(f);
  }
  groups.get(BASIC_SECTION)!.sort((a, b) => fieldRank(a) - fieldRank(b));
  return [...groups].filter(([, list]) => list.length).map(([title, list]) => ({title, fields: list}));
}
/** derive 칸을 다시 계산한 새 값(04 U89). 화면·서버·엑셀 검증이 같은 함수를 쓴다. */
export const applyDerived = (fields: readonly FieldSpec[], v: Values, lists: Lists): Values => {
  const out = {...v};
  for (const f of fields) if (f.derive) out[f.key] = f.derive(out, lists);
  return out;
};

export const optionsOf = (f: FieldSpec, lists: Lists, codes: CodeBook, v: Values = {}): readonly string[] =>
  f.codeGroup ? codeNames(codes, f.codeGroup) : f.options ? f.options(lists, v, codes) : [];

/** 항목 이름에 맞는 조사(을·를)를 붙인다. 한글로 끝나지 않으면 둘 다 적는다. */
const withObject = (label: string) => {
  const last = label.charCodeAt(label.length - 1);
  return label + (last < 0xac00 || last > 0xd7a3 ? '을(를)' : (last - 0xac00) % 28 ? '을' : '를');
};
/** 공통 입력 검증. 필드별 오류 문구를 돌려준다(빈 객체면 통과). */
export function validateValues(
  screen: string,
  fields: readonly FieldSpec[],
  v: Values,
  creating: boolean
): Record<string, string> {
  const e: Record<string, string> = {};
  for (const f of visibleFields(fields, v)) {
    const value = (v[f.key] ?? '').trim();
    if (f.kind === 'readonly') continue;
    if (f.kind === 'id') {
      if (creating) {
        const err = idError(screen, value);
        if (err) e[f.key] = err;
      }
      continue;
    }
    if (f.kind === 'check') {
      if (f.required && value !== 'Y') e[f.key] = `${withObject(f.label)} 확인하세요.`;
      continue;
    }
    if (!value) {
      if (f.keepOnEdit && !creating) continue;
      // 조건부 필수는 빈 값에서 먼저 판정한다(빈 값이면 아래 개별 검사가 실행되지 않으므로).
      const conditional = f.requiredWhen?.(v);
      if (f.required) e[f.key] = `${withObject(f.label)} ${f.kind === 'select' || f.kind === 'multi' ? '선택' : '입력'}하세요.`;
      else if (conditional) e[f.key] = conditional;
      continue;
    }
    if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)) e[f.key] = '제어 문자는 쓸 수 없습니다.';
    else if (f.maxLength && value.length > f.maxLength) e[f.key] = `${f.maxLength}자 이내로 입력하세요.`;
    else if (f.kind === 'number') {
      const n = Number(value);
      if (!Number.isFinite(n) || !/^-?\d+(\.\d+)?$/.test(value)) e[f.key] = '숫자로 입력하세요.';
      else if (f.min !== undefined && n < f.min) e[f.key] = `${f.min}${f.unit || ''} 이상이어야 합니다.`;
      else if (f.max !== undefined && n > f.max) e[f.key] = `${f.max}${f.unit || ''} 이하여야 합니다.`;
    } else if (f.pattern && !value.split('\n').every(line => !line.trim() || f.pattern!.test(line.trim())))
      e[f.key] = f.patternMessage || `${f.label} 형식을 확인하세요.`;
    if (!e[f.key] && f.check) {
      const problem = f.check(v);
      if (problem) e[f.key] = problem;
    }
  }
  return e;
}

/** 처리 사유 공통 검증(1~500자). */
export const reasonMessage = (reason: string) =>
  !reason.trim() ? '처리 사유를 입력하세요.' : reason.trim().length > 500 ? '처리 사유는 500자 이내로 입력하세요.' : '';

/** IPv4/IPv6 주소 또는 CIDR 한 줄. */
export const cidrPattern =
  /^((25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}(\/(3[0-2]|[12]?\d))?|[0-9a-fA-F:]+(\/(12[0-8]|1[01]\d|\d?\d))?)$/;
