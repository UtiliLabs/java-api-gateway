import * as React from 'react';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import type {SearchDefaults} from '../../../shared/ui/tables/table-preferences';
import {Row} from '../../../shared/api/ui-port';
import {SearchConditions} from '../../../shared/ui/search/SearchConditions';
import {SearchField, SearchSlot, validateSlots} from '../../../shared/ui/search/search-conditions';
import {HISTORY_MAX_SPAN_MS, HISTORY_PRESET_HOURS, HistoryContext, HistoryQuery, defaultHistory, presetLabel, presetOf, recentHistory, shiftKst, validateHistory, withSeconds} from '../model/history-query';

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
  /** 사용자별 기본 검색 항목(기간 제외). */
  defaults?: SearchDefaults;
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
 * 같은 검색 줄에 추가한다. 화면에서는 목록 패널 맨 위 검색 줄(RecordsTable searchControls)에 놓여 일반 목록과 같은 구조로 보인다. [조회]는 기간 검증(KST, 최대 24시간)과 추가 조건 검증을 모두 통과해야 적용되며
 * 실패 시 이전 조회 결과를 유지한다. 빠른 기간(최근 1·3·5·12시간·1일)은 기간만 바꿔 즉시 조회하고,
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
  /** 빠른 기간(최근 1·3·5·12시간·1일): 기간만 바꾸고 나머지 조건은 유지한 채 바로 조회한다. */
  private recent = (hours: number) => {
    const draft = {...this.state.draft, ...recentHistory(this.props.context, hours)};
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
    const confirmed = this.props.query;
    // 검색 시각은 초 단위까지 입력한다(기록은 밀리초까지 있어도 종료 시각의 그 초 전체를 포함해 조회한다).
    const step = 1;
    const extraFields = this.props.extraFields || [];
    // 기간 오류는 입력 즉시 알리고 [조회]를 비활성화한다(24시간 초과 조회는 DB 부하로 장애가 될 수 있다).
    // 날짜 선택기에도 상·하한을 주어 24시간 밖을 고르기 어렵게 한다. 서버는 같은 규칙을 다시 검증한다(04 U56).
    const periodProblem = q.from && q.to ? validateHistory(q) : '시작과 종료 일시를 입력하세요.';
    return (
      // 목록 패널의 검색 줄(.list-search) 안에 그린다. 일반 목록의 검색 칸과 같은 구조이며 별도 패널·제목을 두지 않는다(04 U90).
      <div className="history-search" role="group" aria-label="기간 및 기본 검색">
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
                  min={shiftKst(q.to, -HISTORY_MAX_SPAN_MS) || undefined}
                  max={q.to || undefined}
                  aria-invalid={!!periodProblem}
                  onChange={e => this.change('from', e.target.value)}
                />
                <span aria-hidden="true">~</span>
                <input
                  className="search-value"
                  aria-label="종료 일시"
                  type="datetime-local"
                  step={step}
                  value={q.to}
                  min={q.from || undefined}
                  max={shiftKst(q.from, HISTORY_MAX_SPAN_MS) || undefined}
                  aria-invalid={!!periodProblem}
                  onChange={e => this.change('to', e.target.value)}
                />
              </span>
              {/* 기본은 최근 1시간. 자주 쓰는 길이는 골라서 바로 조회하고, 그 밖의 기간은 날짜 칸에서 직접 고른다. */}
              <select
                className="search-preset"
                aria-label="빠른 기간 선택"
                title="고르면 기준 시각부터 그 시간만큼 바로 조회합니다(최대 1일)."
                value={presetOf(c, q)}
                onChange={e => Number(e.target.value) && this.recent(Number(e.target.value))}
              >
                <option value={0} disabled>
                  직접 입력
                </option>
                {HISTORY_PRESET_HOURS.map(h => (
                  <option key={h} value={h}>
                    {presetLabel(h)}
                  </option>
                ))}
              </select>
            </div>
            {/* 기간 뒤 조건은 모두 공통 표준 칸([항목 ▾][값])이다. 항목 목록은 이 화면의 검색 항목 전체이며 기본 항목만 화면별로 다르다
                (거래 로그 거래 이름·처리 결과, 인증 이력 Client ID·결과, 관리자 작업 이력 행위자·행위). 화면 전용 고정 칸을 두지 않는다. */}
            {extraFields.length > 0 && this.props.valueAt && (
              <SearchConditions
                key={this.state.resetToken}
                embedded
                fields={extraFields}
                applied={this.state.extra}
                defaults={this.props.defaults}
                rows={this.props.displayRows || rows}
                valueAt={this.props.valueAt}
                onDraftChange={extra => this.setState({extra, error: ''})}
                onApply={() => undefined}
                onReset={() => undefined}
              />
            )}
          </div>
          <div className="search-actions">
            <button type="button" onClick={this.reset}>
              초기화
            </button>
            <button className="primary" type="submit" disabled={!!periodProblem} title={periodProblem || undefined}>
              조회
            </button>
          </div>
        </form>
        {(error || periodProblem) && <Feedback kind="error">{error || periodProblem} 이전 조회 결과를 유지합니다.</Feedback>}
        <div className="fine history-confirmed">
          {auth || audit ? '발생일시' : '요청 일시(거래일자·요청시간)'} {withSeconds(confirmed.from).replace('T', ' ')} ~ {withSeconds(confirmed.to).replace('T', ' ')} · 종료 시각의 그 초까지 포함 · Asia/Seoul (KST) · 최대 24시간
        </div>
      </div>
    );
  }
}
