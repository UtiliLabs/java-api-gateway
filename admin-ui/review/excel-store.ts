import {excelLimits} from './excel-limits';
import {permKey} from '../src/app/router/permissions';
import {screen as menu} from '../src/app/router/catalog';
import type {ExcelPort} from '../src/shared/api/excel-port';
import {excelMode, excelNeedsReason} from '../src/shared/config/excel-policy';
import {reasonMessage} from '../src/shared/ui/forms/record-spec';
import {buildWorkbook} from './xlsx-writer';

/**
 * 검토 대역 엑셀 내려받기(운영 번들 제외). 서버처럼 화면이 보낸 식별자로 원천 행을 다시 찾아 파일을 만들고,
 * 비밀 열은 원천에 없으므로 포함되지 않는다. 사유가 필요한 화면은 사유를 검사한다. 실제 파일을 내려받게 한다.
 */
export function createExcelStore(rows: () => Record<string, readonly (readonly string[])[]>, user: () => string, can:(key:string)=>boolean, codes: () => Promise<import('../src/shared/codes/code-book').CodeBook>): ExcelPort {
  return {
    available: true,
    async exportList(screen, columns, ids, reason, projected) {
      if (!user()) throw new Error('로그인이 필요합니다.');
      if (!can(permKey(screen,'view')) || !can(permKey(screen,'export'))) throw new Error('목록 조회와 엑셀 내려받기 권한을 확인하세요.');
      const mode = excelMode(screen);
      if (mode === 'none') throw new Error('이 메뉴는 엑셀 내려받기를 제공하지 않습니다.');
      if (excelNeedsReason(screen)) {
        const m = reasonMessage(reason);
        if (m) throw new Error(m.replace('처리 사유', '내려받기 사유'));
      }
      const source = rows()[screen] || [];
      const want = new Set(ids);
      // 검토 대역은 화면이 본 표시 행(목록 열 그대로)을 쓴다. 실제 서버는 ids로 다시 조회해 같은 열로 만든다.
      // 표시 행이 없으면 원천 행을 첫 열(식별자)로만 고른다(다른 열에 같은 ID가 있는 행을 섞지 않음).
      const picked: readonly (readonly string[])[] = projected?.length ? projected : source.filter(r => want.has(r[0]));
      const limits = excelLimits(await codes());
      if (picked.length > limits.list) throw Error(`최대 ${limits.list}건입니다. 조건을 좁혀 주세요.`);
      if (!picked.length) throw new Error('내려받을 행이 없습니다. 검색 조건을 확인하세요.');
      const now = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 19).replace('T', ' ');
      const guide: string[][] = [
        ['항목', '내용'],
        ['메뉴', menu(screen).title+' · '+screen],
        ['자료 유형','검토용 표본 · 조회·보고용 목록'],
        ['내려받은 사람', user()],
        ['생성 시각(KST)', now],
        ['건수', String(picked.length)],
        ...(reason.trim() ? [['내려받기 사유', reason.trim()]] : []),
        mode === 'both'
          ? ['다시 올리기', '목록 파일은 올릴 수 없습니다. 기존 설정은 [설정 전체 내려받기], 신규 항목은 [신규 등록 양식]을 사용하세요.']
          : ['다시 올리기', '시스템이 만든 기록입니다. 올리기(업로드)는 지원하지 않습니다.'],
        ['범위', `목록 검색 결과 전체 ${picked.length}건 · 목록에 보이는 열 순서`],
        ['확인 방법', 'DATA 시트 첫 행의 필터로 원하는 대상을 찾아보세요. 같은 ID가 있어도 시각과 상태를 함께 확인하세요.'],
        ['보호 정보', '비밀번호·Secret·개인키·Webhook 주소와 민감 원문은 포함하지 않습니다.']
      ];
      const blob = buildWorkbook([[...columns], ...picked.map(r => columns.map((_, i) => r[i] ?? ''))], guide);
      if (blob.size > limits.output) throw Error('파일 크기 제한을 넘었습니다. 조건을 좁혀 주세요.');
      const fileName = `JAG_${screen}_${now.slice(0, 10).replace(/-/g, '')}.xlsx`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return {fileName, count: picked.length};
    }
  };
}
