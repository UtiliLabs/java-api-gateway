import {auditColumns, auditValues} from '../../../shared/ui/tables/audit-columns';
import {ExcelToolbar} from '../../../shared/ui/ExcelToolbar';
import type {TablePreferenceContextValue} from '../../../shared/ui/tables/table-preferences';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import * as React from 'react';
import {RequiredNote} from '../../../shared/ui/forms/RequiredNote';
import {catalogSearchFields, 
  CatalogKind,
  CatalogPort,
  CatalogSnapshot,
  CatalogCommand,
  CatalogError,
  Entry,
  entryOf,
  emptyEntry,
  sameEntry,
  catalogRows,
  catalogColumns
} from '../model/catalog-contract';
import {MessageMap, MessageId, messageText} from '../../../shared/messages/catalog';
import {RecordsTable} from '../../../shared/ui/tables/RecordsTable';
import {excelUnavailableReason, type ExcelPort} from '../../../shared/api/excel-port';
import {excelDownloadHelp} from '../../../shared/config/excel-policy';
import {RecordHeader} from '../../../shared/ui/pages/RecordHeader';
import {SectionToolbar} from '../../../shared/ui/pages/SectionToolbar';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {SyncSummary} from '../../../shared/ui/feedback/SyncSummary';
import {CandidateActions} from '../../../shared/ui/forms/CandidateActions';
import type {ReviewExcelProps} from '../../../app/App';
interface Props {
  preferences?: TablePreferenceContextValue;
  ReviewExcel?: React.ComponentType<ReviewExcelProps>;
  messages?: MessageMap;
  kind: CatalogKind;
  port: CatalogPort;
  /** 목록 엑셀 다운로드. 내려받은 파일이 [엑셀 업로드] 양식이다(02 UI-48). */
  excel?: ExcelPort;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (run: () => void) => void;
  onApplied: () => void;
}
interface State {
  excelFile?: string;
  excelOpen: boolean;
  snapshot: CatalogSnapshot | null;
  selected: string | null;
  mode: 'list' | 'detail' | 'create' | 'edit' | 'copy';
  entry: Entry | null;
  busy: boolean;
  error: string;
  notice: string;
  confirm: 'save' | 'apply' | null;
  uncertain: boolean;
  validated: boolean;
}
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
              PREPARE_FAILED: 'UI.SYNC_PREPARE_FAILED'
            } as const
          )[e.code]
        : 'UI.CATALOG_UNKNOWN'
    );
  componentDidMount() {
    this.alive = true;
    void this.load();
  }
  componentWillUnmount() {
    this.alive = false;
    this.generation++;
  }
  private load = async () => {
    const g = ++this.generation;
    this.setState({busy: true, error: ''});
    try {
      const snapshot = await this.props.port.read(this.props.kind);
      if (this.alive && g === this.generation) {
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
  private openExcel = () => {
    this.origin = document.activeElement as HTMLElement;
    this.setState({excelOpen: true});
  };
  private closeExcel = () => {
    this.props.onGuard(false, false);
    this.setState({excelOpen: false}, () => this.origin?.focus());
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
    this.setState({mode, entry, error: '', confirm: null, validated: false});
  };
  private change = (patch: Partial<Entry>) => {
    if (!this.state.entry || this.state.busy || this.state.confirm) return;
    this.props.onGuard(true, false);
    this.setState({entry: {...this.state.entry, ...patch}, error: '', validated: false});
  };
  private command = (): CatalogCommand => ({
    kind: this.props.kind,
    entry: this.state.entry!,
    version: this.state.snapshot!.version,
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
      if (this.alive) this.setState({busy: false, error: this.error(e), validated: false, confirm: null});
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
      const result =
        action === 'save'
          ? await this.props.port.save(this.command())
          : await this.props.port.apply(this.props.kind, this.state.selected!, snapshot.version);
      if (!this.alive) return;
      this.props.onGuard(false, false);
      this.setState({
        notice: this.msg(
          action === 'apply'
            ? 'UI.CATALOG_APPLIED'
            : result === 'UNCHANGED'
              ? 'UI.CATALOG_UNCHANGED'
              : result === 'CANDIDATE_CLEARED'
                ? 'UI.CATALOG_CLEARED'
                : 'UI.CATALOG_SAVED'
        ),
        confirm: null
      });
      if (action === 'apply') this.props.onApplied();
      await this.load();
    } catch (e) {
      if (!this.alive) return;
      const uncertain =
        !(e instanceof CatalogError) || e.code === 'UNKNOWN' || e.code === 'CONFLICT' || e.code === 'FORBIDDEN';
      this.props.onGuard(!uncertain && action === 'save', false);
      this.setState({busy: false, error: this.error(e), confirm: null, uncertain, validated: false});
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
      e = s.entry,
      editing = ['create', 'edit', 'copy'].includes(s.mode);
    const canWrite = !!s.snapshot?.canWrite;
    const ReviewExcel = this.props.ReviewExcel;
    const rows = s.snapshot ? catalogRows(kind, s.snapshot) : [];
    return (
      <div className="component-group catalog-feature">
        <div hidden={s.mode !== 'list' || s.excelOpen}>
          <SectionToolbar
            title={title}
            description={
              kind === 'code'
                ? '업무 분류 및 고정 코드의 표시 정보를 관리합니다.'
                : 'Gateway·관리 API·CLI·관리자 UI의 공통 메시지를 코드별로 관리합니다.'
            }
          />
          {s.notice && <Feedback kind="success">{s.notice}</Feedback>}
          {s.excelFile && (
            <Feedback kind="warning">
              선택 파일: {s.excelFile} · 엑셀 검증 서버에 연결되지 않아 반영하지 않았습니다. 저장된 내용은 없습니다.{' '}
              <button onClick={() => this.setState({excelFile: undefined})}>닫기</button>
            </Feedback>
          )}
          <RecordsTable
            onSearch={() => void this.load()}
            actions={
              <div className="toolbar-action-group">
                {s.snapshot && !s.busy && (
                  <ExcelToolbar
                    canWrite={canWrite}
                    disabledReason={ReviewExcel ? undefined : excelUnavailableReason}
                    onFile={file => {
                      this.setState({excelFile: file.name});
                    }}
                  />
                )}
                {ReviewExcel && new URLSearchParams(window.location.search).get('qa') === '1' && (
                  <button onClick={this.openExcel}>Excel 계약 검토 (QA)</button>
                )}
                {canWrite && (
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
            onExport={list =>
              void this.props.excel
                ?.exportList(kind === 'code' ? 'common-codes' : 'common-messages', catalogColumns, list.map(r => r[0]), '')
                .then(
                  r => this.setState({notice: `${r.fileName} (${r.count}건)을 내려받았습니다. 고친 뒤 [엑셀 업로드]로 올리면 변경 후보로 검증합니다.`, error: ''}),
                  (e: Error) => this.setState({error: e.message})
                )
            }
            exportHelp={excelDownloadHelp(kind === 'code' ? 'common-codes' : 'common-messages')}
            exportDisabled={this.props.excel?.available ? undefined : excelUnavailableReason}
            filters={catalogSearchFields}
            busy={s.busy && s.mode === 'list'}
            error={s.mode === 'list' ? s.error : ''}
            onOpen={r => this.open(r[0])}
          />
        </div>
        {s.excelOpen && ReviewExcel && (
          <ReviewExcel
            id={kind === 'code' ? 'common-codes' : 'common-messages'}
            onGuard={this.props.onGuard}
            requestLeave={this.props.requestLeave}
            onClose={this.closeExcel}
          />
        )}{' '}
        {s.mode !== 'list' && (
          <section className="panel record-page">
            <RecordHeader
              title={`${title} ${s.mode === 'detail' ? '상세' : s.mode === 'edit' ? '수정' : s.mode === 'copy' ? '복사등록' : '신규 등록'}`}
              eyebrow={s.mode === 'detail' ? '상세' : s.mode === 'edit' ? '수정' : s.mode === 'copy' ? '복사등록' : '신규 등록'}
              actions={
                <button disabled={s.busy} onClick={this.close}>
                  목록으로
                </button>
              }
            />
            <div className="record-body">
              {s.mode === 'detail' && detail && item ? (
                <div className="catalog-group">
                  <DetailFields
                    fields={catalogColumns.map(
                      (c, i) => [c, catalogRows(kind, {...s.snapshot!, items: [item]})[0][i]] as const
                    )}
                  />
                  <section className="record-audit">
                    <h3>등록 및 수정 정보</h3>
                    <DetailFields fields={auditColumns.map((c, i) => [c, auditValues(item.audit)[i]] as const)} />
                  </section>
                  <section className="catalog-comparison">
                    <h3>현재 적용값 / 변경 후보</h3>
                    <div className="form-grid">
                      {[
                        {label: '현재 적용값', entry: item.active, empty: '아직 적용된 값이 없습니다.'},
                        {label: '변경 후보', entry: item.candidate, empty: '저장된 변경 후보가 없습니다.'}
                      ].map(side => (
                        <section key={side.label} className="catalog-comparison-side" aria-label={side.label}>
                          <h4>{side.label}</h4>
                          {side.entry ? (
                            <DetailFields
                              fields={[
                                ['이름', side.entry.name],
                                ['사용 여부', side.entry.enabled ? '사용' : '미사용'],
                                [kind === 'message' ? '표시 문구' : '설명', side.entry.text]
                              ]}
                            />
                          ) : (
                            <p className="muted">{side.empty}</p>
                          )}
                        </section>
                      ))}
                    </div>
                    <SyncSummary
                      messages={this.props.messages}
                      generation={s.snapshot!.generation}
                      candidate={!!item.candidate}
                    />
                    <p className="muted">
                      {detail.protected ? '시스템 보호 코드 · 의미와 식별자는 변경할 수 없습니다.' : '사용자 정의 항목'}{' '}
                      · 허용 변수: {detail.variables.join(', ') || '없음'} · 변경 버전 {item.revision}
                    </p>
                  </section>
                </div>
              ) : editing && e ? (
                <form
                  id="catalog-form"
                  onSubmit={ev => {
                    ev.preventDefault();
                    void this.validate(true);
                  }}
                >
                  <RequiredNote />
                  <div className="form-grid">
                    <label>
                      그룹
                      <input
                        required
                        disabled={s.mode === 'edit' || s.busy || !!s.confirm}
                        value={e.group}
                        placeholder={kind === 'code' ? 'BIZ_CATEGORY' : 'CUSTOM'}
                        onChange={ev => this.change({group: ev.target.value, id: ''})}
                      />
                    </label>
                    <label>
                      식별 코드
                      <input
                        required
                        disabled={s.mode === 'edit' || s.busy || !!s.confirm}
                        value={e.id}
                        placeholder="GROUP.CODE"
                        onChange={ev => this.change({id: ev.target.value})}
                      />
                    </label>
                    <label>
                      이름
                      <input
                        required
                        maxLength={80}
                        disabled={s.busy || !!s.confirm}
                        value={e.name}
                        onChange={ev => this.change({name: ev.target.value})}
                      />
                    </label>
                    <label>
                      사용 여부
                      <select
                        disabled={e.protected || e.references > 0 || s.busy || !!s.confirm}
                        value={e.enabled ? '사용' : '미사용'}
                        onChange={ev => this.change({enabled: ev.target.value === '사용'})}
                      >
                        <option>사용</option>
                        <option>미사용</option>
                      </select>
                    </label>
                    <label className="catalog-wide">
                      {kind === 'message' ? '표시 문구' : '설명'}
                      <textarea
                        required
                        maxLength={1000}
                        rows={4}
                        disabled={s.busy || !!s.confirm}
                        value={e.text}
                        onChange={ev => this.change({text: ev.target.value})}
                      />
                    </label>
                  </div>
                  <p className="muted">
                    허용 변수: {e.variables.map(v => '{' + v + '}').join(', ') || '없음'} · 참조 중인 항목은 사용 중지할
                    수 없습니다.
                  </p>
                  {kind === 'message' && (
                    <section className="catalog-comparison">
                      <h3>문구 미리보기</h3>
                      <p>{e.text || '—'}</p>
                    </section>
                  )}
                </form>
              ) : null}
              {s.error && <Feedback kind="error">{s.error}</Feedback>}
              {s.validated && !s.confirm && <Feedback kind="success">{this.msg('UI.CATALOG_VALIDATED')}</Feedback>}
              {s.uncertain ? (
                <button disabled={s.busy} onClick={() => void this.load()}>
                  다시 조회
                </button>
              ) : s.confirm === 'apply' ? (
                <ConfirmDialog
                  title={this.msg('UI.CATALOG_APPLY_CONFIRM')}
                  message={`${this.state.selected || ''} · ${this.msg('UI.CATALOG_APPLY_GUIDE')}`}
                  confirmLabel="확인 · 적용"
                  busy={s.busy}
                  confirmDisabled={!s.snapshot?.canApply}
                  onCancel={() => this.setState({confirm: null})}
                  onConfirm={() => void this.execute()}
                />
              ) : null}
            </div>
            <footer className="record-footer">
              {s.uncertain ? null : editing ? (
                <CandidateActions
                  formId="catalog-form"
                  busy={s.busy}
                  confirm={s.confirm === 'save'}
                  uncertain={false}
                  canValidate={!s.busy}
                  canSave={canWrite}
                  cancelLabel="취소"
                  validateLabel="검증"
                  saveLabel="저장 확인"
                  confirmTitle={this.msg(
                    item?.candidate && e && sameEntry(item.active, e)
                      ? 'UI.CATALOG_RESTORE_CONFIRM'
                      : 'UI.CATALOG_CANDIDATE_CONFIRM'
                  )}
                  confirmMessage={this.msg('UI.CATALOG_PREVIEW', {name: e?.name || ''})}
                  confirmLabel="확인 · 저장"
                  recovery={null}
                  onCancel={this.close}
                  onValidate={() => void this.validate()}
                  onContinue={() => this.setState({confirm: null})}
                  onConfirm={() => void this.execute()}
                />
              ) : (
                <div className="record-actions">
                  {canWrite && (
                    <span className="record-actions">
                      {detail && !detail.variables.length && (
                        <button onClick={() => this.start('copy')}>복사등록</button>
                      )}
                      <button onClick={() => this.start('edit')}>수정</button>
                    </span>
                  )}
                  {item?.candidate && s.snapshot?.canApply && (
                    <button className="primary" onClick={() => this.setState({confirm: 'apply'})}>
                      동기화
                    </button>
                  )}
                </div>
              )}
            </footer>
          </section>
        )}
      </div>
    );
  }
}
