import type {FieldSpec} from '../ui/forms/record-spec';
import {codeGroups} from '../codes/code-book';

/** 도움말 '입력 항목' 한 줄. */
export interface FormHelpItem {
  readonly label: string;
  readonly text: string;
  readonly required: boolean;
  readonly fixedOnEdit: boolean;
}

/** 여러 화면이 함께 쓰는 입력 칸의 뜻. 화면별 설명(screen-help의 form)이나 입력 명세의 hint가 있으면 그것을 먼저 쓴다. */
const commonFields: Record<string, string> = {
  설명: '용도·담당 부서·주의사항처럼 다음 담당자가 알아야 할 내용을 적습니다.',
  사유: '이력에 남습니다. 변경 번호나 장애 번호를 함께 적으면 나중에 찾기 쉽습니다.'
};

/** 입력 명세의 범위·단위·기본값을 사람이 읽는 한 문장으로 만든다(명세와 도움말이 어긋나지 않게 명세에서 계산). */
const rangeOf = (f: FieldSpec): string => {
  if (f.kind !== 'number') return '';
  const n = (v: number) => v.toLocaleString('ko-KR');
  const unit = f.unit || '';
  const range =
    f.min !== undefined && f.max !== undefined
      ? `${n(f.min)}~${n(f.max)}${unit}`
      : f.min !== undefined
        ? `${n(f.min)}${unit} 이상`
        : f.max !== undefined
          ? `${n(f.max)}${unit} 이하`
          : '';
  const initial = typeof f.initial === 'string' && f.initial !== '' ? `기본 ${n(Number(f.initial))}${unit}` : '';
  return [range, initial].filter(Boolean).join(', ');
};

/** 설명이 따로 없는 칸의 기본 문장. 입력 종류에서 정한다. */
const fallback = (f: FieldSpec): string => {
  if (f.kind === 'id') return '화면이 추천 형식의 다음 번호를 제안합니다. 추천은 강제가 아니며 영문·숫자·- _ . : 2~64자 안에서 다른 ID를 직접 써도 됩니다. 등록 후에는 바꿀 수 없습니다.';
  if (f.key === 'name') return '목록과 선택 상자에서 알아볼 수 있는 업무 이름을 적습니다.';
  if (f.codeGroup) return `공통 코드 '${codeGroups[f.codeGroup].label}'에서 고릅니다.`;
  if (f.options) return '등록된 항목에서 고릅니다.';
  if (f.kind === 'check') return '내용을 확인하고 선택해야 저장할 수 있습니다.';
  if (f.kind === 'readonly') return '화면이 정한 값으로, 직접 바꾸지 않습니다.';
  return commonFields[f.label] ?? '';
};

/**
 * 등록·수정 화면의 입력 항목 도움말을 한 줄씩 만든다.
 * 같은 이름의 항목이 입력 명세와 화면 설명에 모두 있으면 한 줄로 합치고(화면 설명 우선), 명세에 없는 설명은 뒤에 붙인다.
 * @param fields 입력 명세(없으면 빈 목록)
 * @param described 화면별로 적어 둔 [항목, 설명]
 */
export function formHelpItems(fields: readonly FieldSpec[], described: readonly (readonly [string, string])[]): readonly FormHelpItem[] {
  const own = new Map(described);
  const seen = new Set<string>();
  const items: FormHelpItem[] = [];
  for (const f of fields) {
    // 조건에 따라 같은 이름의 칸이 둘 이상일 수 있다. 도움말에는 한 번만 보인다.
    if (seen.has(f.label)) continue;
    seen.add(f.label);
    const range = rangeOf(f);
    const text = own.get(f.label) ?? f.hint ?? fallback(f);
    items.push({
      label: f.label,
      text: text && range ? `${text} (${range})` : text || range,
      required: !!f.required,
      fixedOnEdit: !!f.fixedOnEdit
    });
  }
  for (const [label, text] of described) if (!seen.has(label)) items.push({label, text, required: false, fixedOnEdit: false});
  return items;
}
