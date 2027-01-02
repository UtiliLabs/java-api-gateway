import type {CodeBook} from '../src/shared/codes/code-book';

/** 검토 화면도 적용된 공통 코드의 파일·행 제한을 따른다. 누락 시 무제한으로 동작하지 않는다. */
export function excelLimits(book: CodeBook) {
  const value = (key: string, max: number) => {
    const n = Number(book.EXCEL_POLICY?.find(item => item.code === key)?.name);
    if (!Number.isSafeInteger(n) || n < 1 || n > max) throw Error('엑셀 제한 공통 코드를 확인하세요.');
    return n;
  };
  const mib = 1024 * 1024;
  return {rows: value('UPLOAD_ROWS', 5000), input: value('MAX_MIB', 5)*mib,
    expanded: value('INFLATED_MIB', 32)*mib, output: value('EXPORT_MIB', 8)*mib, list: value('LIST_ROWS', 5000)};
}
