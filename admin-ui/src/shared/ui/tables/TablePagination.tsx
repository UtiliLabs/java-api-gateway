import {pageBlock} from './table-preferences';


/**
 * 페이지 번호 목록. 현재 페이지가 속한 공통 코드 BLOCK 단위 그룹에서 실제 존재하는 번호만 표시한다(02 공통 조회, 04 §11.4).
 * 처음/이전/다음/마지막 버튼은 별도로 렌더링한다.
 */
export function paginationItems(page: number, pages: number): number[] {
  const start = Math.floor((Math.max(1, page) - 1) / pageBlock) * pageBlock + 1;
  return Array.from({length: Math.max(0, Math.min(start + pageBlock - 1, pages) - start + 1)}, (_, i) => start + i);
}

interface Props {
  page: number;
  size: number;
  pages: number;
  total: number;
  onChange: (page: number) => void;
}

/** 조회 결과의 현재 범위와 실제로 이동할 수 있는 페이지만 표시한다. */
export function TablePagination({page, size, pages, total, onChange}: Props) {
  return (
    <nav className="pagination" aria-label="페이지 이동">
      <span className="page-range">
        {total ? (page - 1) * size + 1 : 0}–{Math.min(page * size, total)} /{' '}
        {total}건
      </span>
      <div className="page-numbers">
        <button aria-label="처음" title="처음" disabled={page === 1} onClick={() => onChange(1)}>
          «
        </button>
        <button
          aria-label="이전"
          title="이전"
          disabled={page === 1}
          onClick={() => onChange(page - 1)}
        >
          ‹
        </button>
        {paginationItems(page, pages).map(n => (
          <button
            key={n}
            aria-label={n + ' 페이지'}
            aria-current={n === page ? 'page' : undefined}
            onClick={() => onChange(n)}
          >
            {n}
          </button>
        ))}
        <button
          aria-label="다음"
          title="다음"
          disabled={page === pages}
          onClick={() => onChange(page + 1)}
        >
          ›
        </button>
        <button
          aria-label="마지막"
          title="마지막"
          disabled={page === pages}
          onClick={() => onChange(pages)}
        >
          »
        </button>
      </div>
      <span className="page-count" aria-label="현재 페이지">
        {page} / {pages}
      </span>
    </nav>
  );
}
