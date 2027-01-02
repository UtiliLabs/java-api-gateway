import type {ListQuery} from '../../../shared/api/list-query';
import {ExcelToolbar} from '../../../shared/ui/ExcelToolbar';
import * as React from 'react';
import {catalogSearchFields, CatalogCommand, CatalogError, Entry, entryOf, emptyEntry, catalogRows, catalogColumns} from '../model/catalog-contract';
import {MessageId, messageText} from '../../../shared/messages/catalog';
import {RecordsTable} from '../../../shared/ui/tables/RecordsTable';
import {excelUnavailableReason} from '../../../shared/api/excel-port';
import {excelDownloadHelp} from '../../../shared/config/excel-policy';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {CandidateActions} from '../../../shared/ui/forms/CandidateActions';
import {SettingsWorkbook} from '../../configuration-management';
import type {CatalogPageProps as Props, CatalogPageState as State} from '../model/catalog-page-state';
import {CatalogForm} from '../components/CatalogForm';
import {CatalogDetail} from '../components/CatalogDetail';

/** 공통 코드·메시지의 업무 소유자. 표와 상세 골격은 공통 컴포넌트를 재사용한다. */
export class CatalogPage extends React.Component<Props, State> {
  state: State = {
    excelOpen: false,
    snapshot: null,
    selected: null,
    mode: 'list',
    entry: null,
    busy: true,
    error: '',
    notice: '',
    confirm: null,
    uncertain: false,
    validated: false
  };
  private pending = false;
  private alive = false;
  private origin: HTMLElement | null = null;
  private generation = 0;
  private msg = (id: MessageId, params?: Record<string, string>) => messageText(this.props.messages || {}, id, params);
  private error = (e: unknown) =>
    this.msg(
      e instanceof CatalogError
        ? (
            {
              VALIDATION: 'UI.CATALOG_VALIDATION',
              CONFLICT: 'UI.CATALOG_CONFLICT',
              FORBIDDEN: 'UI.CATALOG_FORBIDDEN',
              UNKNOWN: 'UI.CATALOG_UNKNOWN',
              PREPARE_FAILED: 'UI.SAVE_FAILED'
            } as const
          )[e.code]
        : 'UI.CATALOG_UNKNOWN'
    );
  private query?: ListQuery;
  private appliedQuery?: ListQuery;
  private controller?: AbortController;

  /** 서버 목록은 표가 복원한 조회 조건과 페이지 크기로만 요청한다. */
  private search = (query: ListQuery) => {
    this.query = query;
    void this.load();
  };

  componentDidMount() {
    this.alive = true;
    if (!this.props.port.ability) void this.load();
  }
  componentWillUnmount() {
    this.alive = false;
    this.controller?.abort();
    this.generation++;
  }
  private load = async () => {
    const g = ++this.generation;
    this.setState({busy: true, error: ''});
    try {
      this.controller?.abort();
      this.controller = new AbortController();
      this.appliedQuery = undefined;
      const snapshot = await this.props.port.read(this.props.kind, this.query, this.controller.signal);
      if (this.alive && g === this.generation) {
        this.appliedQuery = this.query;
        this.props.onGuard(false, false);
        this.setState(
          {
            snapshot,
            busy: false,
            uncertain: false,
            confirm: null,
            validated: false,
            mode: 'list',
            entry: null,
            selected: null
          },
          () => this.origin?.focus()
        );
      }
    } catch {
      if (this.alive && g === this.generation) {
        this.props.onGuard(false, false);
        this.setState({
          snapshot: null,
          busy: false,
          error: this.msg('UI.CATALOG_LOAD_FAILED'),
          confirm: null,
          mode: 'list',
          entry: null,
          selected: null
        });
      }
    }
  };
  private openWorkbook = (patch: Pick<State, 'excelFile' | 'workbookKind' | 'workbookIds'>) => {
    this.origin = document.activeElement as HTMLElement;
    this.setState({...patch, excelOpen: true});
  };
  private closeExcel = () => {
    this.props.onGuard(false, false);
    this.setState({excelOpen: false, excelFile: null, workbookKind: null}, () => this.origin?.focus());
  };
  private open = (id: string) => {
    this.origin = document.activeElement as HTMLElement;
    this.setState({selected: id, mode: 'detail', error: '', notice: '', confirm: null});
  };
  private close = () =>
    this.props.requestLeave(() => {
      this.props.onGuard(false, false);
      this.setState(
        {mode: 'list', entry: null, selected: null, error: '', confirm: null, validated: false, uncertain: false},
        () => this.origin?.focus()
      );
    });
  private start = (mode: 'create' | 'copy' | 'edit') => {
    const item = this.state.snapshot?.items.find(i => entryOf(i).id === this.state.selected);
    if (
      !this.state.snapshot?.canWrite ||
      (mode === 'edit' ? item?.canEdit === false : this.state.snapshot?.canCreate === false) ||
      (mode !== 'create' && !item) ||
      (mode === 'copy' && item && entryOf(item).variables.length > 0)
    )
      return;
    const old = item ? entryOf(item) : null;
    const entry =
      mode === 'edit' && old
        ? {...old, variables: [...old.variables]}
        : mode === 'copy' && old
          ? {
              ...emptyEntry(this.props.kind),
              group: old.protected ? emptyEntry(this.props.kind).group : old.group,
              name: old.name,
              text: old.text
            }
          : emptyEntry(this.props.kind);
    this.setState({mode, entry, edited: false, error: '', confirm: null, validated: false});
  };
  private change = (patch: Partial<Entry>) => {
    if (!this.state.entry || this.state.busy || this.state.confirm) return;
    this.props.onGuard(true, false);
    this.setState({entry: {...this.state.entry, ...patch}, edited: true, error: '', validated: false});
  };
  private command = (): CatalogCommand => ({
    kind: this.props.kind,
    entry: this.state.entry!,
    version: this.state.snapshot!.version,
    original: this.state.mode === 'edit'
      ? this.state.snapshot?.items.map(entryOf).find(entry => entry.id === this.state.selected) : undefined,
    revision: this.state.snapshot?.items.find(item => entryOf(item).id === this.state.selected)?.revision,
    previousId: this.state.mode === 'edit' ? this.state.selected : null
  });
  private validate = async (confirm = false) => {
    if (this.pending || this.state.busy || this.state.confirm || !this.state.entry || !this.state.snapshot?.canWrite)
      return;
    this.pending = true;
    this.props.onGuard(true, true);
    this.setState({busy: true, error: ''});
    try {
      await this.props.port.validate(this.command());
      if (this.alive) this.setState({busy: false, validated: true, confirm: confirm ? 'save' : null});
    } catch (e) {
      if (this.alive) this.setState({busy: false, error: e instanceof CatalogError && e.detail ? e.detail : this.error(e), validated: false, confirm: null});
    } finally {
      this.pending = false;
      if (this.alive) this.props.onGuard(true, false);
    }
  };
  private execute = async () => {
    const action = this.state.confirm,
      snapshot = this.state.snapshot;
    if (!action || !snapshot || this.pending || this.state.busy) return;
    this.pending = true;
    this.props.onGuard(action === 'save', true);
    this.setState({busy: true, error: ''});
    try {
      const result = await this.props.port.save(this.command());
      if (!this.alive) return;
      this.props.onGuard(false, false);
      this.setState({
        pendingSync: result === 'PENDING',
        notice: this.msg(result === 'UNCHANGED' ? 'UI.CATALOG_UNCHANGED'
          : result === 'APPLIED' ? 'UI.SYNC_APPLIED' : 'UI.SYNC_PENDING'),
        confirm: null
      });
      if (result !== 'UNCHANGED') this.props.onApplied();
      await this.load();
    } catch (e) {
      if (!this.alive) return;
      const uncertain =
        !(e instanceof CatalogError) || e.code === 'UNKNOWN' || e.code === 'CONFLICT' || e.code === 'FORBIDDEN';
      this.props.onGuard(!uncertain && action === 'save', false);
      this.setState({busy: false, error: e instanceof CatalogError && e.detail ? e.detail : this.error(e), confirm: null, uncertain, validated: false});
    } finally {
      this.pending = false;
    }
  };
  render() {
    const s = this.state,
      kind = this.props.kind,
      title = kind === 'code' ? '공통 코드 관리' : '공통 메시지 관리',
      item = s.snapshot?.items.find(i => entryOf(i).id === s.selected),
      detail = item ? entryOf(item) : null,
      // 기본 정보는 지금 운영 중인 값(적용값)을 보인다. 아직 한 번도 적용하지 않은 항목만 저장된 값을 보인다.
      current = item ? item.active || item.candidate : null,
      e = s.entry,
      editing = ['create', 'edit', 'copy'].includes(s.mode),
      noun = kind === 'code' ? '공통 코드' : '공통 메시지',
      modeName = s.mode === 'edit' ? '수정' : s.mode === 'copy' ? '복사등록' : '등록';
    const canWrite = !!s.snapshot?.canWrite;
    const canImport = canWrite && !!s.snapshot?.canImport;
    const canExport = !!s.snapshot?.canExport;
    const canCreate = canWrite && s.snapshot?.canCreate !== false;
    const canEdit = canWrite && item?.canEdit !== false;
    const route = kind === 'code' ? 'common-codes' : 'common-messages';
    const workbook = this.props.workbook?.supports(route) ? this.props.workbook : undefined;
    const rows = s.snapshot ? catalogRows(kind, s.snapshot) : [];
    return (
      <div className="component-group catalog-feature">
        <div hidden={s.mode !== 'list' || s.excelOpen}>
          {/* 화면 제목은 페이지 머리(h1)가 이미 보여 준다. 용도 설명은 [도움말](04 U49)에 둔다(제목 중복·간격 벌어짐 방지). */}
          {s.notice && <Feedback kind={s.pendingSync ? 'warning' : 'success'}>{s.notice}</Feedback>}
          <RecordsTable
            remote={this.props.port.ability && {
              total: s.snapshot?.total ?? 0, ability: this.props.port.ability, onQuery: this.search
            }}
            onSearch={() => void this.load()}
            actions={
              <div className="toolbar-action-group">
                {s.snapshot && !s.busy && (
                  <ExcelToolbar
                    canWrite={canImport}
                    disabledReason={workbook?.available ? undefined : excelUnavailableReason}
                    onFile={file => this.openWorkbook({excelFile: file, workbookKind: null, workbookIds: rows.map(r => r[0])})}
                  />
                )}
                {canCreate && (
                  <button className="primary" onClick={() => this.start('create')}>
                    ＋ 신규 등록
                  </button>
                )}
              </div>
            }
            preferences={this.props.preferences}
            auditFor={r => s.snapshot?.items.find(i => entryOf(i).id === r[0])?.audit}
            messages={this.props.messages}
            columns={catalogColumns}
            rows={rows}
            onExport={!canExport ? undefined : (list, table) => {
              const {port, excel} = this.props;
              if (s.busy || this.pending) return;
              const task = port.exportList
                ? this.appliedQuery && port.exportList(kind, this.appliedQuery, table.columns, this.controller?.signal)
                : excel?.exportList(route, table.columns, list.map(r => r[0]), '', table.values);
              if (!task) return;
              const generation = this.generation;
              this.setState({busy: true, error: '', notice: ''});
              void task.then(r => {
                if (this.alive && generation === this.generation) this.setState({busy: false,
                  notice: `${r.fileName} (${r.count}건)을 내려받았습니다. 목록은 조회용입니다.${canImport && workbook?.available ? ' 변경할 때는 [설정 전체] 양식을 사용하세요.' : ''}`});
              }, (e: Error) => {
                if (this.alive && generation === this.generation) this.setState({busy: false, error: e.message});
              });
            }}
            exportHelp={excelDownloadHelp(route)}
            exportOptions={
              canWrite && workbook
                ? [
                    ...(canExport ? [{label: '설정 전체', help: '항목 전체 · 고쳐서 [엑셀 업로드]', disabledReason: workbook.available ? undefined : excelUnavailableReason, onSelect: (list: readonly (readonly string[])[]) => this.openWorkbook({workbookKind: 'EDIT', excelFile: null, workbookIds: list.map(r => r[0])})}] : []),
                    // 등록 권한이 없으면 신규 양식 선택지는 보이지 않는다(04 U88).
                    ...(canCreate ? [{label: '신규 등록 양식', help: '빈 양식 · 여러 건을 한 번에 등록', disabledReason: workbook.available ? undefined : excelUnavailableReason, onSelect: (list: readonly (readonly string[])[]) => this.openWorkbook({workbookKind: 'NEW', excelFile: null, workbookIds: list.map(r => r[0])})}] : [])
                  ]
                : undefined
            }
            exportDisabled={s.busy ? '작업 중입니다.' : this.props.port.exportList
              ? this.appliedQuery ? undefined : '목록을 먼저 조회하세요.'
              : this.props.excel?.available ? undefined : excelUnavailableReason}
            filters={catalogSearchFields}
            busy={s.busy && s.mode === 'list'}
            error={s.mode === 'list' ? s.error : ''}
            onOpen={r => this.open(r[0])}
          />
        </div>
        {s.excelOpen && workbook && (
          <SettingsWorkbook
            route={route}
            title={title}
            environment={this.props.environment || ''}
            ids={s.workbookIds || []}
            query={this.appliedQuery}
            port={workbook}
            initialFile={s.excelFile}
            initialDownload={s.workbookKind}
            canEdit={canWrite}
            canCreate={canCreate}
            appliesOnSave={!!this.props.port.exportList}
            canImport={canImport}
            canExport={canExport}
            onGuard={this.props.onGuard}
            requestLeave={this.props.requestLeave}
            onClose={this.closeExcel}
            openDeployment={this.props.openDeployment}
            onSaved={() => void this.load()}
          />
        )}{' '}
        {s.mode !== 'list' && (
          <RecordFrame
            label={s.mode === 'detail' ? `${title} 상세` : `${noun} ${modeName}`}
            recordId={s.mode === 'detail' ? s.selected || '' : ''}
            // 상세 제목은 다른 상세와 같이 '이름 · 식별 코드'(04 U83), 등록·수정은 '대상 + 동작'이다.
            title={
              s.mode === 'detail'
                ? current
                  ? `${current.name} · ${current.id}`
                  : s.selected
                : s.mode === 'edit'
                  ? `${noun} 수정 · ${s.selected}`
                  : `${noun} ${modeName}`
            }
            actions={
              s.mode === 'detail' ? (
                <>
                  <button disabled={s.busy} onClick={this.close}>
                    목록으로
                  </button>
                  {canCreate && detail && !detail.variables.length && <button onClick={() => this.start('copy')}>복사등록</button>}
                  {canEdit && detail && (
                    <button className="primary" onClick={() => this.start('edit')}>
                      수정
                    </button>
                  )}
                </>
              ) : (
                <button disabled={s.busy} onClick={this.close}>
                  취소
                </button>
              )
            }
            footer={
              editing && e ? (
                <CandidateActions
                  formId="catalog-form"
                  busy={s.busy}
                  confirm={s.confirm === 'save'}
                  uncertain={s.uncertain}
                  canValidate={!s.busy}
                  canSave={s.mode === 'edit' ? canEdit : canCreate}
                  unchanged={s.mode === 'edit' && !!detail && !s.edited}
                  cancelLabel="취소"
                  validateLabel="검증"
                  saveLabel="저장"
                  confirmTitle={this.msg('UI.SYNC_CONFIRM')}
                  confirmMessage={this.msg('UI.CATALOG_PREVIEW', {name: e.name})}
                  confirmLabel="저장"
                  recovery={
                    <button disabled={s.busy} onClick={() => void this.load()}>
                      최신 내용 조회
                    </button>
                  }
                  onCancel={this.close}
                  onValidate={() => void this.validate()}
                  onContinue={() => this.setState({confirm: null})}
                  onConfirm={() => void this.execute()}
                />
              ) : undefined
            }
          >
            {s.mode === 'detail' && item && current ? (
              <CatalogDetail kind={kind} item={item} current={current} />
            ) : editing && e ? (
              <CatalogForm kind={kind} s={s.mode === 'edit' && item?.canChangeStatus === false && s.snapshot
                ? {...s, snapshot: {...s.snapshot, canChangeStatus: false}} : s} e={e} change={this.change} validate={this.validate} />
            ) : null}
            {s.error && <Feedback kind="error">{s.error}</Feedback>}
            {s.validated && !s.confirm && <Feedback kind="success">{this.msg('UI.CATALOG_PREVIEW', {name: e?.name || ''})}</Feedback>}
            {s.uncertain && !editing && (
              <p>
                <button disabled={s.busy} onClick={() => void this.load()}>
                  최신 내용 조회
                </button>
              </p>
            )}
          </RecordFrame>
        )}
      </div>
    );
  }
}
