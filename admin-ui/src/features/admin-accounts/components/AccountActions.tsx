import * as React from 'react';
import {SetupLinkDialog} from './SetupLinkDialog';
import {ActionRow, ActionTable} from '../../../shared/ui/pages/ActionTable';
import {HeaderActions} from '../../../shared/ui/pages/RecordFrame';
import {Section} from '../../../shared/ui/pages/Section';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {ReadDialog} from '../../../shared/ui/dialogs/ReadDialog';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {
  AccountAction,
  personalFields,
  type PersonalField,
  AccountSecurity,
  AdminAccountPort,
  AdminAccountError,
  accountActions,
  actionBlock,
  reasonError
} from '../model/admin-account-contract';

interface Props {
  port: AdminAccountPort;
  loginId: string;
  revision?: number;
  /** 상세 → 수정/복사등록 입력 화면 열기. 권한이 없으면 버튼을 표시하지 않는다. */
  onEdit?: (intent: 'edit' | 'copy') => void;
  /** 조치 완료 후 목록·상세 재조회 요청. */
  onChanged: () => void;
  onGuard: (dirty: boolean, saving: boolean) => void;
}
interface State {
  security: AccountSecurity | null;
  error: string;
  /** 사유·본인 확인을 입력 중인 조치. */
  action: AccountAction | null;
  fields: PersonalField[];
  reason: string;
  password: string;
  fieldError: string;
  confirm: boolean;
  busy: boolean;
  result: string;
  delivery: string;
  setupToken?: string;
  /** 개인정보 조회 결과. 화면을 닫거나 다른 조치를 시작하면 폐기한다. */
  revealed: readonly (readonly [string, string])[] | null;
  uncertain: boolean;
}

/** 조치 묶음. 같은 성격끼리 모아 운영자가 버튼 이름만 보고 결과를 예측할 수 있게 한다. */
const groups: readonly {title: string; actions: readonly AccountAction[]}[] = [
  {title: '로그인 문제 해결', actions: ['unlock', 'password-reset', 'mfa-reset', 'session-revoke']},
  {title: '계정 상태', actions: ['disable', 'enable', 'retire']},
  {title: '개인정보', actions: ['reveal']}
];

/**
 * 관리자 계정 상세 맨 아래의 업무 조치(02 ADM-05~08·ENABLE·12·16, UI-19-03~05).
 * 모든 조치는 [버튼 → 입력 팝업(사유·본인 비밀번호) → 확인창 → 결과] 한 흐름으로 동작한다.
 * 결과를 알 수 없는 응답은 성공으로 표시하지 않고 재조회를 안내하며, 같은 요청을 자동 재전송하지 않는다.
 */
export class AccountActions extends React.Component<Props, State> {
  state: State = {
    security: null,
    error: '',
    action: null,
    fields: [],
    reason: '',
    password: '',
    fieldError: '',
    confirm: false,
    busy: false,
    result: '',
    delivery: '',
    revealed: null,
    uncertain: false
  };
  private alive = false;
  private loadId = 0;
  componentDidMount() {
    this.alive = true;
    void this.load();
  }
  componentDidUpdate(prev: Props) {
    if (prev.loginId !== this.props.loginId || prev.revision !== this.props.revision) {
      // 상세 재조회 시 이전 권한으로 열린 원문은 즉시 폐기한다.
      this.setState({revealed: null, result: ''});
      void this.load();
    }
  }
  componentWillUnmount() {
    this.alive = false;
    this.props.onGuard(false, false);
  }
  private load = async () => {
    const id = ++this.loadId;
    try {
      const security = await this.props.port.read(this.props.loginId);
      if (this.alive && id === this.loadId) this.setState({security, error: '', uncertain: false});
    } catch (e) {
      if (this.alive && id === this.loadId) this.setState({security: null, error: e instanceof Error ? e.message : '계정 상태를 조회하지 못했습니다.'});
    }
  };
  private start = (action: AccountAction) => {
    this.props.onGuard(false, false);
    this.setState({action, fields: [], reason: '', password: '', fieldError: '', result: '', delivery: '', revealed: null, error: ''});
  };
  private cancel = () => {
    this.props.onGuard(false, false);
    this.setState({action: null, reason: '', password: '', fieldError: '', confirm: false});
  };
  /** 입력을 확인한 뒤에만 확인창을 연다. 확인창의 [취소]는 입력값을 보존한다. */
  private review = () => {
    const err = (this.state.action === 'reveal' && !this.state.fields.length ? '조회할 개인정보 항목을 선택하세요.' : '') ||
      reasonError(this.state.reason) || (!this.state.password ? '본인 확인을 위해 현재 비밀번호를 입력하세요.' : '');
    if (err) this.setState({fieldError: err});
    else this.setState({fieldError: '', confirm: true});
  };
  private run = async () => {
    const {action, reason, password, security} = this.state;
    if (!action || !security || this.state.busy) return;
    this.props.onGuard(true, true);
    this.setState({busy: true, confirm: false});
    try {
      const revision = this.props.revision;
      const r = await this.props.port.act(security.loginId, action, reason.trim(), password, security.revision,
        action === 'reveal' ? this.state.fields : undefined);
      if (!this.alive) return;
      this.props.onGuard(false, false);
      this.setState({
        busy: false,
        action: null,
        reason: '',
        password: '',
        result: r.message,
        setupToken: r.setupToken,
        delivery: r.delivery || '',
        revealed: revision === this.props.revision ? r.revealed || null : null
      });
      // 갱신으로 상세가 닫혀도 발급 응답을 잃지 않도록 직접 전달 창을 닫은 뒤 갱신한다.
      if (r.setupToken) return;
      if (action !== 'reveal') this.props.onChanged();
      else await this.load();
    } catch (e) {
      if (!this.alive) return;
      const definite = e instanceof AdminAccountError;
      this.props.onGuard(definite, false);
      this.setState({
        busy: false,
        password: '',
        // 결과를 모르면 입력 팝업을 닫고 상세의 [계정 상태 다시 조회]로 이어 준다.
        action: definite ? action : null,
        fieldError: definite ? e.message : '',
        uncertain: !definite,
        error: definite ? '' : '처리 결과를 확인하지 못했습니다. [계정 상태 다시 조회]로 실제 반영 여부를 확인한 뒤 진행하세요.'
      });
    }
  };
  render() {
    const {security: s, action, busy} = this.state;
    if (this.state.setupToken && s)
      return <SetupLinkDialog login={s.loginId} token={this.state.setupToken}
        onClose={() => {
          this.setState({setupToken: undefined});
          this.props.onChanged();
        }} />;
    if (!s)
      return (
        <Section title="업무 조치">
          {this.state.error ? <Feedback kind="error">{this.state.error}</Feedback> : <p className="section-note">계정 상태 확인 중…</p>}
        </Section>
      );
    const meta = action ? accountActions[action] : null;
    const canEdit = s.permissions.includes('admin.edit'),
      canCreate = s.permissions.includes('admin.create');
    // 권한이 없는 조치는 보이지 않는다(04 U88). 상태 때문에 못 쓰는 조치만 비활성 + 이유로 남는다.
    const visible = (a: AccountAction) =>
      s.permissions.includes(accountActions[a].permission) && (a === 'enable' ? !s.enabled : a === 'disable' ? s.enabled : true);
    const shownGroups = groups.map(g => ({title: g.title, actions: g.actions.filter(visible)})).filter(g => g.actions.length > 0);
    return (
      <Section title="업무 조치" caption="사유·비밀번호 확인 후 즉시 반영됩니다.">
        {this.props.onEdit && (
          <HeaderActions>
            {canCreate && (
              <button disabled={busy || !!action} onClick={() => this.props.onEdit!('copy')}>
                복사등록
              </button>
            )}
            {canEdit && (
              <button className="primary" disabled={busy || !!action || !!s.restricted} title={s.restricted} onClick={() => this.props.onEdit!('edit')}>
                수정
              </button>
            )}
          </HeaderActions>
        )}
        {s.restricted && <p className="rv-alert info">{s.restricted}</p>}
        {this.state.result && <Feedback kind="success">{this.state.result}</Feedback>}
        {this.state.delivery && <p className="rv-alert info">{this.state.delivery}</p>}
        {this.state.revealed && (
          <>
            <DetailFields fields={this.state.revealed} />
            <div className="action-buttons end">
              <button onClick={() => this.setState({revealed: null, result: ''})}>다시 가리기</button>
            </div>
          </>
        )}
        {this.state.error && <Feedback kind="error">{this.state.error}</Feedback>}
        {this.state.uncertain && (
          <div className="action-buttons">
            <button onClick={() => void this.load()}>계정 상태 다시 조회</button>
          </div>
        )}
        <ActionTable>
          {shownGroups.map(g => {
            // 사용 중지/재개는 현재 상태에 맞는 하나만 보인다(visible). 못 쓰는 조치는 이유를 같은 줄에 보인다.
            const items = g.actions.map(a => [a, actionBlock(a, s)] as const);
            return (
              <ActionRow key={g.title} name={g.title} blocked={items.filter(([, why]) => why !== s.restricted).map(([a, why]) => [accountActions[a].label, why])}>
                {items.map(([a, block]) => (
                  <button
                    key={a}
                    className={accountActions[a].danger ? 'danger' : ''}
                    aria-pressed={action === a}
                    disabled={busy || !!block || this.state.uncertain}
                    title={block || accountActions[a].help}
                    onClick={() => this.start(a)}
                  >
                    {accountActions[a].label}
                  </button>
                ))}
              </ActionRow>
            );
          })}
        </ActionTable>
        {action && meta && (
          <ReadDialog
            title={meta.label}
            form
            busy={busy}
            onClose={this.cancel}
            footerEnd={
              <button type="submit" form="account-action-form" className={meta.danger ? 'danger' : 'primary'} disabled={busy}>
                {busy ? '처리 중…' : meta.label}
              </button>
            }
          >
            <form
              id="account-action-form"
              className="action-form"
              noValidate
              onSubmit={e => {
                e.preventDefault();
                this.review();
              }}
            >
              <p>
                {meta.help} <b>결과:</b> {meta.effect}
              </p>
              <div className="form-grid">
                <label>
                  대상 계정
                  <input value={`${s.name} · ${s.loginId}`} disabled />
                </label>
                {action === 'reveal' && (
                  <fieldset className="wide">
                    <legend>조회 항목 (하나 이상 선택)</legend>
                    {(Object.keys(personalFields) as PersonalField[]).map(field => (
                      <label key={field}>
                        <input type="checkbox" checked={this.state.fields.includes(field)}
                          onChange={event => {
                            const checked = event.target.checked;
                            this.props.onGuard(true, false);
                            this.setState(({fields}) => ({
                              fields: checked ? [...fields, field] : fields.filter(item => item !== field),
                              fieldError: ''
                            }));
                          }} />
                        {personalFields[field]}
                      </label>
                    ))}
                  </fieldset>
                )}
                <label className="wide">
                  처리 사유 <small>500자 이내</small>
                  <textarea
                    aria-label="처리 사유"
                    aria-required="true"
                    value={this.state.reason}
                    maxLength={500}
                    rows={2}
                    placeholder="예: 본인 요청(헬프데스크 접수 HD-20261218-031), 휴대폰 교체"
                    onChange={e => {
                      this.props.onGuard(true, false);
                      this.setState({reason: e.target.value, fieldError: ''});
                    }}
                  />
                </label>
                <label>
                  본인 확인 <small>내 비밀번호</small>
                  <input
                    type="password"
                    aria-label="본인 확인 비밀번호"
                    aria-required="true"
                    autoComplete="current-password"
                    value={this.state.password}
                    onChange={e => this.setState({password: e.target.value, fieldError: ''})}
                  />
                </label>
              </div>
              {this.state.fieldError && <Feedback kind="error">{this.state.fieldError}</Feedback>}
            </form>
          </ReadDialog>
        )}
        {this.state.confirm && meta && (
          <ConfirmDialog
            title={`${meta.label} 확인`}
            message={`대상: ${s.name} (${s.loginId}) · ${action === 'reveal' ? this.state.fields.map(key => personalFields[key]).join(', ') + ' · ' : ''}${meta.effect} 사유: ${this.state.reason.trim()}`}
            confirmLabel={meta.label}
            busy={busy}
            onCancel={() => this.setState({confirm: false})}
            onConfirm={() => void this.run()}
          />
        )}
      </Section>
    );
  }
}
