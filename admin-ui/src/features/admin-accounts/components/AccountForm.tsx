import * as React from 'react';
import {SetupLinkDialog} from './SetupLinkDialog';
import type {AccountSetupPolicy} from '../../../shared/api/contracts/admin-account';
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
  AccountSecurity,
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
  onExit: (changed: boolean, notice?: string) => void;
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
  policy?: AccountSetupPolicy;
  password?: string;
  setupToken?: string;
  uncertain?: boolean;
}
const today = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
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
 * 복사등록은 원본의 개인정보·권한 그룹을 조회하지 않고 새 계정의 기본값으로 시작한다.
 */
export class AccountForm extends React.Component<Props, State> {
  state: State = {draft: null, revision: 0, groups: [], errors: {}, error: '', confirm: false, busy: false, locked: '', dirty: false};
  /** 최초 표시값과 변경값을 구분한다. 타인의 가린 값은 저장 요청에서 제외한다. */
  private original?: AccountSecurity;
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
      const [groups, source, policy] = await Promise.all([
        this.props.port.groups(),
        this.props.intent === 'edit' && this.props.source ? this.props.port.read(this.props.source) : Promise.resolve(null),
        this.props.intent !== 'edit' ? this.props.port.policy?.() : undefined
      ]);
      if (!this.alive) return;
      let draft = blank(),
        locked = '';
      if (source && this.props.intent === 'edit') {
        this.original = source;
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
          ? '본인 계정의 권한 그룹·사용 여부·기간은 다른 시스템 관리자가 변경합니다.'
          : source.lastAdministrator
            ? '마지막 시스템 관리자의 권한 그룹·사용 여부·기간은 변경할 수 없습니다.'
            : '';
      }
      this.setState({groups, draft, policy, revision: source?.revision || 0, locked}, () => this.heading?.focus());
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
    if (!d || this.state.uncertain || this.state.busy) return;
    if (d.enabled && this.state.policy?.handover && !this.state.policy.canHandOver) {
      this.setState({error: '직접 전달에는 사용자 관리의 조치 권한이 필요합니다. 미사용으로 등록한 뒤 권한자에게 발급을 요청하세요.'});
      return;
    }
    const errors = validateDraft(d, this.props.intent !== 'edit', this.original, this.state.policy?.handover);
    if (Object.keys(errors).length) this.setState({errors, error: '입력값을 확인하세요.'});
    else this.setState({confirm: true});
  };
  private save = async () => {
    const d = this.state.draft;
    if (!d || this.state.busy) return;
    this.props.onGuard(true, true);
    const password = d.enabled && this.state.policy?.handover ? this.state.password : undefined;
    this.setState({busy: true, confirm: false, password: ''});
    try {
      const result = await this.props.port.save(this.props.intent === 'edit' ? this.props.source! : null, d, this.state.revision, this.original, password);
      if (!this.alive) return;
      this.props.onGuard(false, false);
      if (result.setupToken) {
        this.setState({setupToken: result.setupToken, dirty: false});
        return;
      }
      this.props.onExit(true, [result.message, result.delivery].filter(Boolean).join(' '));
    } catch (e) {
      if (!this.alive) return;
      this.props.onGuard(true, false);
      this.setState({
        busy: false,
        uncertain: !(e instanceof AdminAccountError),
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
    const assignmentLocked = !!locked || (!!this.original && !this.original.permissions.includes('admin.role.assign'));
    if (this.state.setupToken && d)
      return <SetupLinkDialog login={d.loginId} token={this.state.setupToken}
        onClose={() => this.props.onExit(true, '사용자를 등록했습니다.')} />;
    const direct = !!(d?.enabled && this.state.policy?.handover);
    const delivery = !d?.enabled ? '사용 재개 후 비밀번호 초기화로 설정 링크를 발급하세요.'
      : direct ? '본인 확인 후 직접 전달할 비밀번호 설정 링크를 한 번 표시합니다.'
      : '입력한 이메일로 비밀번호 설정 링크를 보냅니다.';
    const creating = this.props.intent !== 'edit';
    const subject = this.props.intent === 'edit' ? '사용자 수정' : this.props.intent === 'copy' ? '사용자 복사등록' : '사용자 등록';
    const title = this.props.intent === 'edit' && d ? `${subject} · ${d.loginId}` : subject;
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
            <button className="primary" type="submit" form="account-form" disabled={!d || busy || !!this.state.uncertain || (!creating && !this.state.dirty)}
              title={!creating && !this.state.dirty ? '변경한 내용이 없습니다.' : undefined}>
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
                  ? delivery + (this.state.policy?.optionalMfa ? ' 인증 앱은 [내 계정]에서 등록할 수 있습니다.' : ' 첫 로그인 때 인증 앱을 등록합니다.')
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
              {this.input('email', '이메일', {required: this.props.intent !== 'edit' && d.enabled && !direct,
                hint: this.props.intent !== 'edit' && d.enabled && !direct ? '비밀번호 설정 링크를 받습니다.' : '연락처가 없으면 비워 두세요.', type: 'email', max: 254})}
              {this.input('phone', '휴대폰', {max: 32, placeholder: '010-1234-5678'})}
            </FormSection>
            <FormSection title="권한" note={locked || undefined}>
              <label className={this.state.errors.group ? 'invalid' : ''}>
                권한 그룹
                <select
                  aria-label="권한 그룹"
                  aria-required={!assignmentLocked}
                  value={d.group}
                  disabled={busy || assignmentLocked}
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
                  disabled={busy || !!locked || !!(this.original?.enabled && !this.original.permissions.includes('admin.stop'))}
                  onChange={e => this.set('enabled', e.target.value === 'Y')}
                >
                  <CodeOptions group="USE_YN" />
                </select>
              </label>
              {this.input('validFrom', '권한 시작일', {required: true, type: 'date', disabled: assignmentLocked})}
              {this.input('validTo', '권한 종료일', {hint: '종료일 0시부터 권한이 만료됩니다. 비우면 종료일이 없습니다.', type: 'date', disabled: assignmentLocked})}
            </FormSection>
          </form>
        )}
        {d && this.state.error && <Feedback kind="error">{this.state.error}</Feedback>}
        {this.state.confirm && d && (
          <ConfirmDialog
            title={`${subject} 확인`}
            message={
              creating
                ? `${d.name} (${d.loginId}) 계정을 ${groups.find(g => g.id === d.group)?.name || d.group} 권한으로 등록합니다. ${delivery}`
                : `${d.name} (${d.loginId}) 계정 정보를 저장합니다. 권한 그룹·사용 여부 변경은 로그인 세션에 즉시 반영됩니다.`
            }
            details={direct && <label>본인 확인 비밀번호
              <input type="password" autoComplete="current-password" aria-required="true"
                value={this.state.password || ''} onChange={e => this.setState({password: e.target.value})} />
            </label>}
            confirmDisabled={direct && !this.state.password}
            confirmLabel="저장"
            busy={busy}
            onCancel={() => this.setState({confirm: false, password: ''})}
            onConfirm={() => void this.save()}
          />
        )}
      </RecordFrame>
    );
  }
}
