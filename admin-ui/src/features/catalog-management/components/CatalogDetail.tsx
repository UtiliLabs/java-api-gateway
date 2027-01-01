import {auditColumns, auditValues} from '../../../shared/ui/tables/audit-columns';
import {CatalogItem, Entry} from '../model/catalog-contract';
import {Section} from '../../../shared/ui/pages/Section';
import {DetailTable} from '../../../shared/ui/pages/DetailTable';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import type {CatalogPageProps as Props} from '../model/catalog-page-state';

interface DetailProps {
  kind: Props['kind'];
  item: CatalogItem;
  current: Entry;
}

/** 저장 시 요청된 변경과 현재 운영 중인 값이 다르면 차이를 표시한다. */
export function CatalogDetail({kind, item, current}: DetailProps) {
  const textName = kind === 'message' ? '표시 문구' : '설명';
  const before = item.active;
  const after = item.candidate;
  const changes = after
    ? (
        [
          ['이름', before?.name, after.name],
          ['사용 여부', before ? (before.enabled ? '사용' : '미사용') : undefined, after.enabled ? '사용' : '미사용'],
          [textName, before?.text, after.text]
        ] as const
      )
        .filter(([, b, a]) => b !== a)
        .map(([name, b, a]) => [name, b || '—', a || '—'])
    : [];
  return (
    <>
      {after && (
        <Section
          title="변경 중인 내용"
          caption="저장한 변경을 반영하고 있습니다. 인스턴스별 결과는 설정 적용 관리에서 확인하세요."
        >
          <DetailTable label="변경 중인 내용" columns={['항목', '현재', '변경 후']} rows={changes} empty="현재 값과 같습니다." />
        </Section>
      )}
      <Section title="기본 정보">
        <DetailFields
          fields={[
            ['그룹', current.group],
            ['식별 코드', current.id],
            ['이름', current.name],
            ['사용 여부', {status: current.enabled ? '사용' : '미사용'}],
            ['적용 상태', {status: after ? '적용 대기' : '적용 완료', group: 'CATALOG_STATE'}],
            ['참조 수', `${current.references}건`],
            ['구분', current.protected ? '시스템 보호 코드 · 의미와 식별 코드는 바꿀 수 없음' : '사용자 정의'],
            ['허용 변수', current.variables.map(v => '{' + v + '}').join(', ') || '없음'],
            [textName, current.text]
          ]}
        />
      </Section>
      <Section title="등록 및 수정 정보">
        <DetailFields fields={auditColumns.map((c, i) => [c, auditValues(item.audit)[i]] as const)} />
      </Section>
    </>
  );
}
