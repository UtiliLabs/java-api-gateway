import * as React from 'react';
import {DateField} from '../../../shared/ui/forms/DateField';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {FormSection} from '../../../shared/ui/forms/FormParts';
import {IdField} from '../../../shared/ui/forms/IdField';
import {RequiredNote} from '../../../shared/ui/forms/RequiredNote';
import {
  AccountDraft,
  AdminAccountError,
  AdminAccountPort,
  RoleGroupOption,
  validateDraft
} from '../model/admin-account-contract';

interface Props {
  port: AdminAccountPort;
  intent: 'create' | 'edit' | 'copy';
  /** 수정·복사 원본 로그인 ID. */
  source?: string;
  /** 저장 완료(changed=true) 또는 취소 후 이전 화면 복귀. */
  onExit: (changed: boolean) => void;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (action: () => void) => void;
}
interface State {
  draft: AccountDraft | null;
  revision: number;
  groups: readonly RoleGroupOption[];
  errors: Partial<Record<keyof AccountDraft, string>>;
  error: string;
  confirm: boolean;
  busy: boolean;
  /** 본인·마지막 시스템 관리자는 권한 그룹·사용 여부를 바꿀 수 없다. */
  locked: string;
  dirty: boolean;
}
const today = () => new Date().toISOString().slice(0, 10);
const blank = (): AccountDraft => ({
  loginId: '',
  name: '',
  employeeNo: '',
  email: '',
  phone: '',
  department: '',
  group: '',
  validFrom: today(),
  validTo: '',
  enabled: true
});

/**
 * 관리자 계정 등록·수정·복사등록(02 ADM-09·10·14·COPY, UI-19-01·02).
 * 비밀번호는 입력받지 않는다. 신규 계정은 저장 후 일회용 설정 링크로 본인이 직접 정한다.
 * 복사등록은 권한 그룹·부서 등 비민감 기본값만 복사하고 개인정보·로그인 ID는 비워 둔다.
 */
export class AccountForm extends React.Component<Props, State> {
  state: State = {draft: null, revision: 0, groups: [], errors: {}, error: '', confirm: false, busy: false, locked: '', dirty: false};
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
    try {
      const [groups, source] = await Promise.all([
        this.props.port.groups(),
        this.props.source ? this.props.port.read(this.props.source) : Promise.resolve(null)
      ]);
      if (!this.alive) return;
      let draft = blank(),
        locked = '';
      if (source && this.props.intent === 'edit') {
        draft = {
          loginId: source.loginId,
          name: source.name,
          employeeNo: source.employeeNo,
          email: source.email,
          phone: source.phone,
          department: source.department,
          group: source.group,
          validFrom: source.validFrom,
          validTo: source.validTo,
          enabled: source.enabled
        };
        locked = source.self
          ? '본인 계정의 권한 그룹·사용 여부는 다른 시스템 관리자가 변경합니다.'
          : source.lastAdministrator
            ? '마지막 시스템 관리자의 권한 그룹·사용 여부는 변경할 수 없습니다.'
            : '';
      } else if (source) draft = {...blank(), group: groups.some(g => g.id === source.group && g.enabled && g.assignable) ? source.group : '', department: source.department, validTo: source.validTo};
      this.setState({groups, draft, revision: source?.revision || 0, locked}, () => this.heading?.focus());
    } catch (e) {
      if (this.alive) this.setState({error: e instanceof Error ? e.message : '입력 화면을 열지 못했습니다.'});
    }
  };
  private set = <K extends keyof AccountDraft>(key: K, value: AccountDraft[K]) => {
    this.props.onGuard(true, false);
    this.setState(s => ({
      draft: s.draft ? {...s.draft, [key]: value} : null,
      errors: {...s.errors, [key]: undefined},
      error: '',
      dirty: true
    }));
  };
  private review = () => {
    const d = this.state.draft;
    if (!d) return;
    const errors = validateDraft(d, this.props.intent !== 'edit');
    if (Object.keys(errors).length) this.setState({errors, error: '입력값을 확인하세요.'});
    else this.setState({confirm: true});
  };
  private save = async () => {
    const d = this.state.draft;
    if (!d || this.state.busy) return;
    this.props.onGuard(true, true);
    this.setState({busy: true, confirm: false});
    try {
      await this.props.port.save(this.props.intent === 'edit' ? this.props.source! : null, d, this.state.revision);
      if (!this.alive) return;
      this.props.onGuard(false, false);
      this.props.onExit(true);
    } catch (e) {
      if (!this.alive) return;
      this.props.onGuard(true, false);
      this.setState({
        busy: false,
        error:
          e instanceof AdminAccountError
            ? e.message
            : '저장 결과를 확인하지 못했습니다. 목록에서 계정을 다시 조회해 반영 여부를 확인하세요.'
      });
    }
  };
  private cancel = () => this.props.requestLeave(() => this.props.onExit(false));
  private input(key: keyof AccountDraft, label: string, opts: {hint?: string; type?: string; disabled?: boolean; max?: number; placeholder?: string; required?: boolean} = {}) {
    const d = this.state.draft!;
    const err = this.state.errors[key];
    if (opts.type === 'date')
      return (
        <label className={err ? 'invalid' : ''}>
          {label}
          <DateField
            kind="date"
            label={label}
            value={String(d[key])}
            required={!!opts.required && !opts.disabled}
            invalid={!!err}
            disabled={this.state.busy || opts.disabled}
            onChange={v => this.set(key, v as never)}
          />
          {opts.hint && <small className="fine">{opts.hint}</small>}
          {err && <span className="field-error">{err}</span>}
        </label>
      );
    return (
      <label className={err ? 'invalid' : ''}>
        {label}
        <input
          aria-label={label}
          aria-invalid={!!err}
          aria-required={!!opts.required && !opts.disabled}
          type={opts.type || 'text'}
          value={String(d[key])}
          maxLength={opts.max}
          placeholder={opts.placeholder}
          disabled={this.state.busy || opts.disabled}
          onChange={e => this.set(key, e.target.value as never)}
        />
        {opts.hint && <small className="fine">{opts.hint}</small>}
        {err && <span className="field-error">{err}</span>}
      </label>
    );
  }
  render() {
    const {draft: d, groups, busy, locked} = this.state;
    const creating = this.props.intent !== 'edit';
    const title = this.props.intent === 'edit' ? '관리자 계정 수정' : this.props.intent === 'copy' ? '관리자 계정 복사등록' : '관리자 계정 등록';
    return (
      <RecordFrame
        title={title}
        label={title}
        headingRef={n => {
          this.heading = n;
        }}
        actions={
          <button onClick={this.cancel} disabled={busy}>
            취소
          </button>
        }
        footer={
          <>
            <button onClick={this.cancel} disabled={busy}>
              취소
            </button>
            <div className="grow" />
            <button className="primary" type="submit" form="account-form" disabled={!d || busy || (!creating && !this.state.dirty)}>
              저장
            </button>
          </>
        }
      >
        {!d ? (
          this.state.error ? <Feedback kind="error">{this.state.error}</Feedback> : <p className="section-note">불러오는 중…</p>
        ) : (
          <form
            id="account-form"
            noValidate
            onSubmit={e => {
              e.preventDefault();
              this.review();
            }}
          >
            <RequiredNote
              text={
                creating
                  ? '저장하면 입력한 이메일로 비밀번호 설정 링크(30분 유효)를 보냅니다. 첫 로그인 때 비밀번호와 OTP를 등록합니다.'
                  : '로그인 ID는 바꿀 수 없습니다. 비밀번호·MFA 초기화는 상세의 [업무 조치]에서 합니다.'
              }
            />
            <FormSection title="기본 정보">
              <IdField
                screen="admin-accounts"
                value={d.loginId}
                disabled={!creating || busy}
                showError={!!this.state.errors.loginId}
                onChange={v => this.set('loginId', v)}
              />
              {this.input('name', '직원명', {required: true, max: 80})}
              {this.input('employeeNo', '사번', {required: true, hint: '중복 불가', max: 64, placeholder: 'E2026-0412'})}
              {this.input('department', '부서', {max: 80, placeholder: '주문플랫폼팀'})}
              {this.input('email', '이메일', {required: true, hint: '비밀번호 설정 링크를 받습니다.', type: 'email', max: 254})}
              {this.input('phone', '휴대폰', {max: 32, placeholder: '010-1234-5678'})}
            </FormSection>
            <FormSection title="권한" note={locked || undefined}>
              <label className={this.state.errors.group ? 'invalid' : ''}>
                권한 그룹
                <select
                  aria-label="권한 그룹"
                  aria-required={!locked}
                  value={d.group}
                  disabled={busy || !!locked}
                  onChange={e => this.set('group', e.target.value)}
                >
                  <option value="">선택하세요</option>
                  {groups.map(g => (
                    <option key={g.id} value={g.id} disabled={!g.enabled || !g.assignable}>
                      {g.name} ({g.id}){!g.enabled ? ' · 미사용' : g.assignable ? '' : ' · 내 권한보다 넓음'}
                    </option>
                  ))}
                </select>
                <small className="fine">메뉴·버튼 권한은 [권한 그룹 관리]에서 정합니다.</small>
                {this.state.errors.group && <span className="field-error">{this.state.errors.group}</span>}
              </label>
              <label>
                사용 여부
                <select
                  aria-label="사용 여부"
                  aria-required={!locked}
                  value={d.enabled ? 'Y' : 'N'}
                  disabled={busy || !!locked}
                  onChange={e => this.set('enabled', e.target.value === 'Y')}
                >
                  <CodeOptions group="USE_YN" />
                </select>
              </label>
              {this.input('validFrom', '권한 시작일', {required: true, type: 'date'})}
              {this.input('validTo', '권한 종료일', {hint: '비우면 종료일이 없습니다. 파견·외주 인력은 계약 종료일을 넣습니다.', type: 'date'})}
            </FormSection>
          </form>
        )}
        {d && this.state.error && <Feedback kind="error">{this.state.error}</Feedback>}
        {this.state.confirm && d && (
          <ConfirmDialog
            title={`${title} 확인`}
            message={
              creating
                ? `${d.name} (${d.loginId}) 계정을 ${groups.find(g => g.id === d.group)?.name || d.group} 권한으로 등록하고 ${d.email}(으)로 비밀번호 설정 링크를 보냅니다.`
                : `${d.name} (${d.loginId}) 계정 정보를 저장합니다. 권한 그룹·사용 여부 변경은 로그인 세션에 즉시 반영됩니다.`
            }
            confirmLabel="저장"
            busy={busy}
            onCancel={() => this.setState({confirm: false})}
            onConfirm={() => void this.save()}
          />
        )}
      </RecordFrame>
    );
  }
}
