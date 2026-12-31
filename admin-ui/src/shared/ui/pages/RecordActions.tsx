import * as React from 'react';
import type {Row} from '../../api/ui-port';
import type {RecordPort, RecordResult} from '../../api/record-port';
import {RecordPortError} from '../../api/record-port';
import {ConfirmDialog} from '../dialogs/ConfirmDialog';
import {Feedback} from '../feedback/Feedback';
import {DetailFields} from './DetailFields';
import {SpecFields} from '../forms/SpecFields';
import {BlockedHints} from './BlockedHints';
import {ActionSpec, Lists, Values, reasonMessage, validateValues, routeTarget, type RouteTarget} from '../forms/record-spec';

interface Props {
  /**
   * 권한 판정(04 U52·U88): 조치(또는 수정·복사 등록 'edit') 권한이 있는가. 없으면 그 버튼은 보이지 않는다.
   * 권한은 있으나 대상 상태 때문에 못 쓰는 조치는 비활성 + 이유(blockedBy)로 보인다. 서버가 실행 직전에 다시 판정한다.
   */
  allowed?: (action: ActionSpec | 'edit') => boolean;
  screen: string;
  row: Row;
  actions: readonly ActionSpec[];
  port: RecordPort;
  /** 상세 → 수정/복사등록(권한·명세가 있을 때만). */
  onEdit?: (intent: 'edit' | 'copy') => void;
  /** 상태를 바꾼 조치 후 목록·상세 다시 읽기. 대상이 사라진 조치(removed)는 결과 문구를 함께 넘긴다. */
  onChanged: (removedNotice?: string) => void;
  onGuard: (dirty: boolean, saving: boolean) => void;
  title?: string;
  /** 이동형 조치([승인 상세] 등)의 메뉴 이동. 없으면 이동형 조치는 표시하지 않는다. */
  navigate?: (target: RouteTarget) => void;
}
interface State {
  action: ActionSpec | null;
  values: Values;
  errors: Record<string, string>;
  reason: string;
  password: string;
  error: string;
  confirm: boolean;
  busy: boolean;
  result: RecordResult | null;
  lists: Lists;
  uncertain: boolean;
}

/**
 * 상세 하단 공통 업무 조치 패널. 조치를 성격별로 묶고, 권한이 없는 조치는 보이지 않으며(04 U88) 상태 때문에 못 쓰는 조치는 숨기지 않고 이유를 함께 보여 준다.
 * 모든 조치는 [버튼 → 입력(사유·본인 확인) → 확인창 → 결과] 한 흐름이다. 결과 불명 응답은 성공으로 표시하지 않으며
 * 같은 요청을 자동 재전송하지 않는다. 일회 표시값(새 Secret 등)은 이 화면을 벗어나면 다시 볼 수 없다.
 */
export class RecordActions extends React.Component<Props, State> {
  state: State = {
    action: null,
    values: {},
    errors: {},
    reason: '',
    password: '',
    error: '',
    confirm: false,
    busy: false,
    result: null,
    lists: {},
    uncertain: false
  };
  private alive = false;
  private first: HTMLDivElement | null = null;
  componentDidMount() {
    this.alive = true;
    this.loadLists();
  }
  /** 참조 목록(선택지·다른 행 상태에 따른 사용 불가 사유 원천)을 다시 읽는다. 조치 후에도 새로 읽어 사유를 최신으로 유지한다. */
  private loadLists() {
    this.props.port
      .lists()
      .then(lists => this.alive && this.setState({lists}))
      .catch(() => undefined);
  }
  componentWillUnmount() {
    this.alive = false;
    this.props.onGuard(false, false);
  }
  private start = (a: ActionSpec) => {
    const values: Values = {};
    for (const f of a.fields || []) values[f.key] = typeof f.initial === 'function' ? f.initial(this.state.lists) : f.initial || '';
    this.props.onGuard(false, false);
    this.setState({action: a, values, errors: {}, reason: '', password: '', error: '', result: null}, () =>
      this.first?.querySelector<HTMLElement>('input:not([disabled]), select:not([disabled]), textarea')?.focus()
    );
  };
  private cancel = () => {
    this.props.onGuard(false, false);
    this.setState({action: null, confirm: false, error: '', password: ''});
  };
  private review = () => {
    const a = this.state.action;
    if (!a) return;
    const errors = validateValues(this.props.screen, a.fields || [], this.state.values, false);
    const reasonErr = a.reason === false ? '' : reasonMessage(this.state.reason);
    const passErr = a.reauth && !this.state.password ? '본인 확인을 위해 현재 비밀번호를 입력하세요.' : '';
    if (Object.keys(errors).length || reasonErr || passErr) this.setState({errors, error: reasonErr || passErr || '입력값을 확인하세요.'});
    // 상태를 바꾸지 않는 조회·시험은 확인창 없이 바로 실행한다.
    else if (a.reason === false && !a.reauth && !a.danger) void this.run();
    else this.setState({confirm: true, error: ''});
  };
  private run = async () => {
    const a = this.state.action;
    if (!a || this.state.busy) return;
    this.props.onGuard(true, true);
    this.setState({busy: true, confirm: false});
    try {
      const r = await this.props.port.act(this.props.screen, this.props.row[0], a.id, this.state.values, this.state.reason.trim(), this.state.password);
      if (!this.alive) return;
      this.props.onGuard(false, false);
      this.setState({busy: false, action: null, result: r, password: '', reason: ''});
      if (r.removed) this.props.onChanged(r.message);
      else if (a.reason !== false || a.danger) {
        this.props.onChanged();
        this.loadLists();
      }
    } catch (e) {
      if (!this.alive) return;
      const definite = e instanceof RecordPortError;
      this.props.onGuard(definite, false);
      this.setState({
        busy: false,
        password: '',
        uncertain: !definite,
        error: definite ? e.message : '처리 결과를 확인하지 못했습니다. 목록을 다시 조회해 실제 반영 여부를 확인한 뒤 진행하세요.'
      });
    }
  };
  private allowed = (a: ActionSpec | 'edit') => this.props.allowed?.(a) ?? true;
  render() {
    const {row, actions} = this.props;
    const {action: a, busy, result} = this.state;
    // 권한이 없는 조치는 목록에서 뺀다(04 U88). 남은 조치 중 상태 때문에 못 쓰는 것만 비활성 + 이유로 보인다.
    const shown = actions.filter(x => (!x.appliesTo || x.appliesTo(row)) && (!x.route || this.props.navigate) && this.allowed(x));
    const canEdit = !!this.props.onEdit && this.allowed('edit');
    if (!shown.length && !canEdit && !result) return null;
    const groups = [...new Set(shown.map(x => x.group))];
    return (
      <section className="rv-panel account-actions" aria-label={this.props.title || '업무 조치'}>
        <header className="rv-panel-head">
          <div>
            <h3>{this.props.title || '업무 조치'}</h3>
            <p>버튼에 마우스를 올리면 하는 일이 보입니다. 상태를 바꾸는 조치는 처리 사유가 관리자 작업 이력에 남습니다.</p>
          </div>
          {canEdit && (
            <div className="rv-actions">
              <button disabled={busy || !!a} onClick={() => this.props.onEdit!('edit')}>
                수정
              </button>
              <button disabled={busy || !!a} onClick={() => this.props.onEdit!('copy')}>
                복사등록
              </button>
            </div>
          )}
        </header>
        {result && (
          <div className="action-result">
            <Feedback kind={result.tone === 'warning' ? 'warning' : 'success'}>{result.message}</Feedback>
            {result.oneTime && (
              <div className="one-time">
                <b>{result.oneTime.label}</b> <code>{result.oneTime.value}</code>
                <button onClick={() => void navigator.clipboard?.writeText(result.oneTime!.value)}>복사</button>
                <span className="fine">지금 한 번만 표시됩니다. 화면을 벗어나면 다시 볼 수 없으니 안전한 곳에 전달하세요.</span>
              </div>
            )}
            {result.result && <DetailFields fields={result.result} />}
          </div>
        )}
        {this.state.uncertain && <Feedback kind="warning">처리 결과 미확인 · 목록을 다시 조회하세요.</Feedback>}
        <div className="account-action-groups">
          {groups.map(g => (
            <div key={g} className="account-action-group">
              <h4>{g}</h4>
              <div className="rv-actions">
                {shown
                  .filter(x => x.group === g)
                  .map(x => {
                    const block = x.blockedBy?.(row, this.state.lists) || '';
                    return (
                      <button
                        key={x.id}
                        className={x.danger ? 'danger' : ''}
                        aria-pressed={a?.id === x.id}
                        disabled={busy || !!block || this.state.uncertain}
                        title={block || x.help}
                        onClick={() => (x.route ? this.props.navigate!(routeTarget(x.route(row))) : this.start(x))}
                      >
                        {x.label}
                      </button>
                    );
                  })}
              </div>
              <BlockedHints
                items={shown
                  .filter(x => x.group === g)
                  .map(x => [x.label, x.blockedBy?.(row, this.state.lists) || ''] as const)
                  .filter(([, why]) => !!why)}
              />
            </div>
          ))}
        </div>
        {a && (
          <div
            className="account-action-form"
            ref={n => {
              this.first = n;
            }}
          >
            <h4>{a.label}</h4>
            <p className="rv-caption">
              {a.help} <b>결과:</b> {a.effect}
            </p>
            <form
              noValidate
              onSubmit={e => {
                e.preventDefault();
                this.review();
              }}
            >
              <div className="form-grid">
                <label>
                  대상
                  <input value={`${row[0]}${row[1] ? ' · ' + row[1] : ''}`} disabled />
                </label>
              </div>
              {(a.fields || []).length > 0 && (
                <SpecFields
                  screen={this.props.screen}
                  fields={a.fields!}
                  values={this.state.values}
                  errors={this.state.errors}
                  lists={this.state.lists}
                  disabled={busy}
                  onChange={(k, v) => {
                    this.props.onGuard(true, false);
                    this.setState(s => ({values: {...s.values, [k]: v}, errors: {...s.errors, [k]: ''}, error: ''}));
                  }}
                />
              )}
              <div className="form-grid">
                {a.reason !== false && (
                  <label className="wide">
                    처리 사유 <small>500자 이내 · 관리자 작업 이력에 기록</small>
                    <textarea
                      aria-label="처리 사유"
                  aria-required="true"
                      rows={2}
                      maxLength={500}
                      value={this.state.reason}
                      placeholder="예: 장애 대응(INC-20261218-007) · 담당 부서 요청"
                      onChange={e => {
                        this.props.onGuard(true, false);
                        this.setState({reason: e.target.value, error: ''});
                      }}
                    />
                  </label>
                )}
                {a.reauth && (
                  <label>
                    본인 확인 <small>현재 로그인한 관리자 비밀번호</small>
                    <input
                      type="password"
                      aria-label="본인 확인 비밀번호"
                      aria-required="true"
                      autoComplete="current-password"
                      value={this.state.password}
                      onChange={e => this.setState({password: e.target.value, error: ''})}
                    />
                  </label>
                )}
              </div>
              {this.state.error && <Feedback kind="error">{this.state.error}</Feedback>}
              <div className="rv-actions">
                <button type="button" onClick={this.cancel} disabled={busy}>
                  취소
                </button>
                <button type="submit" className={a.danger ? 'danger' : 'primary'} disabled={busy}>
                  {a.label}
                </button>
              </div>
            </form>
          </div>
        )}
        {this.state.confirm && a && (
          <ConfirmDialog
            title={`${a.label} 확인`}
            message={`대상: ${row[0]}${row[1] ? ' (' + row[1] + ')' : ''} · ${a.effect}${this.state.reason ? ' 사유: ' + this.state.reason.trim() : ''}`}
            confirmLabel={a.label}
            busy={busy}
            onCancel={() => this.setState({confirm: false})}
            onConfirm={() => void this.run()}
          />
        )}
      </section>
    );
  }
}
