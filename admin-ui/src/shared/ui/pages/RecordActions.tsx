import * as React from 'react';
import type {Row} from '../../api/ui-port';
import type {RecordPort, RecordResult} from '../../api/record-port';
import {RecordPortError} from '../../api/record-port';
import {ConfirmDialog} from '../dialogs/ConfirmDialog';
import {ReadDialog} from '../dialogs/ReadDialog';
import {Feedback} from '../feedback/Feedback';
import {DetailFields} from './DetailFields';
import {SpecFields} from '../forms/SpecFields';
import {ActionRow, ActionTable} from './ActionTable';
import {ActionBridgeContext, HeaderActions, type ActionBridge} from './RecordFrame';
import {Section} from './Section';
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
  /** 진행 중인 변경 등으로 지금 [수정]을 쓸 수 없는 이유(마우스를 올리면 보인다). [복사등록]은 막지 않는다. */
  editWhy?: string;
  /** 상태를 바꾼 조치 후 목록·상세 다시 읽기. 대상이 사라진 조치(removed)는 결과 문구를 함께 넘긴다. */
  onChanged: (removedNotice?: string) => void;
  onGuard: (dirty: boolean, saving: boolean) => void;
  /** 같은 '업무 조치' 표에 이어 붙일 줄('사용 중지 · 삭제'). ActionRow로 그린다. */
  children?: React.ReactNode;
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
  /** 대상의 현재 설정값. 목록 열에 없는 값으로 조치 해당 여부를 정할 때 쓴다(appliesTo). */
  record?: Values;
  uncertain: boolean;
  /**
   * 팝업 흐름(04 U99): 머리말 대표 조치나 본문(연간 달력 등)에서 연 조치는 그 자리에서 팝업으로 입력·결과를 보인다.
   * 업무 조치 표에서 연 조치는 표 아래에 그대로 펼친다. 'result'는 실행 후 결과를 팝업으로 보여 주는 단계다.
   */
  popup: false | 'form' | 'result';
}

/**
 * 상세 맨 아래 공통 '업무 조치' 섹션. 조치를 성격별로 한 줄씩 묶고, 권한이 없는 조치는 보이지 않으며(04 U88) 상태 때문에 못 쓰는 조치는 숨기지 않고 이유를 함께 보여 준다.
 * [복사등록]·[수정]은 모든 화면에서 같은 자리(머리말 오른쪽)에 둔다.
 * 모든 조치는 [버튼 → 입력(사유·본인 확인) → 확인창 → 결과] 한 흐름이다. 결과 불명 응답은 성공으로 표시하지 않으며
 * 같은 요청을 자동 재전송하지 않는다. 일회 표시값(새 Secret 등)은 이 화면을 벗어나면 다시 볼 수 없다.
 */
export class RecordActions extends React.Component<Props, State> {
  static contextType = ActionBridgeContext;
  declare context: React.ContextType<typeof ActionBridgeContext>;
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
    uncertain: false,
    popup: false
  };
  private alive = false;
  /** 파일 칸에서 고른 파일(조치 요청에 함께 보낸다). 조치를 새로 열면 비운다. */
  private files: Record<string, File> = {};
  private first: HTMLDivElement | null = null;
  componentDidMount() {
    this.alive = true;
    this.loadLists();
    this.publish();
  }
  componentDidUpdate(prev: Props, before: State) {
    // 사용 가능 여부가 바뀌는 값(목록·대상 값·진행 중)이 바뀌었을 때만 통로를 다시 알린다(불필요한 다시 그리기 방지).
    const s = this.state;
    if (
      prev.row !== this.props.row ||
      before.lists !== s.lists ||
      before.record !== s.record ||
      before.busy !== s.busy ||
      before.action !== s.action ||
      before.uncertain !== s.uncertain
    )
      this.publish();
  }
  /** 본문 내용이 이 화면의 조치를 열 수 있게 통로를 등록한다. 규칙은 업무 조치 표와 같다(권한 없음 → 숨김, 상태 → 사유). */
  private publish() {
    const bridge: ActionBridge = {
      state: id => {
        const x = this.visible().find(a => a.id === id);
        if (!x) return 'hidden';
        if (this.state.busy || this.state.uncertain) return '처리 중입니다.';
        return x.blockedBy?.(this.props.row, this.state.lists) || '';
      },
      label: id => this.props.actions.find(a => a.id === id)?.label || id,
      start: (id, preset) => {
        const x = this.visible().find(a => a.id === id);
        if (x && !x.route && !bridge.state(id)) this.start(x, preset, true);
      }
    };
    this.context.set(bridge);
  }
  /** 권한·해당 여부로 걸러 화면에 보이는 조치(04 U88). */
  private visible = () =>
    this.props.actions.filter(x => (!x.appliesTo || x.appliesTo(this.props.row, this.state.record)) && (!x.route || this.props.navigate) && this.allowed(x));
  /** 참조 목록(선택지·다른 행 상태에 따른 사용 불가 사유 원천)을 다시 읽는다. 조치 후에도 새로 읽어 사유를 최신으로 유지한다. */
  private loadLists() {
    this.props.port
      .lists()
      .then(lists => this.alive && this.setState({lists}))
      .catch(() => undefined);
    // 값으로 판정하는 조치가 있을 때만 대상 값을 읽는다. 읽기 실패 시 그 조치는 보이지 않는다(서버가 실행 직전에 다시 판정).
    if (this.props.actions.some(a => (a.appliesTo?.length || 0) > 1))
      this.props.port
        .read(this.props.screen, this.props.row[0])
        .then(r => this.alive && this.setState({record: r.values}))
        .catch(() => undefined);
  }
  componentWillUnmount() {
    this.alive = false;
    this.context.set(null);
    this.props.onGuard(false, false);
  }
  private start = (a: ActionSpec, preset?: Readonly<Record<string, string>>, popup = false) => {
    this.files = {};
    // 확인 중 목록이 바뀌어도 사용자가 보지 않은 버전으로 조치하지 않는다.
    const snapshot = a.confirmation?.(this.props.row, this.state.lists);
    const values: Values = {...snapshot?.expected};
    for (const f of a.fields || []) values[f.key] = preset?.[f.key] ?? (typeof f.initial === 'function' ? f.initial(this.state.lists) : f.initial || '');
    this.props.onGuard(false, false);
    // 머리말 버튼에서 열어도 입력 칸이 보이도록 입력 영역으로 옮긴 뒤 첫 칸에 초점을 준다.
    this.setState(
      {
        action: snapshot ? {...a, effect: snapshot.impact + ' ' + a.effect} : a,
        values,
        errors: {},
        reason: '',
        password: '',
        error: '',
        result: null,
        popup: popup ? 'form' : false
      },
      () => {
        // 입력할 것이 없는 조회·시험(사유·본인 확인 없음)은 팝업 양식 없이 바로 실행하고 결과를 팝업으로 보인다.
        if (popup && (a.fields || []).every(f => !!preset?.[f.key]) && a.reason === false && !a.reauth && !a.danger) return this.review();
        if (!popup) this.first?.scrollIntoView({block: 'center'});
        this.first?.querySelector<HTMLElement>('input:not([disabled]), select:not([disabled]), textarea')?.focus({preventScroll: true});
      }
    );
  };
  private cancel = () => {
    this.props.onGuard(false, false);
    this.setState({action: null, confirm: false, error: '', password: '', popup: false});
  };
  private review = () => {
    const a = this.state.action;
    if (!a) return;
    const errors = validateValues(this.props.screen, a.fields || [], this.state.values, false);
    const reasonErr = a.reason === false ? '' : reasonMessage(this.state.reason);
    const passErr = a.reauth && !this.state.password ? '본인 확인을 위해 현재 비밀번호를 입력하세요.' : '';
    if (Object.keys(errors).length || reasonErr || passErr)
      this.setState({
        errors,
        error: reasonErr || passErr || '입력값을 확인하세요.'
      });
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
      const r = await this.props.port.act(this.props.screen, this.props.row[0], a.id, this.state.values, this.state.reason.trim(), this.state.password, this.files);
      if (!this.alive) return;
      this.props.onGuard(false, false);
      this.setState(st => ({busy: false, action: null, result: r, password: '', reason: '', popup: st.popup ? 'result' : false}));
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
  /** 조치 결과(문구·일회 표시값·결과 표). */
  private renderResult(result: RecordResult) {
    return (
      <>
        <Feedback kind={result.tone === 'warning' ? 'warning' : 'success'}>{result.message}</Feedback>
        {result.oneTime && (
          <div className="one-time">
            <b>{result.oneTime.label}</b> <code>{result.oneTime.value}</code>
            <button onClick={() => void navigator.clipboard?.writeText(result.oneTime!.value)}>복사</button>
            <span className="fine">지금 한 번만 표시됩니다. 화면을 벗어나면 다시 볼 수 없으니 안전한 곳에 전달하세요.</span>
          </div>
        )}
        {result.result && <DetailFields fields={result.result} />}
      </>
    );
  }
  /** 조치 입력 양식. 팝업이면 제목은 팝업 머리말에, 실행 버튼은 팝업 아래 줄([닫기] [실행])에 둔다. */
  private renderForm(a: ActionSpec, popup: boolean, formId: string) {
    const {row} = this.props;
    const {busy} = this.state;
    return (
      <div
        className="action-form"
        ref={n => {
          this.first = n;
        }}
      >
        {!popup && <h4>{a.label}</h4>}
        <p>
          {a.help} <b>결과:</b> {a.effect}
        </p>
        <form
          id={formId}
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
              inline
              screen={this.props.screen}
              fields={a.fields!}
              values={this.state.values}
              errors={this.state.errors}
              lists={this.state.lists}
              disabled={busy}
              onFile={(k, f) => {
                if (f) this.files[k] = f;
                else delete this.files[k];
              }}
              onChange={(k, v) => {
                this.props.onGuard(true, false);
                this.setState(s => ({
                  values: {...s.values, [k]: v},
                  errors: {...s.errors, [k]: ''},
                  error: ''
                }));
              }}
            />
          )}
          <div className="form-grid">
            {a.reason !== false && (
              <label className="wide">
                처리 사유 <small>500자 이내</small>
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
                본인 확인 <small>내 비밀번호</small>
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
          {!popup && (
            <div className="action-buttons end">
              <button type="button" onClick={this.cancel} disabled={busy}>
                취소
              </button>
              <button type="submit" className={a.danger ? 'danger' : 'primary'} disabled={busy}>
                {a.label}
              </button>
            </div>
          )}
        </form>
      </div>
    );
  }
  render() {
    const {row, actions} = this.props;
    const {action: a, busy, result} = this.state;
    // 권한이 없는 조치는 목록에서 뺀다(04 U88). 남은 조치 중 상태 때문에 못 쓰는 것만 비활성 + 이유로 보인다.
    const shown = this.visible();
    const canEdit = !!this.props.onEdit && this.allowed('edit');
    // 본문 전용 조치(content)는 그 본문의 도구 줄에만 두고 업무 조치 표에서는 뺀다(04 U99).
    const tabled = shown.filter(x => !x.content);
    const groups = [...new Set(tabled.map(x => x.group))];
    const header = canEdit && (
      <HeaderActions>
        <button disabled={busy || !!a} onClick={() => this.props.onEdit!('copy')}>
          복사등록
        </button>
        <button
          className="primary"
          disabled={busy || !!a || !!this.props.editWhy}
          title={this.props.editWhy || undefined}
          onClick={() => this.props.onEdit!('edit')}
        >
          수정
        </button>
      </HeaderActions>
    );
    if (!tabled.length && !this.props.children && !result && !this.state.popup && !a) return header || null;
    return (
      <Section title="업무 조치">
        {header}
        {result && !this.state.popup && this.renderResult(result)}
        {this.state.uncertain && <Feedback kind="warning">처리 결과 미확인 · 목록을 다시 조회하세요.</Feedback>}
        <ActionTable>
          {groups.map(g => {
            const items = tabled.filter(x => x.group === g).map(x => [x, x.blockedBy?.(row, this.state.lists) || ''] as const);
            return (
              <ActionRow key={g} name={g} blocked={items.map(([x, why]) => [x.label, why])}>
                {items.map(([x, block]) => (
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
                ))}
              </ActionRow>
            );
          })}
          {this.props.children}
        </ActionTable>
        {a && !this.state.popup && this.renderForm(a, false, 'action-form-inline')}
        {this.state.popup === 'form' && a && (
          <ReadDialog
            title={a.label}
            onClose={this.cancel}
            footerEnd={
              <button type="submit" form="action-form-popup" className={a.danger ? 'danger' : 'primary'} disabled={busy}>
                {a.label}
              </button>
            }
          >
            {this.renderForm(a, true, 'action-form-popup')}
          </ReadDialog>
        )}
        {this.state.popup === 'result' && result && (
          <ReadDialog title="처리 결과" onClose={() => this.setState({popup: false})}>
            {this.renderResult(result)}
          </ReadDialog>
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
      </Section>
    );
  }
}
