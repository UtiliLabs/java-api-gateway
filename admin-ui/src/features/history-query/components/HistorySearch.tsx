import * as React from 'react';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {Row} from '../../../shared/api/ui-port';
import {SearchConditions} from '../../../shared/ui/search/SearchConditions';
import {SearchField, SearchSlot, validateSlots} from '../../../shared/ui/search/search-conditions';
import {HistoryContext, HistoryQuery, defaultHistory, validateHistory} from '../model/history-query';

interface Props {
  context: HistoryContext;
  rows: readonly Row[];
  query: HistoryQuery;
  /** 02 "검색 가능 항목" 표의 '나머지 추가' 조건. 기본 3개(기간 포함) 외에는 선택해서 추가한다. */
  extraFields?: readonly SearchField[];
  /** 현재 적용된 추가 조건(목록 복귀 시 복원). */
  extraApplied?: readonly SearchSlot[];
  /** 추가 조건 선택지 산출용 표시 행 접근자. */
  valueAt?: (row: Row, column: number) => string;
  /** 표시 행(선택지 산출용). 생략하면 rows 사용. */
  displayRows?: readonly Row[];
  onApply: (query: HistoryQuery, extra: SearchSlot[]) => void;
}
interface State {
  draft: HistoryQuery;
  extra: SearchSlot[];
  error: string;
  resetToken: number;
}

/**
 * 이력·거래 조회의 기간 필수 검색(04 §11.2, 02 표 288/295/373).
 *
 * 기본 노출은 기간을 포함한 3개(기간·식별 조건·결과/상태)이며, 나머지 항목은 공통 선택형 조건을
 * 같은 패널 안에 추가한다. [조회]는 기간 검증(KST, 최대 24시간)과 추가 조건 검증을 모두 통과해야 적용되며
 * 실패 시 이전 조회 결과를 유지한다. [최근 1시간]은 기간만 기본값으로 바꿔 즉시 조회하고,
 * [초기화]는 모든 조건을 기본으로 되돌린다.
 */
export class HistorySearch extends React.Component<Props, State> {
  state: State = {draft: {...this.props.query}, extra: [...(this.props.extraApplied || [])], error: '', resetToken: 0};

  private apply = (draft: HistoryQuery, extra: SearchSlot[]) => {
    const error = validateHistory(draft) || validateSlots(extra, this.props.extraFields || []);
    if (error) {
      this.setState({error});
      return;
    }
    this.setState({error: ''});
    this.props.onApply({...draft}, extra);
  };
  /** 모든 조건을 기본(최근 1시간·빈 값·추가 조건 없음)으로 복귀하고 즉시 조회한다. */
  private reset = () => {
    const draft = defaultHistory(this.props.context);
    this.setState(s => ({draft, extra: [], error: '', resetToken: s.resetToken + 1}));
    this.props.onApply(draft, []);
  };
  /** 기간만 최근 1시간으로 바꾸고 나머지 조건은 유지한 채 조회한다. */
  private recentHour = () => {
    const d = defaultHistory(this.props.context);
    const draft = {...this.state.draft, from: d.from, to: d.to};
    this.setState({draft});
    this.apply(draft, this.state.extra);
  };
  private change = <K extends keyof HistoryQuery>(key: K, value: HistoryQuery[K]) =>
    this.setState(s => ({draft: {...s.draft, [key]: value}, error: ''}));

  render() {
    const {context: c, rows} = this.props;
    const {draft: q, error} = this.state;
    const auth = c.screen === 'auth-history',
      audit = c.screen === 'admin-audit';
    const targets = Array.from(new Set(rows.map(r => r[2]))).sort();
    const confirmed = this.props.query;
    // 검색 시각은 초 단위까지 입력한다(기록은 밀리초까지 있어도 종료 시각의 그 초 전체를 포함해 조회한다).
    const step = 1;
    const extraFields = this.props.extraFields || [];
    return (
      <section className="panel history-search" aria-label="기간 및 기본 검색">
        <div className="history-search-head">
          <h3>검색 조건</h3>
          <span className="fine">Asia/Seoul (KST) · 최대 24시간</span>
        </div>
        <form
          role="search"
          aria-label="검색 조건"
          onSubmit={e => {
            e.preventDefault();
            this.apply(this.state.draft, this.state.extra);
          }}
        >
          <div className="history-fields">
            <div className="search-slot is-range is-fixed">
              {/* 기간 이름은 목록에서 비교하는 열 이름과 같게 쓴다(거래: 거래일자·요청시간, 이력: 발생일시). */}
              <span className="search-field-label" title={auth || audit ? '목록의 발생일시 기준' : '목록의 거래일자·요청시간 기준(등록일시 아님)'}>
                {auth || audit ? '발생일시' : '요청 일시'}
              </span>
              <span className="search-range">
                <input
                  className="search-value"
                  aria-label="시작 일시"
                  type="datetime-local"
                  step={step}
                  value={q.from}
                  onChange={e => this.change('from', e.target.value)}
                />
                <span aria-hidden="true">~</span>
                <input
                  className="search-value"
                  aria-label="종료 일시"
                  type="datetime-local"
                  step={step}
                  value={q.to}
                  onChange={e => this.change('to', e.target.value)}
                />
              </span>
              <button type="button" className="search-preset" onClick={this.recentHour}>
                최근 1시간
              </button>
            </div>
            {auth || audit ? (
              <div className="search-slot is-fixed">
                <span className="search-field-label">{auth ? 'Client ID' : '행위자'}</span>
                <input
                  className="search-value"
                  aria-label={auth ? 'Client ID' : '행위자'}
                  type="search"
                  list="history-targets"
                  value={q.target}
                  placeholder="입력 또는 목록 선택"
                  onChange={e => this.change('target', e.target.value)}
                />
                <datalist id="history-targets">
                  {targets.map(v => (
                    <option key={v} value={v} />
                  ))}
                </datalist>
              </div>
            ) : (
              <div className="search-slot is-fixed">
                <select
                  className="search-field"
                  aria-label="API 식별 조건"
                  value={q.key}
                  onChange={e => {
                    const key = e.target.value as HistoryQuery['key'];
                    this.setState(s => ({draft: {...s.draft, key, target: ''}, error: ''}));
                  }}
                >
                  <option value="id">API ID</option>
                  <option value="name">API 이름</option>
                  <option value="url">수신 URI</option>
                </select>
                <input
                  className="search-value"
                  aria-label="API 검색값"
                  type="search"
                  placeholder={q.key === 'id' ? '정확히 입력' : '포함 검색'}
                  value={q.target}
                  onChange={e => this.change('target', e.target.value)}
                />
              </div>
            )}
            {extraFields.length > 0 && this.props.valueAt && (
              <SearchConditions
                key={this.state.resetToken}
                embedded
                fields={extraFields}
                applied={this.state.extra}
                rows={this.props.displayRows || rows}
                valueAt={this.props.valueAt}
                onDraftChange={extra => this.setState({extra, error: ''})}
                onApply={() => undefined}
                onReset={() => undefined}
              />
            )}
          </div>
          <div className="search-actions">
            <button className="primary" type="submit">
              조회
            </button>
            <button type="button" onClick={this.reset}>
              초기화
            </button>
          </div>
        </form>
        {error && <Feedback kind="error">{error} 이전 조회 결과를 유지합니다.</Feedback>}
        <div className="fine history-confirmed">
          {auth || audit ? '발생일시' : '요청 일시(거래일자·요청시간)'} {confirmed.from.replace('T', ' ')} ~ {confirmed.to.replace('T', ' ')} · 종료 시각의 그 초까지 포함
        </div>
      </section>
    );
  }
}
