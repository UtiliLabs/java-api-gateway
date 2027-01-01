import {auditColumns, auditValues} from '../../../shared/ui/tables/audit-columns';
import {ExcelToolbar} from '../../../shared/ui/ExcelToolbar';
import type {TablePreferenceContextValue} from '../../../shared/ui/tables/table-preferences';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import * as React from 'react';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {RequiredNote} from '../../../shared/ui/forms/RequiredNote';
import {catalogSearchFields, 
  CatalogKind,
  CatalogPort,
  CatalogSnapshot,
  CatalogCommand,
  CatalogError,
  CatalogItem,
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
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {Section} from '../../../shared/ui/pages/Section';
import {DetailTable} from '../../../shared/ui/pages/DetailTable';
import {FormSection} from '../../../shared/ui/forms/FormParts';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {CandidateActions} from '../../../shared/ui/forms/CandidateActions';
import {SettingsWorkbook} from '../../configuration-management/components/SettingsWorkbook';
import type {SettingsWorkbookPort, WorkbookKind} from '../../../shared/api/settings-workbook-port';
interface Props {
  preferences?: TablePreferenceContextValue;
  /** 설정 전체 엑셀(04 U83). 미연결이면 [엑셀 업로드]·설정 전체 내려받기를 비활성 + 사유로 보인다. */
  workbook?: SettingsWorkbookPort;
  environment?: string;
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
  excelFile?: File | null;
  workbookKind?: WorkbookKind | null;
  workbookIds?: readonly string[];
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
  /** 상세: (변경 중인 내용) → 기본 정보 → 등록 및 수정 정보. [적용]은 저장된 변경이 있을 때만 '변경 중인 내용'에 보인다. */
  private detailView(item: CatalogItem, current: Entry) {
    const s = this.state;
    const textName = this.props.kind === 'message' ? '표시 문구' : '설명';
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
            caption={before ? '적용하기 전까지는 아래의 현재 설정으로 운영합니다.' : '아직 적용하지 않은 새 항목입니다.'}
            action={
              s.snapshot?.canApply ? (
                <button className="primary" disabled={s.busy} onClick={() => this.setState({confirm: 'apply'})}>
                  적용
                </button>
              ) : undefined
            }
          >
            <DetailTable label="변경 중인 내용" columns={['항목', '현재', '변경 후']} rows={changes} empty="현재 값과 같습니다." />
          </Section>
        )}
        <Section title="기본 정보">
          <DetailFields
            fields={[
              ['식별 코드', current.id],
              ['그룹', current.group],
              ['이름', current.name],
              ['사용 여부', {status: current.enabled ? '사용' : '미사용'}],
              ['적용 상태', {status: after ? '변경 저장' : '적용 완료'}],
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
  /** 등록·수정 입력(공통 입력 표). 그룹·식별 코드는 등록할 때만 정한다. */
  private form(e: Entry) {
    const s = this.state;
    const fixed = s.mode === 'edit';
    return (
      <form
        id="catalog-form"
        onSubmit={ev => {
          ev.preventDefault();
          void this.validate(true);
        }}
      >
        <RequiredNote />
        <fieldset disabled={s.busy || !!s.confirm}>
          <FormSection
            title="기본 정보"
            note={`허용 변수: ${e.variables.map(v => '{' + v + '}').join(', ') || '없음'} · 다른 설정이 쓰고 있는 항목은 사용 중지할 수 없습니다.`}
          >
            <label>
              그룹
              <input
                aria-required={!fixed}
                disabled={fixed}
                value={e.group}
                placeholder={this.props.kind === 'code' ? 'BIZ_CATEGORY' : 'CUSTOM'}
                onChange={ev => this.change({group: ev.target.value, id: ''})}
              />
            </label>
            <label>
              식별 코드
              <input
                aria-required={!fixed}
                disabled={fixed}
                value={e.id}
                placeholder="GROUP.CODE"
                onChange={ev => this.change({id: ev.target.value})}
              />
            </label>
            <label>
              이름
              <input aria-required="true" maxLength={80} value={e.name} onChange={ev => this.change({name: ev.target.value})} />
            </label>
            <label>
              사용 여부
              <select
                disabled={e.protected || e.references > 0}
                value={e.enabled ? 'Y' : 'N'}
                onChange={ev => this.change({enabled: ev.target.value === 'Y'})}
              >
                <CodeOptions group="USE_YN" />
              </select>
            </label>
            <label className="wide">
              {this.props.kind === 'message' ? '표시 문구' : '설명'}
              <textarea aria-required="true" maxLength={1000} rows={4} value={e.text} onChange={ev => this.change({text: ev.target.value})} />
            </label>
          </FormSection>
        </fieldset>
      </form>
    );
  }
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
    const route = kind === 'code' ? 'common-codes' : 'common-messages';
    const workbook = this.props.workbook?.supports(route) ? this.props.workbook : undefined;
    const rows = s.snapshot ? catalogRows(kind, s.snapshot) : [];
    return (
      <div className="component-group catalog-feature">
        <div hidden={s.mode !== 'list' || s.excelOpen}>
          {/* 화면 제목은 페이지 머리(h1)가 이미 보여 준다. 용도 설명은 [도움말](04 U49)에 둔다(제목 중복·간격 벌어짐 방지). */}
          {s.notice && <Feedback kind="success">{s.notice}</Feedback>}
          <RecordsTable
            onSearch={() => void this.load()}
            actions={
              <div className="toolbar-action-group">
                {s.snapshot && !s.busy && (
                  <ExcelToolbar
                    canWrite={canWrite}
                    disabledReason={workbook?.available ? undefined : excelUnavailableReason}
                    onFile={file => this.openWorkbook({excelFile: file, workbookKind: null, workbookIds: rows.map(r => r[0])})}
                  />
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
            onExport={(list, table) =>
              // 파일 행 집합 = 지금 검색 결과 전체(목록과 같은 원천).
              void this.props.excel
                ?.exportList(kind === 'code' ? 'common-codes' : 'common-messages', table.columns, list.map(r => r[0]), '', table.values)
                .then(
                  r => this.setState({notice: `${r.fileName} (${r.count}건)을 내려받았습니다. 고친 뒤 [엑셀 업로드]로 올리면 검증한 뒤 변경으로 저장합니다.`, error: ''}),
                  (e: Error) => this.setState({error: e.message})
                )
            }
            exportHelp={excelDownloadHelp(route)}
            exportOptions={
              workbook
                ? [
                    {label: '설정 전체', help: '항목 전체 · 고쳐서 [엑셀 업로드]', disabledReason: workbook.available ? undefined : excelUnavailableReason, onSelect: list => this.openWorkbook({workbookKind: 'EDIT', excelFile: null, workbookIds: list.map(r => r[0])})},
                    // 등록 권한이 없으면 신규 양식 선택지는 보이지 않는다(04 U88).
                    ...(canWrite ? [{label: '신규 등록 양식', help: '빈 양식 · 여러 건을 한 번에 등록', disabledReason: workbook.available ? undefined : excelUnavailableReason, onSelect: (list: readonly (readonly string[])[]) => this.openWorkbook({workbookKind: 'NEW', excelFile: null, workbookIds: list.map(r => r[0])})}] : [])
                  ]
                : undefined
            }
            exportDisabled={this.props.excel?.available ? undefined : excelUnavailableReason}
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
            port={workbook}
            initialFile={s.excelFile}
            initialDownload={s.workbookKind}
            canEdit={canWrite}
            canImport={canWrite}
            canExport
            onGuard={this.props.onGuard}
            requestLeave={this.props.requestLeave}
            onClose={this.closeExcel}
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
                  {canWrite && detail && !detail.variables.length && <button onClick={() => this.start('copy')}>복사등록</button>}
                  {canWrite && detail && (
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
                  canSave={canWrite}
                  cancelLabel="취소"
                  validateLabel="검증"
                  saveLabel="저장"
                  confirmTitle={this.msg(
                    item?.candidate && sameEntry(item.active, e) ? 'UI.CATALOG_RESTORE_CONFIRM' : 'UI.CATALOG_CANDIDATE_CONFIRM'
                  )}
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
            {s.mode === 'detail' && item && current ? this.detailView(item, current) : editing && e ? this.form(e) : null}
            {s.error && <Feedback kind="error">{s.error}</Feedback>}
            {s.validated && !s.confirm && <Feedback kind="success">{this.msg('UI.CATALOG_VALIDATED')}</Feedback>}
            {s.uncertain && !editing && (
              <p>
                <button disabled={s.busy} onClick={() => void this.load()}>
                  최신 내용 조회
                </button>
              </p>
            )}
            {s.confirm === 'apply' && (
              <ConfirmDialog
                title={this.msg('UI.CATALOG_APPLY_CONFIRM')}
                message={`${s.selected || ''} · ${this.msg('UI.CATALOG_APPLY_GUIDE')}`}
                confirmLabel="적용"
                busy={s.busy}
                confirmDisabled={!s.snapshot?.canApply}
                onCancel={() => this.setState({confirm: null})}
                onConfirm={() => void this.execute()}
              />
            )}
          </RecordFrame>
        )}
      </div>
    );
  }
}
