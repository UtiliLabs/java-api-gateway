import * as React from 'react';
import {ConfigurationRoute} from '../model/configuration-list';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
type Kind = 'CREATE' | 'EDIT';
export interface WorkbookValidation {
  readonly validationId: string;
  readonly rowCount: number;
  readonly errors: readonly string[];
}
/** 화면 포트. HTTP 경로·DTO·인가 코드는 승인된 관리자 API 원천에서 확정하며 UI가 권위를 결정하지 않는다. */
export interface WorkbookPort {
  readonly available: boolean;
  download(route: ConfigurationRoute, environment: string, kind: Kind, selected: readonly string[]): Promise<void>;
  validate(route: ConfigurationRoute, environment: string, kind: Kind, file: File): Promise<WorkbookValidation>;
  /** 같은 검증 ID와 요청 ID에 대한 후보 저장/결과 조회만 허용한다. */
  save(
    route: ConfigurationRoute,
    environment: string,
    validationId: string,
    requestId: string
  ): Promise<WorkbookResult>;
  result(route: ConfigurationRoute, environment: string, requestId: string): Promise<WorkbookResult>;
}
export type WorkbookResult =
  {state: 'SAVED'; candidateIds: readonly string[]} | {state: 'REJECTED'; error: string} | {state: 'UNKNOWN'};
const unavailable = () => {
  throw Error('Excel 서비스를 사용할 수 없습니다.');
};
export const unconnectedWorkbook: WorkbookPort = {
  available: false,
  async download() {
    unavailable();
  },
  async validate() {
    return unavailable();
  },
  async save() {
    return unavailable();
  },
  async result() {
    return unavailable();
  }
};
interface Props {
  route: ConfigurationRoute;
  environment: string;
  selected: readonly string[];
  port: WorkbookPort;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (action: () => void) => void;
  onClose: () => void;
  onSaved?: (ids: readonly string[]) => void;
}
interface State {
  kind: Kind;
  file: File | null;
  busy: boolean;
  error: string;
  validation: WorkbookValidation | null;
  confirm: boolean;
  requestId: string | null;
  unknown: boolean;
  saved: readonly string[] | null;
}
/** 검증 결과의 현재 파일/양식/환경 결박, 저장 결과 미확인 시 동일 요청 조회. 실제 파일 처리는 포트 소유. */
export class ConfigurationWorkbook extends React.Component<Props, State> {
  state: State = {
    kind: 'CREATE',
    file: null,
    busy: false,
    error: '',
    validation: null,
    confirm: false,
    requestId: null,
    unknown: false,
    saved: null
  };
  private alive = false;
  componentDidMount() {
    this.alive = true;
  }
  componentWillUnmount() {
    this.alive = false;
    this.props.onGuard(false, false);
  }
  private error = (e: unknown) => (e instanceof Error ? e.message : '처리 중 오류가 발생했습니다.');
  private download = async () => {
    if (!this.props.port.available || this.state.busy || this.state.unknown) return;
    this.setState({busy: true, error: ''});
    this.props.onGuard(!!this.state.file, true);
    try {
      const p = this.props;
      await p.port.download(p.route, p.environment, this.state.kind, p.selected);
    } catch (e) {
      if (this.alive) this.setState({error: this.error(e)});
    } finally {
      if (this.alive) {
        this.setState({busy: false});
        this.props.onGuard(!!this.state.file, false);
      }
    }
  };
  private validate = async () => {
    const s = this.state,
      p = this.props;
    if (!p.port.available || s.busy || s.unknown || !s.file || !/\.xlsx$/i.test(s.file.name)) return;
    this.setState({busy: true, error: '', validation: null, saved: null, requestId: null});
    p.onGuard(true, true);
    try {
      const v = await p.port.validate(p.route, p.environment, s.kind, s.file);
      if (this.alive) this.setState({validation: v});
    } catch (e) {
      if (this.alive) this.setState({error: this.error(e)});
    } finally {
      if (this.alive) {
        this.setState({busy: false});
        p.onGuard(true, false);
      }
    }
  };
  private handle = (r: WorkbookResult, requestId: string) => {
    if (!this.alive) return;
    const p = this.props;
    if (r.state === 'UNKNOWN') {
      this.setState({unknown: true, requestId, busy: false, error: ''});
      p.onGuard(true, true);
    } else if (r.state === 'REJECTED') {
      this.setState({unknown: false, requestId: null, busy: false, error: r.error, validation: null});
      p.onGuard(true, false);
    } else {
      this.setState({
        unknown: false,
        busy: false,
        saved: r.candidateIds,
        file: null,
        validation: null,
        requestId: null,
        error: ''
      });
      p.onGuard(false, false);
      p.onSaved?.(r.candidateIds);
    }
  };
  private save = async () => {
    const s = this.state,
      p = this.props;
    if (
      !p.port.available ||
      s.busy ||
      s.unknown ||
      !s.validation ||
      s.validation.errors.length ||
      !s.validation.rowCount
    )
      return;
    const requestId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : null;
    if (!requestId) {
      this.setState({confirm: false, error: '요청 식별자를 생성할 수 없습니다.'});
      return;
    }
    this.setState({confirm: false, busy: true, requestId});
    p.onGuard(true, true);
    try {
      this.handle(await p.port.save(p.route, p.environment, s.validation.validationId, requestId), requestId);
    } catch {
      this.handle({state: 'UNKNOWN'}, requestId);
    }
  };
  private query = async () => {
    const s = this.state,
      p = this.props;
    if (!s.unknown || !s.requestId || s.busy) return;
    this.setState({busy: true});
    try {
      this.handle(await p.port.result(p.route, p.environment, s.requestId), s.requestId);
    } catch {
      this.handle({state: 'UNKNOWN'}, s.requestId);
    }
  };
  render() {
    const s = this.state,
      p = this.props,
      locked = s.busy || s.unknown || s.confirm;
    return (
      <section className="rv-panel" aria-label="Excel 등록 및 수정">
        <header className="rv-panel-head">
          <div>
            <h3>Excel 등록 및 수정</h3>
            <p>양식 내려받기 → 파일 검증 → 변경 후보 저장</p>
          </div>
          <button onClick={() => p.requestLeave(p.onClose)} disabled={locked}>
            목록으로
          </button>
        </header>
        <div className="rv-grid two">
          <label>
            작업 구분
            <select
              value={s.kind}
              disabled={locked || !!s.file}
              onChange={e => {
                this.setState({kind: e.target.value as Kind, file: null, error: '', validation: null, saved: null});
                p.onGuard(false, false);
              }}
            >
              <option value="CREATE">신규 등록</option>
              <option value="EDIT">기존 설정 수정</option>
            </select>
          </label>
          <label>
            대상 환경
            <input readOnly value={p.environment} />
          </label>
        </div>
        <div className="rv-actions">
          <button disabled={!p.port.available || locked} onClick={() => void this.download()}>
            양식 내려받기
          </button>
          <span>대상 {p.selected.length}건 (목록 조회 결과)</span>
        </div>
        <label>
          Excel 파일
          <input
            key={s.kind + '|' + (s.saved ? 'saved' : 'input')}
            type="file"
            accept=".xlsx"
            disabled={locked}
            onChange={e => {
              const file = e.target.files?.[0] || null;
              this.setState({
                file,
                error: file && !/\.xlsx$/i.test(file.name) ? 'XLSX 파일을 선택하세요.' : '',
                validation: null,
                saved: null,
                requestId: null
              });
              p.onGuard(!!file, false);
            }}
          />
        </label>
        {s.file && <p>{s.file.name}</p>}
        {!p.port.available && (
          <Feedback kind="warning">
            Excel 서비스를 사용할 수 없습니다. 양식 생성 및 검증·저장은 연결 후 이용할 수 있습니다.
          </Feedback>
        )}
        {s.error && <Feedback kind="error">{s.error}</Feedback>}
        {s.validation && (
          <div className="rv-edit">
            <b>검증 결과: {s.validation.rowCount}행</b>
            {s.validation.errors.length ? (
              <ul>
                {s.validation.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            ) : (
              <p>오류 없음 · 아직 저장되지 않았습니다.</p>
            )}
          </div>
        )}
        {s.unknown && <Feedback kind="warning">저장 결과 미확인 · 동일 요청 결과를 조회하세요.</Feedback>}
        {s.saved && <Feedback kind="success">변경 후보 {s.saved.length}건 저장 완료 · 승인 및 동기화 필요</Feedback>}
        <div className="rv-actions">
          <button
            className="primary"
            disabled={!p.port.available || !s.file || locked || !/\.xlsx$/i.test(s.file.name)}
            onClick={() => void this.validate()}
          >
            파일 검증
          </button>
          {s.validation && !s.validation.errors.length && s.validation.rowCount > 0 && !s.unknown && (
            <button disabled={locked} onClick={() => this.setState({confirm: true})}>
              후보 저장 확인
            </button>
          )}
          {s.unknown && (
            <button disabled={s.busy} onClick={() => void this.query()}>
              동일 요청 결과 조회
            </button>
          )}
        </div>
        {s.confirm && (
          <ConfirmDialog
            title="Excel 후보 저장 확인"
            message="검증한 전체 행을 후보로 저장합니다. 승인 및 동기화는 별도입니다."
            confirmLabel="후보 저장"
            onCancel={() => this.setState({confirm: false})}
            onConfirm={() => void this.save()}
          />
        )}
      </section>
    );
  }
}
