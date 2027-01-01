import * as React from 'react';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {Section} from '../../../shared/ui/pages/Section';
import {SectionToolbar} from '../../../shared/ui/pages/SectionToolbar';
import {Row} from '../../../shared/api/ui-port';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {RecordsTable} from '../../../shared/ui/tables/RecordsTable';
import {excelUnavailableReason} from '../../../shared/api/excel-port';
import {excelDownloadHelp} from '../../../shared/config/excel-policy';
import {can, childrenOf, MenuCommand, MenuError, MenuFields, MenuNode, MenuSnapshot, menuAudit, menuColumns, menuSearchFields, menuRows} from '../model/menu-contract';
import type {MenuPageProps as Props, MenuPageState as State} from '../model/menu-page-state';
import {MenuDetail} from '../components/MenuDetail';
import {MenuEditor} from '../components/MenuEditor';

/** 메뉴의 조회·선택·저장·복귀를 조합한다. 상세 조치와 입력 규칙은 전용 컴포넌트에 둔다. */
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
  private setFocus = (heading: HTMLHeadingElement | null) => { this.focusTarget = heading; };
  render() {
    const {
      snapshot: s,
      editor: e,
      selected,
      confirm,
      saving,
      busy,
      uncertain,
      currentPreview,
      group
    } = this.state;
    const nodes = s?.nodes || [];
    const selectedRows = nodes.filter(n => !group || n.parent === group);
    const groups = nodes.filter(n => n.kind === 'group');
    const unplaced = nodes.filter(n => !n.root && n.kind === 'screen' && n.parent === null);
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
          <MenuDetail state={this.state} focus={this.setFocus} load={this.load} disabled={disabled}
            start={this.start} close={this.close} ask={this.ask} />
          <MenuEditor state={this.state} focus={this.setFocus} load={this.load} disabled={disabled}
            cancel={this.cancel} field={this.field} validate={this.validate} tree={this.tree} />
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
