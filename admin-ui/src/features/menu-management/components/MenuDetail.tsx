import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {Section} from '../../../shared/ui/pages/Section';
import {ActionRow, ActionTable} from '../../../shared/ui/pages/ActionTable';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {auditColumns, auditValues} from '../../../shared/ui/tables/audit-columns';
import {can, childrenOf, MenuCommand, MenuNode, menuAudit, menuColumns, menuRows, visibleTree} from '../model/menu-contract';
import type {MenuPageState as State} from '../model/menu-page-state';

interface Props {
  hasList:boolean;
  state: Readonly<State>;
  focus: (heading: HTMLHeadingElement | null) => void;
  load: () => Promise<void>;
  disabled: boolean;
  close: () => void;
  ask: (command: MenuCommand) => void;
  start: (kind: "create" | "place" | "edit", node?: MenuNode, copy?: boolean) => void;
}

/** 표시 위치·참조 수와 권한으로 메뉴 복원·숨김·삭제 가능 여부를 표시한다. */
export function MenuDetail({hasList,state, focus, load, disabled, close, ask, start}: Props) {
  const {snapshot: s, editor: e, selected, busy, uncertain, saving} = state;
  const nodes = s?.nodes || [];
  const row = nodes.find(n => n.id === selected);
  const active = !!s && !busy && !uncertain;
  // 업무 조치: 숨김·복원은 하위 메뉴와 보호되지 않은 최상위 화면, 삭제는 사용자가 만든 빈 탐색 그룹만 대상이다.
  const showable = !!row && !!(row.parent || (row.root && (row.kind === 'screen' || row.user))) && can(s, 'menu.edit');
  const removable = !!row && row.user && row.kind === 'group' && can(s, 'menu.delete');
  const deleteWhy = !row
    ? ''
    : nodes.some(n => n.parent === row.id)
      ? '하위 메뉴가 있습니다. 먼저 옮기거나 지우세요.'
      : row.references > 0
        ? `권한 그룹 ${row.references}곳에서 쓰고 있습니다. 먼저 권한 그룹에서 빼세요.`
        : '';
  if (!row || e) return null;
  return (
    <RecordFrame
      label="메뉴 상세"
      recordId={row.id}
      title={`${menuRows(nodes).find(r => r[0] === row.id)?.[1] || row.id} · ${row.id}`}
      headingRef={n => {
        focus(n);
      }}
      actions={
        <>
          <button onClick={close} disabled={saving}>
            목록으로
          </button>
          {active && hasList && can(s,'menu.edit') && <button disabled={disabled}
            onClick={()=>ask({kind:'columns',id:row.id,version:s!.version,defaults:row.columnDefaults??[]})}>기본 컬럼</button>}
          {/* 권한이 없으면 버튼이 보이지 않고, 상태 때문에 못 쓰면 비활성 + 사유로 보인다(AGENTS §1.2, 04 U88). */}
          {active && row.user && row.kind === 'group' && can(s, 'menu.create') && (
            <button disabled={disabled} onClick={() => start('create', row, true)}>
              복사등록
            </button>
          )}
          {active && can(s, 'menu.edit') && (
            <button
              className="primary"
              disabled={disabled || row.root}
              title={row.root ? '최상위 기본 메뉴는 제품이 정한 구성이라 수정할 수 없습니다. 하위 메뉴 묶음에서 이름·순서를 바꾸세요.' : undefined}
              onClick={() => start('edit', row)}
            >
              수정
            </button>
          )}
        </>
      }
    >
      <Section title="기본 정보">
        <DetailFields
          fields={[
            ...menuColumns.map((col, i) => [col, menuRows(nodes).find(r => r[0] === row.id)![i]] as const),
            ['표시 위치', `같은 상위 메뉴에서 ${childrenOf(nodes, row.parent || '').findIndex(n => n.id === row.id) + 1}번째`],
            ['하위 메뉴', `${nodes.filter(n => n.parent === row.id).length}개`],
            ['권한 참조', `${row.references}개`],
            ['제품 기능', row.route ? '고정' : '해당 없음'],
            ['보호 메뉴', row.protected ? '예 · 숨김·이동·삭제 불가' : '아니요'],
            ...(row.parent && !visibleTree(nodes).some(n => n.id === row.parent)
              ? ([['상위 메뉴 표시', '숨김 · 이 메뉴도 보이지 않습니다.']] as const)
              : [])
          ]}
        />
      </Section>
      {active && (showable || removable) && (
        <Section title="업무 조치">
          <ActionTable>
            {/* 보호되지 않은 최상위 화면(예: 거래 통계, 04 U55)도 숨김·표시할 수 있다. 이동은 하지 않는다. */}
            {showable && (
              <ActionRow name="메뉴 표시" blocked={[[row.visible ? '숨김' : '복원', row.protected ? '보호 메뉴는 숨길 수 없습니다.' : '']]}>
                <button
                  disabled={disabled || row.protected}
                  title={row.protected ? '보호 메뉴는 숨길 수 없습니다.' : undefined}
                  onClick={() => ask({kind: 'visibility', id: row.id, visible: !row.visible, version: s!.version})}
                >
                  {row.visible ? '숨김' : '복원'}
                </button>
              </ActionRow>
            )}
            {removable && (
              <ActionRow name="삭제" blocked={[['삭제', deleteWhy]]}>
                <button
                  className="danger"
                  disabled={disabled || !!deleteWhy}
                  title={deleteWhy || undefined}
                  onClick={() => ask({kind: 'delete', id: row.id, version: s!.version})}
                >
                  삭제
                </button>
              </ActionRow>
            )}
          </ActionTable>
        </Section>
      )}
      {/* 등록·수정 정보는 다른 상세 화면과 같은 공통 4열 형식(수정자→수정일시→등록자→등록일시)으로 표시한다. */}
      <Section title="등록 및 수정 정보">
        <DetailFields fields={auditColumns.map((c, i) => [c, auditValues(menuAudit(row))[i]] as const)} />
      </Section>
      {state.error && <Feedback kind="error">{state.error}</Feedback>}
      {uncertain && <button onClick={() => void load()}>최신 메뉴 다시 조회</button>}
    </RecordFrame>
  );
}
