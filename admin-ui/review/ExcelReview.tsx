import * as React from 'react';
import {ConfirmDialog} from '../src/shared/ui/dialogs/ConfirmDialog';
import {ExcelSpec} from './excel-contract';
import {
  Shape,
  Row,
  RowError,
  fields,
  exampleRows,
  validateRows,
  messagingExcelRoute,
  protocols
} from './excel-messaging';
import {Protocol, protocolName} from './messaging-model';

type Access = '전체' | '조회·내려받기' | '신규만' | '수정만' | '권한 없음';
type Scenario =
  | '정상'
  | '필수값 누락'
  | '보호값 포함'
  | '중복 또는 참조 오류'
  | '권한 회수'
  | 'revision 경합'
  | '저장 오류'
  | '응답 유실'
  | '읽기 전용 양식'
  | 'META 변조 또는 버전 불일치'
  | '수식·매크로·외부 링크'
  | '파일 제한 초과';
interface Props {
  route: string;
  spec: ExcelSpec;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (action: () => void) => void;
  onClose: () => void;
}
interface State {
  access: Access;
  scenario: Scenario;
  kind: 'CREATE' | 'EDIT' | 'MIXED';
  phase: 'input' | 'valid' | 'invalid' | 'unknown' | 'saved';
  notice: string;
  confirm: boolean;
  request: number;
  range: '검색 전체' | '선택 레코드';
  artifact: boolean;
  source: Protocol;
  target: Protocol;
  typed: boolean;
  rows: Row[];
  rowErrors: RowError[];
}
const init: State = {
  access: '전체',
  scenario: '정상',
  kind: 'CREATE',
  phase: 'input',
  notice: '',
  confirm: false,
  request: 0,
  range: '검색 전체',
  artifact: false,
  source: 'HTTP',
  target: 'HTTP',
  typed: false,
  rows: [],
  rowErrors: []
};
/** Excel 공통 업무 조작 시안. 실제 workbook 해석/파일 생성/저장/인가를 하지 않는다. */
export class ExcelReview extends React.Component<Props, State> {
  state = {
    ...init,
    rows: messagingExcelRoute(this.props.route)
      ? exampleRows({route: this.props.route, source: init.source, target: init.target, edit: false})
      : []
  };
  componentWillUnmount() {
    this.props.onGuard(false, false);
  }
  private shape(patch: Partial<State> = {}): Shape {
    const s = {...this.state, ...patch};
    return {route: this.props.route, source: s.source, target: s.target, edit: s.kind === 'EDIT'};
  }
  private shapeChange = (patch: Partial<State>) =>
    this.change({...patch, rows: exampleRows(this.shape(patch)), rowErrors: []});
  private rowChange = (n: number, k: string, value: string) =>
    this.change({rows: this.state.rows.map((r, i) => (i === n ? {...r, [k]: value} : r)), rowErrors: []});
  private allowed() {
    const {access, kind} = this.state;
    return (
      kind !== 'MIXED' &&
      (access === '전체' || (access === '신규만' && kind === 'CREATE') || (access === '수정만' && kind === 'EDIT'))
    );
  }
  private change = (patch: Partial<State>) => {
    this.setState({...patch, phase: 'input', notice: '', artifact: false} as Pick<State, keyof State>);
    this.props.onGuard(true, false);
  };
  private close = () => {
    if (this.state.phase !== 'unknown') this.props.requestLeave(this.props.onClose);
  };
  private validate = () => {
    if (!this.allowed()) return;
    const s = this.state;
    const rowErrors = messagingExcelRoute(this.props.route) ? validateRows(this.shape(), s.rows) : [];
    const error =
      rowErrors.length > 0 ||
      [
        '필수값 누락',
        '보호값 포함',
        '중복 또는 참조 오류',
        '읽기 전용 양식',
        'META 변조 또는 버전 불일치',
        '수식·매크로·외부 링크',
        '파일 제한 초과'
      ].includes(s.scenario);
    this.setState({
      rowErrors,
      phase: error ? 'invalid' : 'valid',
      notice: error
        ? rowErrors.length
          ? `${s.rows.length}행 중 ${new Set(rowErrors.map(e => e.row)).size}행 오류 · 전체 미저장`
          : '가정 오류 · 전체 미저장'
        : '2행 검증 통과 · 아직 저장되지 않았습니다.'
    });
  };
  private save = () => {
    const s = this.state;
    if (s.phase !== 'valid' || !this.allowed()) return;
    if (messagingExcelRoute(this.props.route) && validateRows(this.shape(), s.rows).length) {
      this.validate();
      this.setState({confirm: false});
      return;
    }
    const request = s.request + 1;
    const fail: Partial<Record<Scenario, string>> = {
      '권한 회수': '403 · 권한 회수 · 전건 미저장',
      'revision 경합': '409 · 최신 revision 재조회 후 재검증 · 전건 미저장',
      '저장 오류': '저장 오류 · 전체 롤백 · 전건 미저장'
    };
    if (fail[s.scenario]) {
      this.setState({confirm: false, request, phase: 'invalid', notice: fail[s.scenario]!});
      if (s.scenario === '권한 회수') this.setState({access: '권한 없음'});
      return;
    }
    if (s.scenario === '응답 유실') {
      this.props.onGuard(true, true);
      this.setState({
        confirm: false,
        request,
        phase: 'unknown',
        notice: '응답 미확인 · 동일 요청 결과만 조회할 수 있습니다.'
      });
      return;
    }
    this.setState({
      confirm: false,
      request,
      phase: 'saved',
      notice: '시안 후보 저장 2건 · 승인 및 동기화 별도 · 실제 DB 저장 없음'
    });
    this.props.onGuard(false, false);
  };
  private result = () => {
    this.setState({phase: 'saved', notice: '동일 요청의 가정 결과 조회 · 후보 2건 · 실제 DB 저장 없음'});
    this.props.onGuard(false, false);
  };
  render() {
    const s = this.state,
      p = this.props.spec,
      read = s.access !== '권한 없음',
      exportable = s.access === '전체' || s.access === '조회·내려받기',
      create = s.access === '전체' || s.access === '신규만',
      unknown = s.phase === 'unknown';
    return (
      <section className="rv-panel rv-stack" aria-label="Excel 공통 조작 시안">
        <header className="rv-panel-head">
          <div>
            <h3>{p.title} · Excel 등록 및 수정</h3>
            <p>양식 → 검증 → 후보 저장. 승인·동기화는 별도입니다.</p>
          </div>
          <button disabled={unknown} onClick={this.close}>
            목록으로
          </button>
        </header>
        <p className="rv-caption">설계 시뮬레이션 · 실제 XLSX 생성·파싱·업로드·서버 요청 없음 · 원천 {p.source}</p>
        <div className="rv-grid two">
          <label>
            권한 가정
            <select
              aria-label="Excel 권한 가정"
              value={s.access}
              disabled={unknown}
              onChange={e => this.change({access: e.target.value as Access})}
            >
              {['전체', '조회·내려받기', '신규만', '수정만', '권한 없음'].map(x => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            내려받기 범위
            <select
              aria-label="Excel 내려받기 범위"
              value={s.range}
              disabled={unknown || !exportable}
              onChange={e => this.change({range: e.target.value as State['range']})}
            >
              <option>검색 전체</option>
              <option>선택 레코드</option>
            </select>
          </label>
        </div>
        {read && (
          <div className="rv-edit">
            <b>META · GUIDE · DATA · 상세 시트</b>
            <p>{p.columns}</p>
            <b>상세 시트 및 보호·제외 범위</b>
            <p>{p.details}</p>
            <div className="rv-actions">
              {exportable && (
                <button
                  disabled={unknown}
                  onClick={() =>
                    this.setState({artifact: true, notice: `${s.range} 자료의 내려받기 가정 · 비밀·권위 상태 제외`})
                  }
                >
                  기존 자료 내려받기 검토
                </button>
              )}
              {create && (
                <button
                  disabled={unknown}
                  onClick={() =>
                    this.setState({artifact: true, notice: '빈 신규 양식 미리보기 · GUIDE/DATA 및 대상 상세 시트'})
                  }
                >
                  빈 신규 양식 검토
                </button>
              )}
            </div>
            {s.artifact && (
              <p className="rv-caption">
                실제 파일은 생성하지 않습니다. META NEW/EDIT·환경·버전·읽기 전용·EDIT ID/revision의 무결성은 서버
                권위입니다. 1행 필드 키, 2행 한글명, 3행부터 데이터입니다.
              </p>
            )}
          </div>
        )}
        {read && s.access !== '조회·내려받기' && (
          <div className="rv-grid two">
            <label>
              행 유형 가정
              <select
                aria-label="Excel 행 유형"
                value={s.kind}
                disabled={unknown}
                onChange={e => this.shapeChange({kind: e.target.value as State['kind']})}
              >
                <option value="CREATE">신규 2건</option>
                <option value="EDIT">수정 2건</option>
                <option value="MIXED">NEW/EDIT 혼합 (허용하지 않음)</option>
              </select>
            </label>
            <label>
              업로드 상황 가정
              <select
                aria-label="Excel 업로드 상황"
                value={s.scenario}
                disabled={unknown}
                onChange={e => this.change({scenario: e.target.value as Scenario})}
              >
                {[
                  '정상',
                  '필수값 누락',
                  '보호값 포함',
                  '중복 또는 참조 오류',
                  '권한 회수',
                  'revision 경합',
                  '저장 오류',
                  '응답 유실',
                  '읽기 전용 양식',
                  'META 변조 또는 버전 불일치',
                  '수식·매크로·외부 링크',
                  '파일 제한 초과'
                ].map(x => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </div>
        )}
        {read && s.access !== '조회·내려받기' && !this.allowed() && (
          <p className="rv-alert">
            {s.kind === 'MIXED'
              ? 'META의 NEW 또는 EDIT 단일 모드만 허용합니다. 혼합 업로드 불가.'
              : '파일 내 모든 행의 등록·수정 권한을 충족해야 합니다. 전체 저장 불가.'}
          </p>
        )}
        {read && messagingExcelRoute(this.props.route) && (
          <section className="rv-edit excel-type-contract">
            <div className="rv-panel-head">
              <div>
                <b>프로토콜별 양식 · 핵심 열 검토</b>
                <p className="rv-caption">
                  기존 전체 양식에 M01/M02 조건부 열을 적용합니다. 아래는 가정 데이터 2행의 정적 검증이며 실제 파일이
                  아닙니다. 프로토콜 또는 행 유형을 변경하면 해당 검토용 예시 행으로 교체됩니다.
                </p>
              </div>
            </div>
            <div className="rv-grid two">
              {this.props.route !== 'adapters-tgt' && (
                <label>
                  수신 프로토콜
                  <select
                    aria-label="Excel 수신 프로토콜"
                    disabled={unknown}
                    value={s.source}
                    onChange={e => this.shapeChange({source: e.target.value as Protocol})}
                  >
                    {protocols.map(p => (
                      <option key={p} value={p}>
                        {protocolName(p)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {this.props.route !== 'adapters' && (
                <label>
                  송신 프로토콜
                  <select
                    aria-label="Excel 송신 프로토콜"
                    disabled={unknown}
                    value={s.target}
                    onChange={e => this.shapeChange({target: e.target.value as Protocol})}
                  >
                    {protocols.map(p => (
                      <option key={p} value={p}>
                        {protocolName(p)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="rv-actions">
              <button disabled={unknown} onClick={() => this.setState({typed: !s.typed})}>
                {s.typed ? '핵심 열 검토 접기' : '핵심 열 및 행 미리보기'}
              </button>
            </div>
            {s.typed && (
              <div className="rv-stack">
                <p className="rv-caption">
                  수정 예시 revision=25 · API 활성 참조는 선택 유형의 SRC/TGT 예시와 일치해야 합니다. 업무
                  인가/비밀/실제 Broker/DB 존재는 서버 권위 검증입니다.
                </p>
                <div className="excel-type-scroll">
                  <table className="rv-table">
                    <thead>
                      <tr>
                        <th scope="col">필드 · 조건</th>
                        <th scope="col">DATA 3행</th>
                        <th scope="col">DATA 4행</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fields(this.shape()).map(f => (
                        <tr key={f.key}>
                          <th scope="row">
                            <b>
                              {f.title}
                              {f.required ? ' *' : ''}
                            </b>
                            <small>
                              {f.key}
                              {f.note ? ' · ' + f.note : ''}
                            </small>
                          </th>
                          {s.rows.map((r, n) => (
                            <td key={n}>
                              <input
                                aria-label={`DATA ${n + 3}행 ${f.key}`}
                                aria-invalid={s.rowErrors.some(e => e.row === n + 3 && e.field === f.key)}
                                disabled={unknown || s.phase === 'saved' || !this.allowed()}
                                value={r[f.key] || ''}
                                onChange={e => this.rowChange(n, f.key, e.target.value)}
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {s.rowErrors.length > 0 && (
                  <div role="alert" className="rv-alert">
                    <b>전건 미저장 · 필드 오류</b>
                    <ul>
                      {s.rowErrors.map((e, i) => (
                        <li key={i}>
                          DATA {e.row}행 · {e.field}: {e.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
        {this.allowed() && !unknown && s.phase !== 'saved' && (
          <div className="rv-actions">
            <button onClick={this.validate}>행 검증</button>
            {s.phase === 'valid' && (
              <button className="primary" onClick={() => this.setState({confirm: true})}>
                후보 저장 확인
              </button>
            )}
          </div>
        )}
        {s.phase === 'invalid' && s.access !== '권한 없음' && (
          <div className="rv-edit">
            <b>
              {s.rowErrors.length
                ? `오류 행 · DATA ${[...new Set(s.rowErrors.map(e => e.row))].join(', ')}행`
                : '검증 또는 저장 결과 오류'}
            </b>
            <p>{s.notice}</p>
            <small>입력 수정 및 최신 상태 검증 후 새 확인이 필요합니다.</small>
          </div>
        )}
        {s.notice && (
          <div role="status" className={s.phase === 'invalid' || unknown ? 'rv-alert' : 'rv-node-strip'}>
            {s.notice}
          </div>
        )}
        {!read && <p className="rv-caption">현재 조회 및 변경 권한이 없습니다.</p>}
        {unknown && (
          <div className="rv-actions">
            <button className="primary" onClick={this.result}>
              동일 요청 결과 조회
            </button>
          </div>
        )}
        {s.request > 0 && (
          <p className="rv-caption">검토 요청 번호: {s.request} · 결과 조회는 새 요청을 실행하지 않습니다.</p>
        )}
        {s.confirm && (
          <ConfirmDialog
            title="Excel 후보 저장 확인"
            message={`${p.title} · ${s.kind === 'MIXED' ? '신규 1건·수정 1건' : s.kind === 'CREATE' ? '신규 2건' : '수정 2건'} · 모든 행 검증 및 권한을 재확인합니다. 한 행이라도 실패하면 전건 미저장. 실제 적용은 별도입니다.`}
            confirmLabel="후보 저장 검토"
            onCancel={() => this.setState({confirm: false})}
            onConfirm={this.save}
          />
        )}
      </section>
    );
  }
}
