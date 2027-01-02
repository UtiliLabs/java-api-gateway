import * as React from 'react';
import {ConfirmDialog} from '../dialogs/ConfirmDialog';
import {Feedback} from '../feedback/Feedback';
import {RecordFrame} from '../pages/RecordFrame';
import type {RecordPort, SaveFollowUp} from '../../api/record-port';
import {RecordPortError} from '../../api/record-port';
import {RequiredNote} from './RequiredNote';
import {SpecFields, describeReference} from './SpecFields';
import {FieldSpec, Lists, ScreenSpec, Values, applyDerived, optionsOf, validateValues, visibleFields} from './record-spec';
import {CodeBook, CodeBookContext} from '../../codes/code-book';

interface Props {
  screen: string;
  title: string;
  spec: ScreenSpec;
  port: RecordPort;
  intent: 'create' | 'edit' | 'copy';
  source?: string;
  /** 유형별 등록(점검 등록·긴급 차단 등)의 고정 기본값과 제목. */
  variant?: {label: string; preset?: Values; title?: string; danger?: boolean};
  /** 양식을 닫는다. 저장했으면 changed=true와 안내 문구, 저장한 항목 ID(새로 연 상세에 쓴다)를 준다. */
  onExit: (changed: boolean, notice?: string, savedId?: string) => void;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (action: () => void) => void;
  /**
   * 승인 대상 메뉴에서 저장과 함께 이어 처리할 단계(04 U54). 기능별 권한과 정책이 모두 허용할 때만 즉시 승인한다.
   * 권한 판정은 화면 조립부가 하고 서버가 저장 시 다시 확인한다.
   */
  approval?: {required:boolean; instant:boolean; separateApply:boolean};
  followUp?: {mode: SaveFollowUp; label: string};
  /** 이미 진행 중인 변경을 이어서 고치는가. 저장하면 승인부터 다시 받는다고 알린다. */
  continuing?: boolean;
}
interface State {
  /** 이번 저장에 이어 처리할 단계(없으면 저장만). */
  follow?: SaveFollowUp;
  values: Values | null;
  lists: Lists;
  existing: readonly string[];
  errors: Record<string, string>;
  error: string;
  confirm: boolean;
  busy: boolean;
  dirty: boolean;
  revision: number;
}

/**
 * 명세 기반 공통 등록·수정·복사등록 화면. 메뉴마다 입력 칸만 명세로 다르고
 * [입력 → 저장 → 확인 → 결과 → 원래 화면 복귀] 흐름·문구·검증 방식은 모든 메뉴가 같다.
 * 승인 대상 메뉴는 저장한 뒤 승인·적용해야 운영에 반영됨을 맨 위 한 줄로 알린다.
 */
export class SpecForm extends React.Component<Props, State> {
  static contextType = CodeBookContext;
  declare context: CodeBook;
  state: State = {values: null, lists: {}, existing: [], errors: {}, error: '', confirm: false, busy: false, dirty: false, revision: 0};
  private alive = false;
  private heading: HTMLHeadingElement | null = null;
  componentDidMount() {
    this.alive = true;
    void this.load();
  }
  componentWillUnmount() {
    this.alive = false;
    this.props.onGuard(false, false);
  }
  private load = async () => {
    const {port, screen, source, intent, spec, variant} = this.props;
    try {
      const [lists, existing, current] = await Promise.all([
        port.lists(screen),
        port.ids(screen),
        source ? port.read(screen, source) : Promise.resolve(null)
      ]);
      if (!this.alive) return;
      const fields = spec.form || [];
      const values: Values = {};
      for (const f of fields) {
        const init = typeof f.initial === 'function' ? f.initial(lists) : f.initial;
        const saved = intent === 'copy' && f.resetOnCopy ? undefined : current?.values[f.key];
        values[f.key] = saved ?? init ?? '';
      }
      if (intent === 'copy') {
        // 복사등록: ID·비밀·파일은 비우고 일반 설정만 복사한다.
        for (const f of fields) if (f.kind === 'id' || f.kind === 'secret' || f.kind === 'file') values[f.key] = '';
        const name = fields.find(f => f.key === 'name');
        if (name && values.name) values.name = values.name + ' (복사)';
      }
      Object.assign(values, variant?.preset || {});
      this.setState({values: applyDerived(fields, values, lists), lists, existing, revision: current?.revision || 0}, () => this.heading?.focus());
    } catch (e) {
      if (this.alive) this.setState({error: e instanceof Error ? e.message : '입력 화면을 열지 못했습니다.'});
    }
  };
  /** 등록 목록에서 고르는 칸(공통 코드가 아닌 선택). */
  private isReference = (f: FieldSpec) => (f.kind === 'select' || f.kind === 'multi') && !f.codeGroup;
  private change = (key: string, value: string) => {
    this.props.onGuard(true, false);
    this.setState(s => {
      if (!s.values) return null;
      // 다른 칸에서 정해지는 값(derive)은 입력이 바뀔 때마다 다시 계산한다(04 U89).
      const next = applyDerived(this.props.spec.form || [], {...s.values, [key]: value}, s.lists);
      // 대상 구분처럼 다른 칸의 후보를 바꾸는 값이 바뀌면, 새 후보에 없는 종속 선택값을 비운다(이전 대상이 몰래 저장되지 않게).
      for (const f of visibleFields(this.props.spec.form || [], next))
        if (f.key !== key && f.kind === 'select' && this.isReference(f) && next[f.key] && f.options) {
          const before = optionsOf(f, s.lists, this.context, s.values);
          const after = optionsOf(f, s.lists, this.context, next);
          if (before.includes(next[f.key]) && !after.includes(next[f.key])) next[f.key] = '';
        }
      return {...s, values: next, errors: {...s.errors, [key]: ''}, error: '', dirty: true};
    });
  };
  /** 등록 목록 선택 칸의 값이 실제 후보인지 확인한다(미확정 입력·사라진 대상 저장 방지). 서버도 다시 검증한다. */
  private referenceErrors = (v: Values) => {
    const e: Record<string, string> = {};
    for (const f of visibleFields(this.props.spec.form || [], v)) {
      if (!this.isReference(f) || !(v[f.key] || '').trim()) continue;
      const opts = optionsOf(f, this.state.lists, this.context, v);
      const bad = (f.kind === 'multi' ? v[f.key].split(', ') : [v[f.key]]).filter(x => x && !opts.includes(x));
      if (bad.length) e[f.key] = `'${bad[0]}'은(는) 고를 수 있는 등록 항목이 아닙니다. 목록에서 선택하세요.`;
    }
    return e;
  };
  private review = () => {
    const v = this.state.values;
    if (!v) return;
    const errors = {...this.referenceErrors(v), ...validateValues(this.props.screen, this.props.spec.form || [], v, this.props.intent !== 'edit')};
    const keys = Object.keys(errors);
    if (keys.length) {
      this.setState({errors, error: `입력값을 확인하세요(${keys.length}건).`});
      document.querySelector<HTMLElement>(`[aria-label="${(this.props.spec.form || []).find(f => f.key === keys[0])?.label}"]`)?.focus();
    } else this.setState({confirm: true});
  };
  private save = async () => {
    const v = this.state.values;
    if (!v || this.state.busy) return;
    this.props.onGuard(true, true);
    this.setState({busy: true, confirm: false});
    try {
      const shown = Object.fromEntries(visibleFields(this.props.spec.form || [], v).map(f => [f.key, v[f.key] ?? '']));
      const r = await this.props.port.save(this.props.screen, this.props.intent === 'edit' ? this.props.source! : null, shown, this.state.revision,
        this.state.follow, this.props.intent === 'copy' ? this.props.source : undefined);
      if (!this.alive) return;
      this.props.onGuard(false, false);
      this.props.onExit(true, r.message, String(shown.id || this.props.source || ''));
    } catch (e) {
      if (!this.alive) return;
      this.props.onGuard(true, false);
      this.setState({
        busy: false,
        error: e instanceof RecordPortError ? e.message : '저장 결과를 확인하지 못했습니다. 목록을 다시 조회해 반영 여부를 확인하세요.'
      });
    }
  };
  render() {
    const {spec, intent, title, variant} = this.props;
    const {values, busy} = this.state;
    const mode = intent === 'edit' ? '수정' : intent === 'copy' ? '복사등록' : '등록';
    // 'Client 관리 등록'이 아니라 'Client 등록'처럼 대상 이름 + 동작으로 쓴다.
    const subject = variant?.title || `${title.replace(/ 관리$/, '')} ${mode}`;
    // 수정은 어느 대상을 고치는지 제목에서 바로 보이게 ID를 붙인다(상세 제목과 같은 ID).
    const heading = intent === 'edit' ? `${subject} · ${this.props.source}` : subject;
    const policy = this.props.approval;
    const guidance = !policy ? '현재 결재 조건을 확인하세요.' : policy.required
      ? '승인 후 적용해야 운영에 반영됩니다.' : policy.separateApply
        ? '저장 후 동기화 권한에 따라 반영을 요청합니다.' : '저장하면 모든 인스턴스에 바로 반영됩니다.';
    const saveLabel = spec.approval ? '저장' : variant?.label || '저장';
    const follow = spec.approval ? this.props.followUp : undefined;
    const confirmLabel = this.state.follow && follow ? follow.label : saveLabel;
    // 반영 절차는 한 줄로만 알리고 자세한 설명은 [도움말]에 둔다(04 U49).
    const note = [
      this.props.continuing ? '진행 중인 변경을 이어서 고칩니다.' : '',
      spec.description,
      spec.approval ? guidance : ''
    ]
      .filter(Boolean)
      .join(' ');
    return (
      <RecordFrame
        label={heading}
        title={heading}
        headingRef={n => {
          this.heading = n;
        }}
        actions={
          <button disabled={busy} onClick={() => this.props.requestLeave(() => this.props.onExit(false))}>
            취소
          </button>
        }
        footer={
          <>
            <button disabled={busy} onClick={() => this.props.requestLeave(() => this.props.onExit(false))}>
              취소
            </button>
            <div className="grow" />
            {!follow && (!spec.approval || policy?.required===false) && <button
              className={variant?.danger ? 'danger' : 'primary'}
              type="submit"
              form="spec-form"
              onClick={() => this.setState({follow: undefined})}
              disabled={!values || busy || (intent === 'edit' && !this.state.dirty)}
              title={intent === 'edit' && !this.state.dirty ? '변경한 내용이 없습니다.' : undefined}
            >
              {saveLabel}
            </button>}
            {follow && (
              <button
                className="primary"
                disabled={!values || busy || (intent === 'edit' && !this.state.dirty)}
                title={follow.mode === 'instant' ? '저장과 동시에 승인합니다. 동기화 권한이 있으면 함께 반영을 요청합니다.' : '저장과 동시에 승인을 신청합니다.'}
                onClick={() => this.setState({follow: follow.mode}, this.review)}
              >
                {follow.label}
              </button>
            )}
          </>
        }
      >
        {!values ? (
          this.state.error ? <Feedback kind="error">{this.state.error}</Feedback> : <p className="section-note">불러오는 중…</p>
        ) : (
          <form
            id="spec-form"
            noValidate
            onSubmit={e => {
              e.preventDefault();
              if (follow) this.setState({follow:follow.mode},this.review);
              else if (!spec.approval || policy?.required===false) this.review();
            }}
          >
            <RequiredNote text={note} />
            <SpecFields
              screen={this.props.screen}
              fields={spec.form || []}
              values={values}
              errors={this.state.errors}
              lists={this.state.lists}
              editing={intent === 'edit'}
              disabled={busy}
              existingIds={this.state.existing}
              onChange={this.change}
            />
          </form>
        )}
        {values && this.state.error && <Feedback kind="error">{this.state.error}</Feedback>}
        {this.state.confirm && values && (
          <ConfirmDialog
            title={`${subject} 확인`}
            message={
              `${values.id || values[Object.keys(values)[0]] || ''} ${values.name ? '· ' + values.name : ''} 을(를) ${mode}합니다. ` +
              // 고른 등록 대상은 최종 ID와 이름을 확인창에 다시 보인다(입력란과 저장 값 대조).
              visibleFields(spec.form || [], values)
                .filter(f => f.kind === 'select' && this.isReference(f) && values[f.key])
                .map(f => `${f.label}: ${values[f.key]}${describeReference(this.state.lists, values[f.key]) ? ' · ' + describeReference(this.state.lists, values[f.key]) : ''}. `)
                .join('') +
              (spec.approval ? guidance : '저장 즉시 반영됩니다.')
            }
            confirmLabel={confirmLabel}
            busy={busy}
            onCancel={() => this.setState({confirm: false})}
            onConfirm={() => void this.save()}
          />
        )}
      </RecordFrame>
    );
  }
}
