import {codeGroups, type CodeGroupId} from '../src/shared/codes/code-book';
import {builtInCodes, codeGuides} from '../src/shared/codes/built-in-codes';

/**
 * 검토 화면의 표본 거래에만 필요한 코드다. 제품은 운영자가 자기 시스템 이름으로 등록하므로 설치 자료에 넣지 않는다.
 * 목록에 나오는 모든 값은 기본 코드나 여기에 있어야 검색으로 찾을 수 있다(`docs/tools/verify-select-codes.cjs`가 표본 값과 대조한다).
 */
const samples: Partial<Record<CodeGroupId, readonly (readonly [string, string])[]>> = {
  // 등록 ID 가운데에 쓰는 시스템 코드(영문 대문자 2~4자)와 같은 값이다.
  SYSTEM_CODE: [
    ['SHOP', 'SHOP'], ['ERP', 'ERP'], ['POS', 'POS'], ['CRM', 'CRM'], ['WMS', 'WMS'], ['PTN', 'PTN'],
    ['ORD', 'ORD'], ['PAY', 'PAY'], ['INV', 'INV'], ['BIL', 'BIL'], ['SHP', 'SHP'], ['PRD', 'PRD'],
    ['NTF', 'NTF'], ['DOC', 'DOC'], ['SUP', 'SUP'], ['ACC', 'ACC'], ['MKT', 'MKT'], ['PTS', 'PTS'],
    ['CPN', 'CPN'], ['RET', 'RET'], ['RFD', 'RFD'], ['STL', 'STL'], ['INT', 'INT'], ['EXT', 'EXT'],
    ['MOB', 'MOB'], ['FIN', 'FIN'], ['GOV', 'GOV'], ['LGS', 'LGS'], ['BAT', 'BAT']
  ],
  AUDIENCE: [['JAG_PARTNER_API', 'jag-partner-api']]
};

/** 표본으로만 더한 코드인가. 설치용 SQL에서 뺀다. */
export const sampleCode = (id: string) => (Object.keys(samples) as CodeGroupId[]).some(g => samples[g]!.some(([code]) => id === `${g}.${code}`));
/** 공통 코드 시드 행([그룹, 코드, 표시 이름, 설명, 보호 여부]). */
export const uiCodeRows = (Object.keys(codeGroups) as CodeGroupId[]).flatMap(g =>
  [...builtInCodes[g], ...(samples[g] ?? [])].map(([code, name]) => [g, code, name, codeGuides[g] ?? `${codeGroups[g].label} · 화면 선택 값`, codeGroups[g].protected] as const)
);
