import * as React from 'react';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {TablePagination} from '../../../shared/ui/tables/TablePagination';
import {defaultPageSize} from '../../../shared/ui/tables/table-preferences';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {Section} from '../../../shared/ui/pages/Section';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {DetailTable} from '../../../shared/ui/pages/DetailTable';
import type {
  SettingsWorkbookPort,
  WorkbookChange,
  WorkbookKind,
  WorkbookLayout,
  WorkbookResult,
  WorkbookValidation
} from '../../../shared/api/settings-workbook-port';

const actionLabel: Record<WorkbookChange['action'], string> = {CREATE: '신규', UPDATE: '수정', UNCHANGED: '변경 없음'};

interface Props {
  /** 서버 페이지 목록의 경우 마지막으로 조회에 성공한 조건을 그대로 전달한다. */
  query?: import('../../../shared/api/list-query').ListQuery;
  route: string;
  /** 메뉴 표시 이름(02 표시 이름 그대로). */
  title: string;
  environment: string;
  /** 목록 검색 결과 전체의 식별자(설정 전체 내려받기 대상). */
  ids: readonly string[];
  port: SettingsWorkbookPort;
  /** 목록 [엑셀 업로드]에서 이미 고른 파일. 다시 고르게 하지 않고 바로 검증한다. */
  initialFile?: File | null;
  /** 목록 [엑셀 다운로드 ▾]에서 고른 내려받기. 작업창을 열면서 바로 내려받는다. */
  initialDownload?: WorkbookKind | null;
  /**
   * 행위 권한(04 U52·U88). 권한이 없는 단계·버튼은 보이지 않는다. 목록의 [엑셀 업로드]·[엑셀 다운로드 ▾]와 같은 판정을 쓰고,
   * 서버가 내려받기·검증·저장 직전에 다시 판정한다.
   * - canEdit: 등록·수정(없으면 신규 양식 받기·올리기·저장이 없다)
   * - canImport: 엑셀 업로드(없으면 파일 선택·검증·저장이 없다)
   * - canExport: 기존 설정 내려받기(빈 양식은 등록 권한으로 판정)
   */
  canEdit: boolean;
  /** 대상별 수정만 위임받은 사용자는 신규 등록 양식을 숨긴다. */
  canCreate?: boolean;
  canImport: boolean;
  canExport: boolean;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (action: () => void) => void;
  onClose: () => void;
  onSaved?: (ids: readonly string[]) => void;
  /** 서버가 접수한 식별자로만 상세를 연다. 조회 권한이 없으면 경로를 받지 않는다. */
  openDeployment?: (id:string)=>void;
  openApproval?: (id:string)=>void;
}
interface State {
  layout: WorkbookLayout | null;
  busy: '' | 'download' | 'validate' | 'save' | 'query';
  error: string;
  notice: string;
  file: File | null;
  validation: WorkbookValidation | null;
  open: string | null;
  showUnchanged: boolean;
  confirm: boolean;
  immediate: boolean;
  page: number;
  requestId: string | null;
  result: WorkbookResult | null;
  /** 파일 공통 변경 사유(1~500자). 모든 변경 후보와 감사 이력에 남는다. */
  reason: string;
}

/**
 * 설정 전체 엑셀 작업창(02 UI-48 · 04 U83). 양식 받기 → 파일 올리기 → 서버 검증 결과 → 변경 미리보기 → 변경 후보 저장.
 * 수백·수천 건 대량 등록·수정의 기본 경로다. 화면은 파일을 해석·검증하지 않고 포트(서버)의 결과만 보인다.
 * 저장은 전건 또는 전건 미저장이며, 응답이 유실되면 같은 요청의 결과만 조회한다(다시 저장하지 않음).
 */
export class SettingsWorkbook extends React.Component<Props, State> {
  state: State = {
    layout: null,
    busy: '',
    error: '',
    notice: '',
    file: this.props.initialFile || null,
    validation: null,
    open: null,
    showUnchanged: false,
    confirm: false,
    immediate: false,
    page: 1,
    requestId: null,
    result: null,
    reason: ''
  };
  private alive = false;
  private fileInput: HTMLInputElement | null = null;
  componentDidMount() {
    this.alive = true;
    const p = this.props;
    if (p.port.available)
      p.port
        .layout(p.route)
        .then(layout => this.alive && this.setState({layout}))
        .catch(e => this.alive && this.setState({error: this.message(e)}));
    // 권한이 없으면 넘겨받은 파일·내려받기도 실행하지 않는다(목록 버튼과 같은 판정).
    if (this.state.file && p.canImport && p.canEdit) void this.validate(this.state.file);
    if (p.initialDownload && this.permitted(p.initialDownload)) void this.download(p.initialDownload);
  }
  componentWillUnmount() {
    this.alive = false;
    this.props.onGuard(false, false);
  }
  private message = (e: unknown) => (e instanceof Error ? e.message : '처리 중 오류가 발생했습니다.');
  private unknown = () => this.state.result?.state === 'UNKNOWN';
  private permitted = (kind:WorkbookKind) => this.props.canEdit && (kind==='NEW' ? this.props.canCreate!==false : this.props.canExport);
  private download = async (kind: WorkbookKind) => {
    const p = this.props;
    if (!this.permitted(kind) || !p.port.available || this.state.busy) return;
    this.setState({busy: 'download', error: '', notice: ''});
    try {
      const r = await p.port.download(p.route, p.environment, kind, kind === 'EDIT' ? p.ids : [], p.query);
      if (this.alive)
        this.setState({
          notice:
            kind === 'EDIT'
              ? `${r.fileName} · 설정 ${r.count.toLocaleString()}건(상세·1:N 전체)을 내려받았습니다. ${p.canImport ? '고친 뒤 아래에서 올리세요.' : '업로드는 별도 권한이 필요합니다.'}`
              : `${r.fileName} · 신규 등록 양식을 내려받았습니다. ${p.canImport ? 'DATA 시트 3행부터 적어 올리세요.' : '업로드는 별도 권한이 필요합니다.'}`
        });
    } catch (e) {
      if (this.alive) this.setState({error: this.message(e)});
    } finally {
      if (this.alive) this.setState({busy: ''});
    }
  };
  private validate = async (file: File) => {
    const p = this.props;
    if (!p.port.available) return;
    this.setState({busy: 'validate', error: '', notice: '', validation: null, result: null, requestId: null, open: null, immediate: false, page: 1});
    p.onGuard(true, false);
    try {
      const v = await p.port.validate(p.route, p.environment, file);
      if (this.alive) this.setState({validation: v});
    } catch (e) {
      if (this.alive) this.setState({error: this.message(e)});
    } finally {
      if (this.alive) this.setState({busy: ''});
    }
  };
  private pick = (file: File | null) => {
    // 파일을 바꾸면 이전 검증은 무효다(02 UI-48-02).
    this.setState({file, validation: null, result: null, requestId: null});
    if (file) void this.validate(file);
    else this.props.onGuard(false, false);
  };
  private handle = (r: WorkbookResult) => {
    if (!this.alive) return;
    const p = this.props;
    this.setState({result: r, busy: ''});
    if (r.state === 'UNKNOWN') p.onGuard(true, false);
    else if (r.state === 'SAVED') {
      p.onGuard(false, false);
      p.onSaved?.(r.candidateIds);
    } else p.onGuard(r.state !== 'NO_CHANGE', false);
  };
  private save = async () => {
    const s = this.state,
      p = this.props;
    if (!s.validation || s.validation.issues.length || s.busy || this.unknown() || !this.reasonOk()) return;
    const requestId = crypto.randomUUID();
    this.setState({confirm: false, busy: 'save', requestId});
    p.onGuard(true, true);
    try {
      this.handle(await p.port.save(p.route, p.environment, s.validation.validationId, requestId, s.reason.trim(), s.file, s.immediate));
    } catch {
      this.handle({state: 'UNKNOWN'});
    }
  };
  private reasonOk = () => {
    const r = this.state.reason.trim();
    return r.length >= 1 && r.length <= 500;
  };
  private query = async () => {
    const s = this.state,
      p = this.props;
    if (!s.requestId || s.busy) return;
    this.setState({busy: 'query'});
    try {
      this.handle(await p.port.result(p.route, p.environment, s.requestId));
    } catch {
      this.handle({state: 'UNKNOWN'});
    }
  };
  private resultView() {
    const r = this.state.result;
    if (!r) return null;
    if (r.state === 'SAVED')
      return (
        <Feedback kind="success">
          {r.message} {r.candidateIds.length > 0 && '대상'} {r.candidateIds.slice(0, 5).join(', ')}
          {r.candidateIds.length > 5 ? ` 외 ${r.candidateIds.length - 5}건` : ''}
          {r.approval && <p>신청 ID {r.approval} {this.props.openApproval &&
            <button type="button" onClick={()=>this.props.openApproval?.(r.approval!)}>신청 내역 보기</button>}</p>}
          {r.deployment && <p>적용 ID {r.deployment} {this.props.openDeployment &&
            <button type="button" onClick={()=>this.props.openDeployment?.(r.deployment!)}>적용 결과 보기</button>}</p>}
        </Feedback>
      );
    if (r.state === 'NO_CHANGE') return <Feedback kind="success">바뀐 내용이 없어 저장하지 않았습니다. 새 버전도 만들지 않았습니다.</Feedback>;
    if (r.state === 'UNKNOWN')
      return (
        <Feedback kind="warning">
          저장 결과를 확인하지 못했습니다. 다시 저장하지 말고 [저장 결과 조회]로 확인하세요. 창을 닫을 경우 작업 이력에서 요청 ID로 확인하세요. 요청 ID {this.state.requestId}
        </Feedback>
      );
    const next =
      r.reason === 'CONFLICT'
        ? (this.props.route==='service-controls'?' 편집 저장 자료를 다시 받아 고친 뒤 올리세요.':' [설정 전체 내려받기]로 최신 설정을 다시 받아 고친 뒤 올리세요.')
        : r.reason === 'VALIDATION'
          ? ' 파일을 고쳐 다시 올리세요.'
          : r.reason === 'SAVE'
            ? ' 같은 파일로 다시 저장할 수 있습니다.'
            : '';
    return (
      <Feedback kind="error">
        {r.error}
        {next}
      </Feedback>
    );
  }
  private changeRow(c: WorkbookChange) {
    const open = this.state.open === c.id;
    const detail = c.fields.length > 0;
    return (
      <React.Fragment key={c.id}>
        <tr>
          <td>
            <span className={'status ' + (c.action === 'CREATE' ? 'good' : c.action === 'UPDATE' ? 'warning' : 'neutral')}>{actionLabel[c.action]}</span>
          </td>
          <td>{c.id}</td>
          <td>{c.name}</td>
          <td>
            {c.action === 'CREATE'
              ? '새로 등록'
              : c.fields.filter(f => f.sheet === 'DATA').length
                ? c.fields
                    .filter(f => f.sheet === 'DATA')
                    .map(f => f.column)
                    .slice(0, 3)
                    .join(', ') + (c.fields.filter(f => f.sheet === 'DATA').length > 3 ? ' …' : '')
                : '—'}
          </td>
          <td>{c.children.map(x => `${x.sheet} ${[x.add && `추가 ${x.add}`, x.update && `수정 ${x.update}`, x.remove && `삭제 ${x.remove}`].filter(Boolean).join('·')}`).join(' / ') || '—'}</td>
          <td>{c.impact.length ? c.impact.join(' / ') : '—'}</td>
          <td>
            {detail && (
              <button type="button" className="text-link" aria-expanded={open} onClick={() => this.setState({open: open ? null : c.id})}>
                {open ? '접기' : `변경 ${c.fields.length}건 보기`}
              </button>
            )}
          </td>
        </tr>
        {open && (
          <tr className="workbook-diff">
            <td colSpan={7}>
              <table>
                <thead>
                  <tr>
                    <th>시트</th>
                    <th>행 키</th>
                    <th>항목</th>
                    <th>변경 전</th>
                    <th>변경 후</th>
                  </tr>
                </thead>
                <tbody>
                  {c.fields.map((f, i) => (
                    <tr key={i}>
                      <td>{f.sheet}</td>
                      <td>{f.rowKey}</td>
                      <td>{f.column}</td>
                      <td className="diff-before">{f.before || '(빈 값)'}</td>
                      <td className="diff-after">{f.after || '(빈 값)'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </td>
          </tr>
        )}
      </React.Fragment>
    );
  }
  render() {
    const s = this.state,
      p = this.props,
      v = s.validation,
      unknown = this.unknown(),
      locked = !!s.busy || unknown;
    const issues = v?.issues || [];
    const changes = (v?.changes || []).filter(c => s.showUnchanged || c.action !== 'UNCHANGED');
    const saveable = !!v && !issues.length && v.summary.create + v.summary.update > 0 && s.result?.state !== 'SAVED';
    // 권한이 없는 단계는 보이지 않으므로(04 U88) 단계 번호를 보이는 단계 기준으로 다시 센다.
    const upload = p.canImport && p.canEdit;
    const download=this.permitted('NEW') || this.permitted('EDIT');
    const step = (n: number) => (download ? n : n - 1);
    return (
      <RecordFrame
        label={`${p.title} 엑셀 등록·수정`}
        title={`${p.title} 엑셀 등록·수정`}
        actions={
          <button disabled={!!s.busy} title={unknown ? '요청 ID를 기록한 후 작업 이력에서 저장 결과를 확인하세요.' : undefined} onClick={() => p.requestLeave(p.onClose)}>
            목록으로
          </button>
        }
      >
        <div className="workbook-steps">
          {!p.port.available && <Feedback kind="warning">엑셀 서버에 연결되지 않아 사용할 수 없습니다.</Feedback>}
          {download && (
          <Section title="1. 양식 받기" caption="고치거나 등록할 때는 이 양식을 씁니다. 목록 내려받기 파일은 올릴 수 없습니다.">
            <div className="workbook-actions">
              {this.permitted('EDIT') && <button
                disabled={locked || !p.port.available || (!p.ids.length && !s.layout?.editScope) || !!p.port.editUnavailable(p.route)}
                title={p.port.editUnavailable(p.route) || (!p.ids.length && !s.layout?.editScope ? '목록 검색 결과가 없습니다.' : undefined)}
                onClick={() => void this.download('EDIT')}
              >
                {p.route==='service-controls'?'편집 저장 자료':'설정 전체'} 내려받기 ({p.route==='service-controls'?'검색된 편집 저장 건':s.layout?.editScope || (p.query ? '수정 가능한 검색 결과 전체' : p.ids.length.toLocaleString() + '건')})
              </button>}
              {this.permitted('NEW') && (
                <button disabled={locked || !p.port.available} onClick={() => void this.download('NEW')}>
                  신규 등록 양식 내려받기
                </button>
              )}
            </div>
            {s.layout && (
              <details className="workbook-layout">
                <summary>양식 구성 · 시트 {s.layout.sheets.length + 2}개(META·GUIDE 포함) · 양식 버전 {s.layout.formVersion}</summary>
                <table>
                  <thead>
                    <tr>
                      <th>시트</th>
                      <th>담는 내용</th>
                      <th>행 키</th>
                      <th>신규 열 수</th>
                      <th>수정 열 수</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.layout.sheets.map(x => (
                      <tr key={x.name}>
                        <td>
                          {x.name}{x.title!==x.name && ' · '+x.title}
                        </td>
                        <td>{x.purpose}</td>
                        <td>{x.key}</td>
                        <td>{x.newColumns??'—'}</td>
                        <td>{x.columns}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="muted">양식에서 제외되는 항목 · {s.layout.excluded.join(' · ')}</p>
              </details>
            )}
          </Section>
          )}
          {upload && (
          <Section title={`${step(2)}. 파일 올리기`}>
            <div className="workbook-actions">
              <button disabled={locked || !p.port.available} onClick={() => this.fileInput?.click()}
              >
                {s.file ? '다른 파일 선택' : '파일 선택'}
              </button>
              <input
                ref={el => {
                  this.fileInput = el;
                }}
                hidden
                type="file"
                accept=".xlsx"
                aria-label="설정 엑셀 파일 선택"
                onChange={e => {
                  const file = e.target.files?.[0] || null;
                  e.target.value = '';
                  this.pick(file);
                }}
              />
              {s.file && (
                <span className="workbook-file">
                  {s.file.name} · {(s.file.size / 1024).toFixed(1)}KB
                </span>
              )}
              {s.file && (
                <button disabled={locked} onClick={() => void this.validate(s.file!)}>
                  다시 검증
                </button>
              )}
            </div>
            {s.busy === 'validate' && <p className="muted">파일을 검증하는 중입니다…</p>}
          </Section>
          )}
          {s.notice && <Feedback kind="success">{s.notice}</Feedback>}
          {s.error && <Feedback kind="error">{s.error}</Feedback>}
          {v && (
            <div aria-live="polite">
            <Section title={`${step(3)}. 검증 결과`}>
              <DetailFields
                fields={[
                  ['양식 종류', v.kind === 'NEW' ? '신규 등록 양식' : p.route==='service-controls'?'편집 저장 자료(수정) 양식':'설정 전체(수정) 양식'],
                  ['적용 환경', v.environment],
                  ['신규', `${v.summary.create}건`],
                  ['수정', `${v.summary.update}건`],
                  ['변경 없음', `${v.summary.unchanged}건`],
                  ['오류', {status: `${issues.length}건`, tone: issues.length ? 'danger' : 'good'}]
                ]}
              />
              {issues.length > 0 ? (
                <>
                  <Feedback kind="error">오류가 있어 하나도 저장하지 않았습니다. 아래 위치를 고쳐 다시 올리세요.</Feedback>
                  <DetailTable
                    label="검증 오류"
                    columns={['시트', '행', '열', '원인', '해결 방법']}
                    rows={issues.map(i => [i.sheet, i.row ? String(i.row) : '—', i.column || '—', i.cause, i.fix])}
                  />
                  <div className="workbook-actions">
                    <button onClick={() => void p.port.downloadIssues(p.route, v.validationId, s.file).catch(e => this.setState({error: this.message(e)}))}>오류 목록 내려받기</button>
                  </div>
                </>
              ) : (
                <>
                  <p className="section-note">아직 저장하지 않았습니다. 행을 펼치면 항목별 변경 전·후를 봅니다.</p>
                  {v.summary.unchanged > 0 && (
                    <label className="inline-check">
                      <input type="checkbox" checked={s.showUnchanged} onChange={e => this.setState({showUnchanged: e.target.checked, page: 1, open: null})} /> 변경 없음 {v.summary.unchanged}건도 보기
                    </label>
                  )}
                  <div className="table-wrap">
                    <table className="workbook-changes">
                      <thead>
                        <tr>
                          <th>동작</th>
                          <th>ID</th>
                          <th>이름</th>
                          <th>바뀐 항목</th>
                          <th>하위 설정</th>
                          <th>영향</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>{changes.slice((s.page-1)*defaultPageSize, s.page*defaultPageSize).map(c => this.changeRow(c))}</tbody>
                    </table>
                  </div>
                  {changes.length > defaultPageSize && <TablePagination page={s.page} size={defaultPageSize}
                    pages={Math.ceil(changes.length/defaultPageSize)} total={changes.length}
                    onChange={page => this.setState({page,open:null})} />}
                </>
              )}
            </Section>
            </div>
          )}
          {v && (
            <Section title={`${step(4)}. 저장`}>
              {saveable && (
                <div className="form-grid">
                  <label className="wide">
                    변경 사유
                    <input
                      aria-required="true"
                      maxLength={500}
                      value={s.reason}
                      disabled={locked}
                      placeholder="예: 2027년 1월 주문 거래 일괄 등록"
                      onChange={e => this.setState({reason: e.target.value})}
                    />
                    <small className="fine">모든 변경과 이력에 남습니다.</small>
                  </label>
                  {v.approval && v.canApprove && <label className="wide">
                    <input type="checkbox" checked={s.immediate} disabled={locked}
                      onChange={e => this.setState({immediate:e.target.checked})} /> 신청과 동시에 승인
                    <small className="fine">적용 권한과 대상에 따라 자동으로 적용을 요청합니다.</small>
                  </label>}
                </div>
              )}
              <div className="workbook-actions">
                <button
                  className="primary"
                  disabled={!saveable || locked || !this.reasonOk()}
                  title={
                    (issues.length
                      ? '오류를 고쳐 다시 올려야 저장할 수 있습니다.'
                      : !saveable && v.summary.create + v.summary.update === 0
                        ? '바뀐 내용이 없습니다.'
                        : saveable && !this.reasonOk()
                          ? '변경 사유를 입력하세요(1~500자).'
                          : undefined)
                  }
                  onClick={() => this.setState({confirm: true})}
                >
                  변경 저장 (신규 {v.summary.create} · 수정 {v.summary.update})
                </button>
                {unknown && (
                  <button disabled={s.busy === 'query'} onClick={() => void this.query()}>
                    저장 결과 조회
                  </button>
                )}
              </div>
              {this.resultView()}
            </Section>
          )}
        </div>
        {s.confirm && v && (
          <ConfirmDialog
            title="엑셀 변경 저장 확인"
            message={`신규 ${v.summary.create}건 · 수정 ${v.summary.update}건을 한 번에 변경으로 저장합니다. 하나라도 실패하면 전체를 저장하지 않습니다. ${p.route==='service-controls' ? '편집 자료만 저장합니다. 예약은 상세에서 진행하세요.' : v.approval && !s.immediate ? '승인을 신청합니다.' : (s.immediate ? '즉시 승인합니다. ' : '')+'적용 권한과 대상에 따라 자동으로 적용을 요청합니다.'}`}
            confirmLabel="저장"
            onCancel={() => this.setState({confirm: false})}
            onConfirm={() => void this.save()}
          />
        )}
      </RecordFrame>
    );
  }
}
