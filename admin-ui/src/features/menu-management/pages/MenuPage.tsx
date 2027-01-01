import type {TablePreferenceContextValue} from '../../../shared/ui/tables/table-preferences';
import type {MessageMap} from '../../../shared/messages/catalog';
import * as React from 'react';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {RequiredNote} from '../../../shared/ui/forms/RequiredNote';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {Section} from '../../../shared/ui/pages/Section';
import {ActionRow, ActionTable} from '../../../shared/ui/pages/ActionTable';
import {FormSection} from '../../../shared/ui/forms/FormParts';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {SectionToolbar} from '../../../shared/ui/pages/SectionToolbar';
import {Row} from '../../../shared/api/ui-port';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {RecordsTable} from '../../../shared/ui/tables/RecordsTable';
import {excelUnavailableReason, type ExcelPort} from '../../../shared/api/excel-port';
import {excelDownloadHelp} from '../../../shared/config/excel-policy';
import {auditColumns, auditValues} from '../../../shared/ui/tables/audit-columns';
import {
  can,
  childrenOf,
  MenuCommand,
  MenuError,
  MenuFields,
  MenuNode,
  MenuPort,
  MenuSnapshot,
  menuAudit,
  menuColumns,
  menuSearchFields,
  menuRows,
  menuPath,
  nextMenuId,
  visibleTree
} from '../model/menu-contract';
interface Props {
  preferences?: TablePreferenceContextValue;
  messages?: MessageMap;
  port: MenuPort;
  /** 목록 엑셀 다운로드(내려받기 전용 · 메뉴 구조는 화면에서만 바꾼다). */
  excel?: ExcelPort;
  onMenu: (snapshot: MenuSnapshot | null) => void;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (action: () => void) => void;
}
interface State {
  snapshot: MenuSnapshot | null;
  busy: boolean;
  saving: boolean;
  error: string;
  notice: string;
  selected: string | null;
  editor: null | {kind: 'create' | 'place' | 'edit'; fields: MenuFields; version: number; original: string | null};
  preview: MenuSnapshot | null;
  confirm: MenuCommand | null;
  uncertain: boolean;
  currentPreview: boolean;
  group: string;
}
/** 메뉴는 독립 feature에서 트리 편집을 소유한다. 일반 객체 저장/동기화·Excel 경로를 사용하지 않는다. */
export class MenuPage extends React.Component<Props, State> {
  state: State = {
    snapshot: null,
    busy: true,
    saving: false,
    error: '',
    notice: '',
    selected: null,
    editor: null,
    preview: null,
    confirm: null,
    uncertain: false,
    currentPreview: false,
    group: ''
  };
  private alive = false;
  private request = 0;
  private origin: HTMLElement | null = null;
  private focusTarget: HTMLHeadingElement | null = null;
  componentDidMount() {
    this.alive = true;
    void this.load();
  }
  componentWillUnmount() {
    this.alive = false;
    this.request++;
  }
  /** 최신 권위 트리 조회만 재시도한다. 실패한 변경을 자동 재전송하지 않는다. */
  private load = async (notice = '') => {
    const ticket = ++this.request;
    this.setState({busy: true, error: ''});
    try {
      const s = await this.props.port.read();
      if (!this.alive || ticket !== this.request) return;
      this.props.onMenu(s);
      this.props.onGuard(false, false);
      this.setState({
        snapshot: s,
        busy: false,
        uncertain: false,
        editor: null,
        confirm: null,
        preview: null,
        currentPreview: false,
        selected: null,
        notice
      });
    } catch (e) {
      if (this.alive && ticket === this.request) {
        this.props.onMenu(null);
        this.props.onGuard(false, false);
        this.setState({
          snapshot: null,
          busy: false,
          error: notice
            ? '저장은 완료되었으나 최신 메뉴 조회에 실패했습니다. 다시 조회하세요.'
            : e instanceof Error
              ? e.message
              : '메뉴 조회 실패',
          notice: '',
          uncertain: true,
          editor: null,
          confirm: null,
          preview: null,
          selected: null
        });
      }
    }
  };
  private focus = () => this.focusTarget?.focus();
  private open = (row: Row) => {
    this.origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.setState({selected: row[0], notice: '', error: '', currentPreview: false}, this.focus);
  };
  private close = () => {
    this.props.onGuard(false, false);
    this.setState({selected: null, editor: null, preview: null, confirm: null, error: '', currentPreview: false}, () =>
      this.origin?.focus()
    );
  };
  private cancel = () =>
    this.props.requestLeave(() => {
      this.props.onGuard(false, false);
      this.setState(
        s => ({selected: s.editor?.original || s.selected, editor: null, preview: null, confirm: null, error: ''}),
        () => {
          if (this.state.selected) this.focus();
          else this.origin?.focus();
        }
      );
    });
  private start = (kind: 'create' | 'place' | 'edit', node?: MenuNode, copy = false) => {
    const s = this.state.snapshot;
    if (!s) return;
    if (!this.state.selected)
      this.origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // 신규 탐색 그룹의 기본 상위 메뉴는 '시스템 관리'(바꿔서 최상위 1단계로도 만들 수 있음), 기본 위치는 맨 뒤.
    // 최상위 그룹을 수정할 때 상위 메뉴 값은 ''(최상위)이다.
    const parent =
      kind === 'create' && !copy
        ? s.nodes.find(n => n.root && n.kind === 'group' && n.name === '시스템 관리')?.id || ''
        : node?.parent || '';
    const last = (childrenOf(s.nodes, parent || null).slice(-1)[0]?.order ?? 0) + 10;
    const fields: MenuFields = {
      id: kind === 'create' ? '' : node!.id,
      name: kind === 'create' ? '' : node!.name,
      parent,
      order: kind === 'create' ? last : kind === 'place' ? last : node!.order,
      visible: node?.visible ?? true
    };
    if (copy) {
      fields.id = '';
      fields.name = '';
      fields.order = last;
    }
    this.props.onGuard(false, false);
    this.setState(
      {
        editor: {kind, fields, version: s.version, original: this.state.selected},
        preview: null,
        confirm: null,
        error: '',
        notice: '',
        currentPreview: false
      },
      this.focus
    );
  };
  private field = <K extends keyof MenuFields>(key: K, value: MenuFields[K]) => {
    if (!this.state.editor || this.state.saving || this.state.confirm) return;
    this.props.onGuard(true, false);
    // 상위 메뉴를 바꾸면 표시 위치는 새 상위 메뉴의 맨 뒤로 맞춘다.
    const extra: Partial<MenuFields> =
      key === 'parent' && this.state.snapshot
        ? {order: (childrenOf(this.state.snapshot.nodes, String(value) || null).slice(-1)[0]?.order ?? 0) + 10}
        : {};
    this.setState(s => ({
      editor: s.editor ? {...s.editor, fields: {...s.editor.fields, [key]: value, ...extra}} : null,
      preview: null,
      error: ''
    }));
  };
  private command = (): MenuCommand | null => {
    const e = this.state.editor;
    return e ? {kind: e.kind, fields: {...e.fields}, version: e.version} : null;
  };
  /** 확인 전 검증은 변경 없는 후보 스냅샷을 반환하며 편집 후에는 반드시 무효화한다. */
  private validate = async (forSave: boolean) => {
    const c = this.command();
    if (!c || this.state.saving) return;
    this.props.onGuard(true, true);
    this.setState({saving: true, error: '', preview: null});
    try {
      const preview = await this.props.port.validate(c);
      if (!this.alive) return;
      this.setState({saving: false, preview, confirm: forSave ? c : null});
      this.props.onGuard(true, false);
    } catch (e) {
      if (this.alive) {
        this.props.onGuard(true, false);
        this.setState({saving: false, error: e instanceof Error ? e.message : '검증 실패'});
        if (e instanceof MenuError && e.status === 403) {
          this.props.onMenu(null);
          this.props.onGuard(false, false);
          this.setState({snapshot: null, selected: null, editor: null, uncertain: true});
        }
      }
    }
  };
  /** 확인된 명령을 한 번만 요청한다. 결과 불명 및 저장 후 조회 실패는 변경과 조회를 구분한다. */
  private apply = async () => {
    const c = this.state.confirm;
    if (!c || this.state.saving) return;
    this.props.onGuard(true, true);
    this.setState({saving: true, error: ''});
    try {
      await this.props.port.apply(c);
      if (!this.alive) return;
      this.setState({
        saving: false,
        confirm: null,
        editor: null,
        preview: null,
        selected: null,
        notice: '저장 완료. 최신 메뉴를 조회합니다.'
      });
      await this.load('변경사항이 저장되었습니다.');
    } catch (e) {
      if (!this.alive) return;
      const definite = e instanceof MenuError;
      this.props.onGuard(definite && !!this.state.editor, false);
      this.setState({
        saving: false,
        confirm: null,
        preview: null,
        error: definite ? e.message : '변경 결과를 확인하지 못했습니다. 최신 메뉴를 다시 조회하세요.',
        uncertain: !definite
      });
      if (definite && e.status === 403) {
        this.props.onMenu(null);
        this.props.onGuard(false, false);
        this.setState({snapshot: null, selected: null, editor: null, uncertain: true});
      }
    }
  };
  private ask = (c: MenuCommand) => this.setState({confirm: c, error: '', preview: null});
  private tree = (s: MenuSnapshot) => {
    const walk = (parent: string | null): React.ReactNode => (
      <ul className="menu-tree">
        {childrenOf(s.nodes, parent).map(n => (
          <li key={n.id}>
            <span className={!n.visible ? 'muted' : ''}>
              {n.kind === 'group' ? '▸ ' : '• '}
              {n.name} <small>{n.visible ? (n.protected ? '보호' : '표시') : '숨김'}</small>
            </span>
            {n.kind === 'group' && walk(n.id)}
          </li>
        ))}
      </ul>
    );
    return (
      <div className="menu-preview">
        {walk(null)}
        <p className="section-note">메뉴 표시 설정은 실제 업무 접근 권한과 별개입니다.</p>
      </div>
    );
  };
  /**
   * 표시 위치 선택지. 숫자를 직접 입력하지 않고 "맨 앞 / ○○ 다음"으로 고르면 순서 값을 계산한다.
   * 현재 위치는 원래 값을 유지하고, 다른 위치는 앞뒤 메뉴 순서의 중간값(정수)을 사용한다.
   */
  private positions = (nodes: readonly MenuNode[], form: MenuFields): [string, number][] => {
    const sib = childrenOf(nodes, form.parent).filter(n => n.id !== form.id);
    const out: [string, number][] = [];
    const mid = (a: number, b: number) => Math.floor((a + b) / 2);
    sib.forEach((n, k) => {
      const prev = k === 0 ? -1 : sib[k - 1].order;
      const value = k === 0 ? Math.max(0, n.order - 5) : mid(prev, n.order);
      out.push([k === 0 ? `맨 앞 (${n.name} 앞)` : `${sib[k - 1].name} 다음`, value]);
    });
    out.push([sib.length ? `맨 뒤 (${sib[sib.length - 1].name} 다음)` : '첫 메뉴', (sib[sib.length - 1]?.order ?? 0) + 10]);
    // 현재 순서가 선택지에 없으면(수정 시) 그대로 유지하는 항목을 맨 위에 둔다.
    if (!out.some(([, v]) => v === form.order) && Number.isFinite(form.order) && form.order > 0)
      out.unshift(['현재 위치 유지', form.order]);
    return out;
  };
  render() {
    const {
      snapshot: s,
      editor: e,
      selected,
      confirm,
      preview,
      saving,
      busy,
      uncertain,
      currentPreview,
      group
    } = this.state;
    const nodes = s?.nodes || [];
    const row = nodes.find(n => n.id === selected);
    const selectedRows = nodes.filter(n => !group || n.parent === group);
    const groups = nodes.filter(n => n.kind === 'group');
    const unplaced = nodes.filter(n => !n.root && n.kind === 'screen' && n.parent === null);
    const form = e?.fields;
    const active = !!s && !busy && !uncertain;
    const disabled = saving || !!confirm || uncertain;
    const caption =
      confirm?.kind === 'delete'
        ? '빈 메뉴 그룹 삭제'
        : confirm?.kind === 'visibility'
          ? confirm.visible
            ? '메뉴 복원'
            : '메뉴 숨김'
          : '메뉴 설정 저장';
    const confirmId = confirm && ('fields' in confirm ? confirm.fields.id : confirm.id);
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
    return (
      <div className="component-group">
        <div
          className="menu-page-content"
          ref={n => {
            if (n) n.inert = !!confirm;
          }}
        >
          <div className="list-region" hidden={!!selected || !!e}>
            {/* 용도 설명은 [도움말](04 U49). 여기에는 조작 버튼만 오른쪽에 둔다. */}
            <SectionToolbar
              title={null}
              actions={
                <span className="toolbar-action-group">
                  {active && can(s, 'menu.create') && (
                    <button className="primary" onClick={() => this.start('create')}>
                      ＋ 신규 등록
                    </button>
                  )}
                  {active && (
                    <button onClick={() => this.setState({currentPreview: !currentPreview})}>
                      {currentPreview ? '미리보기 닫기' : '미리보기'}
                    </button>
                  )}
                </span>
              }
            />
            {this.state.notice && <Feedback kind="success">{this.state.notice}</Feedback>}
            {this.state.error && <Feedback kind="error">{this.state.error}</Feedback>}
            {uncertain && <button onClick={() => void this.load()}>최신 메뉴 다시 조회</button>}
            {active && (
              <div className="menu-list-context">
                <div className="panel menu-scope">
                  <span className="fine">
                    업무 화면{' '}
                    {nodes.filter(n => n.kind === 'screen').length}개 · 탐색 그룹 {groups.length}개
                  </span>
                </div>
                {can(s, 'menu.create') && (
                  <div className="menu-unplaced">
                    <span>미배치 업무 화면 {unplaced.length}개</span>
                    {unplaced.map(n => (
                      <button key={n.id} onClick={() => this.start('place', n)}>
                        {n.name} 등록
                      </button>
                    ))}
                    {!unplaced.length && <span className="fine">등록할 미배치 화면이 없습니다.</span>}
                  </div>
                )}
              </div>
            )}
            {currentPreview && s && <Section title="메뉴 미리보기">{this.tree(s)}</Section>}
            <RecordsTable
              onSearch={() => void this.load()}
              preferences={this.props.preferences}
              auditFor={r => {
                const n = nodes.find(n => n.id === r[0]);
                return n ? menuAudit(n) : undefined;
              }}
              messages={this.props.messages}
              columns={menuColumns}
              rows={menuRows(nodes).filter(r => selectedRows.some(n => n.id === r[0]))}
              busy={busy}
              error=""
              filters={menuSearchFields}
              onOpen={this.open}
              onExport={rows =>
                void this.props.excel
                  ?.exportList('menu-management', menuColumns, rows.map(r => r[0]), '')
                  .then(
                    r => this.setState({notice: `${r.fileName} (${r.count}건)을 내려받았습니다.`, error: ''}),
                    (e: Error) => this.setState({error: e.message})
                  )
              }
              exportHelp={excelDownloadHelp('menu-management')}
              exportDisabled={this.props.excel?.available ? undefined : excelUnavailableReason}
            />
          </div>
          {row && !e && (
            <RecordFrame
              label="메뉴 상세"
              recordId={row.id}
              title={`${menuRows(nodes).find(r => r[0] === row.id)?.[1] || row.id} · ${row.id}`}
              headingRef={n => {
                this.focusTarget = n;
              }}
              actions={
                <>
                  <button onClick={this.close} disabled={saving}>
                    목록으로
                  </button>
                  {/* 권한이 없으면 버튼이 보이지 않고, 상태 때문에 못 쓰면 비활성 + 사유로 보인다(AGENTS §1.2, 04 U88). */}
                  {active && row.user && row.kind === 'group' && can(s, 'menu.create') && (
                    <button disabled={disabled} onClick={() => this.start('create', row, true)}>
                      복사등록
                    </button>
                  )}
                  {active && can(s, 'menu.edit') && (
                    <button
                      className="primary"
                      disabled={disabled || row.root}
                      title={row.root ? '최상위 기본 메뉴는 제품이 정한 구성이라 수정할 수 없습니다. 하위 메뉴 묶음에서 이름·순서를 바꾸세요.' : undefined}
                      onClick={() => this.start('edit', row)}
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
                          onClick={() => this.ask({kind: 'visibility', id: row.id, visible: !row.visible, version: s!.version})}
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
                          onClick={() => this.ask({kind: 'delete', id: row.id, version: s!.version})}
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
              {this.state.error && <Feedback kind="error">{this.state.error}</Feedback>}
              {uncertain && <button onClick={() => void this.load()}>최신 메뉴 다시 조회</button>}
            </RecordFrame>
          )}
          {e && form && (
            <RecordFrame
              label="메뉴 편집"
              title={e.kind === 'edit' ? `메뉴 수정 · ${form.id}` : e.kind === 'place' ? '업무 화면 등록' : '탐색 그룹 등록'}
              headingRef={n => {
                this.focusTarget = n;
              }}
              actions={
                <button disabled={saving} onClick={this.cancel}>
                  취소
                </button>
              }
              footer={
                <>
                  <button onClick={this.cancel} disabled={saving}>
                    취소
                  </button>
                  <div className="grow" />
                  <button disabled={disabled} onClick={() => void this.validate(false)}>
                    검증
                  </button>
                  <button className="primary" type="submit" form="menu-form" disabled={disabled}>
                    저장
                  </button>
                </>
              }
            >
              <form
                id="menu-form"
                onSubmit={x => {
                  x.preventDefault();
                  void this.validate(true);
                }}
              >
                <RequiredNote />
                <FormSection title="기본 정보">
                  <label>
                    메뉴 유형
                    <input
                      disabled
                      value={
                        e.kind === 'create' ? '탐색 그룹' : nodes.find(n => n.id === form.id)?.kind === 'group' ? '탐색 그룹' : '업무 화면'
                      }
                    />
                  </label>
                  <label>
                    메뉴 ID
                    <input
                      aria-label="메뉴 ID"
                      disabled
                      value={
                        e.kind === 'create'
                          ? nextMenuId(nodes, form.parent || null)
                          : (nodes.find(n => n.id === form.id)?.parent ?? '') !== form.parent
                            ? `${form.id} → ${nextMenuId(nodes, form.parent || null, form.id)} (이동 시 새로 부여)`
                            : form.id
                      }
                    />
                    <small className="fine">자동 부여 · 상위 메뉴 ID + 순번</small>
                  </label>
                  <label>
                    메뉴 이름
                    <input
                      aria-label="메뉴 이름"
                      aria-required="true"
                      value={form.name}
                      disabled={disabled}
                      required
                      maxLength={80}
                      onChange={x => this.field('name', x.target.value)}
                    />
                  </label>
                  <label>
                    상위 메뉴
                    <select
                      aria-label="상위 메뉴"
                      aria-required="true"
                      value={form.parent}
                      disabled={disabled || (!!row?.protected && e.kind === 'edit')}
                      onChange={x => this.field('parent', x.target.value)}
                    >
                      {/* 탐색 그룹은 최상위(1단계)에도 둘 수 있다. 업무 화면은 그룹 아래에만 둔다. */}
                      {(e.kind === 'create' || nodes.find(n => n.id === form.id)?.kind === 'group') && (
                        <option value="">최상위 (1단계 메뉴로 새로 만듦)</option>
                      )}
                      {groups
                        .filter(g =>
                          e.kind === 'create' || nodes.find(n => n.id === form.id)?.kind === 'group' ? g.root : g.id !== form.id
                        )
                        .map(g => (
                          <option key={g.id} value={g.id}>
                            {g.id} · {menuPath(nodes, g.id)}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    표시 위치
                    <select
                      aria-label="표시 위치"
                      aria-required="true"
                      value={String(form.order)}
                      disabled={disabled || (!!row?.protected && e.kind === 'edit')}
                      onChange={x => this.field('order', Number(x.target.value))}
                    >
                      {this.positions(nodes, form).map(([label, order]) => (
                        <option key={label} value={String(order)}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <small className="fine">같은 상위 메뉴 안에서의 순서</small>
                  </label>
                  <label>
                    표시 여부
                    <select
                      aria-label="표시 여부"
                      value={form.visible ? 'SHOW' : 'HIDE'}
                      disabled={disabled || (!!row?.protected && e.kind === 'edit')}
                      onChange={x => this.field('visible', x.target.value === 'SHOW')}
                    >
                      <CodeOptions group="MENU_VISIBILITY" only={['SHOW', 'HIDE']} />
                    </select>
                  </label>
                </FormSection>
              </form>
              {this.state.error && <Feedback kind="error">{this.state.error}</Feedback>}
              {uncertain && <button onClick={() => void this.load()}>최신 메뉴 다시 조회</button>}
              {preview && (
                <Section title="검증 결과 미리보기" caption="설정에 문제가 없습니다. 아직 저장하지 않았습니다.">
                  {this.tree(preview)}
                </Section>
              )}
            </RecordFrame>
          )}
        </div>
        {confirm && (
          <ConfirmDialog
            messages={this.props.messages}
            title={caption + ' 확인'}
            message={`${confirmId} · 메뉴에 보이는 구성만 바뀝니다. 업무 권한은 바뀌지 않습니다.`}
            confirmLabel={confirm.kind === 'delete' ? '삭제' : confirm.kind === 'visibility' ? (confirm.visible ? '복원' : '숨김') : '저장'}
            busy={saving}
            onCancel={() => this.setState({confirm: null})}
            onConfirm={() => void this.apply()}
          />
        )}
      </div>
    );
  }
}
