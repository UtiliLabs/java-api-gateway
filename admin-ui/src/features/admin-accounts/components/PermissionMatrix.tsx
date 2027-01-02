import * as React from 'react';
import {OperatingChoicePanel} from './OperatingChoicePanel';
import {ApprovalPolicyTable} from './ApprovalPolicyTable';
import {RoleScopeTable} from './RoleScopeTable';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {Section} from '../../../shared/ui/pages/Section';
import {type PermissionMenu, type PermAction, permActions} from '../../../shared/auth/permission-actions';
import {grantProblems, RoleGrantPort, RoleGrants} from '../model/role-grants';

interface Props {
  port: RoleGrantPort;
  /** 한 메뉴 안에서 자체 권한을 가진 탭만 표시 이름을 덧붙인다. */
  /** 상세에서 연 권한 그룹 ID. */
  group: string;
  /**
   * 로그인한 사람의 '권한 그룹 관리 > 권한 부여' 권한(04 U52). 없으면 표는 조회 전용으로 보이고
   * 켜기·끄기 버튼과 저장 영역이 보이지 않는다(04 U88). 서버가 저장 직전에 다시 판정한다.
   */
  canEdit: boolean;
  canScope: boolean;
  onGuard: (dirty: boolean, saving: boolean) => void;
}
interface State {
  menus: readonly PermissionMenu[];
  all: readonly RoleGrants[] | null;
  draft: ReadonlySet<string>;
  /** 명시 거부(DENY) 칸. 허용과 겹치지 않는다. */
  deny: ReadonlySet<string>;
  view: 'group' | 'compare' | 'scope' | 'policies' | 'choices';
  scopeDirty?: boolean;
  compareAction: PermAction;
  reason: string;
  busy: boolean;
  error: string;
  message: string;
}

const sectionOf = (m: PermissionMenu) => m.group + (m.section ? ' > ' + m.section : '');

/**
 * 권한 그룹의 메뉴·버튼 권한 표(04 U52).
 * - 이 그룹 권한: 메뉴(행) × 행위(열). 칸을 누를 때마다 미부여 → 허용 → 거부 → 미부여로 바뀐다(거부는 다른 그룹 허용보다 우선, AP03).
 *   행 이름을 누르면 그 메뉴 전체, 열 머리를 누르면 그 행위 전체를 허용/해제한다. 메뉴에 없는 행위 칸은 빗금으로 비어 있다.
 *   조회 허용을 끄면 그 메뉴의 다른 허용도 꺼진다(보이지 않는 메뉴의 버튼은 의미가 없다).
 * - 그룹 비교: 행위 하나를 골라 메뉴마다 어느 그룹이 할 수 있는지 본다(예: 거래 등록 관리 승인은 누가?).
 * 저장은 사유와 함께 DB에 먼저 저장되고 보안 세대를 올려 모든 인스턴스에 즉시 반영된다(재시작 없음). 서버가 다시 검사한다.
 */
export class PermissionMatrix extends React.Component<Props, State> {
  state: State = {menus: [], all: null, draft: new Set(), deny: new Set(), view: 'group', compareAction: 'approve', reason: '', busy: false, error: '', message: ''};
  private alive = false;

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
      const [all, catalog] = await Promise.all([this.props.port.list(), this.props.port.menus()]);
      const menus = catalog;
      if (!this.alive) return;
      const g = all.find(x => x.group === this.props.group);
      if (!g) throw new Error('그룹을 찾을 수 없습니다. 목록을 다시 조회하세요.');
      this.setState({all, menus, draft: new Set(g?.keys ?? []), deny: new Set(g?.denies ?? []), error: ''});
    } catch (e) {
      if (this.alive) this.setState({error: e instanceof Error ? e.message : '권한을 조회하지 못했습니다.'});
    }
  };
  private current = () => this.state.all?.find(g => g.group === this.props.group);
  private locked = () => !this.current() || !!this.current()?.locked || !this.props.canEdit;
  /** 저장된 값과 다른 칸 수. */
  /** 칸 상태: 허용·거부·미부여. */
  private cell = (k: string, allow = this.state.draft, deny = this.state.deny) => (allow.has(k) ? 'allow' : deny.has(k) ? 'deny' : 'none');
  private changes = () => {
    const g = this.current();
    const allow = new Set(g?.keys ?? []);
    const deny = new Set(g?.denies ?? []);
    return this.state.menus.flatMap(m => m.actions.map(a => m.id + ':' + a)).filter(k => this.cell(k) !== this.cell(k, allow, deny)).length;
  };
  private setDraft = (next: Set<string>, deny: Set<string> = new Set(this.state.deny)) => {
    for (const k of next) deny.delete(k);
    this.setState({draft: next, deny, message: '', error: ''}, () => this.props.onGuard(this.changes() > 0, false));
  };
  /** 칸 하나를 미부여 → 허용 → 거부 → 미부여 순서로 바꾼다. 허용하면 조회도 허용, 조회 허용을 끄면 그 메뉴 허용 전체를 끈다. */
  private menuActions(menu: string) {
    return this.state.menus.find(m => m.id === menu)?.actions ?? [];
  }

  private cycle = (menu: string, a: PermAction) => {
    const k = menu + ':' + a;
    const next = new Set(this.state.draft);
    const deny = new Set(this.state.deny);
    const now = this.cell(k);
    if (now === 'none') {
      next.add(k);
      next.add(menu + ':view');
      deny.delete(menu + ':view');
    } else if (now === 'allow') {
      if (a === 'view') for (const x of this.menuActions(menu)) next.delete(menu + ':' + x);
      else next.delete(k);
      deny.add(k);
    } else deny.delete(k);
    this.setDraft(next, deny);
  };
  private toggleRow = (menu: string) => {
    // 일괄 허용으로 기존 명시 거부를 지우지 않는다. 거부 해제는 개별 칸에서만 가능하다.
    if (this.state.deny.has(menu + ':view')) return;
    const acts = this.menuActions(menu).filter(a => !this.state.deny.has(menu + ':' + a));
    const all = acts.every(a => this.state.draft.has(menu + ':' + a));
    const next = new Set(this.state.draft);
    for (const a of acts) (all ? next.delete(menu + ':' + a) : next.add(menu + ':' + a));
    this.setDraft(next);
  };
  private toggleColumn = (a: PermAction) => {
    const owners = this.state.menus.filter(m => m.actions.includes(a) && !this.state.deny.has(m.id + ':view') && !this.state.deny.has(m.id + ':' + a));
    const all = owners.every(m => this.state.draft.has(m.id + ':' + a));
    const next = new Set(this.state.draft);
    for (const m of owners) {
      if (all) {
        if (a === 'view') for (const x of m.actions) next.delete(m.id + ':' + x);
        else next.delete(m.id + ':' + a);
      } else {
        next.add(m.id + ':' + a);
        next.add(m.id + ':view');
      }
    }
    this.setDraft(next);
  };
  private save = async () => {
    const problems = grantProblems(this.state.menus, [...this.state.draft], [...this.state.deny]);
    if (problems.length) return this.setState({error: problems[0]});
    if (this.state.reason.trim().length < 2) return this.setState({error: '변경 사유를 입력하세요. 사유는 작업 이력에 남습니다.'});
    this.setState({busy: true, error: ''});
    this.props.onGuard(true, true);
    try {
      const saved = await this.props.port.save(this.props.group, [...this.state.draft], [...this.state.deny], this.state.reason.trim(), this.current()?.revision);
      if (!this.alive) return;
      this.setState(s => ({
        busy: false,
        reason: '',
        all: (s.all ?? []).map(g => (g.group === saved.group ? saved : g)),
        draft: new Set(saved.keys),
        deny: new Set(saved.denies),
        message: `저장했습니다. 이 그룹 계정 ${saved.accounts}명의 권한은 다음 요청부터 다시 검사합니다.`
      }));
      this.props.onGuard(false, false);
    } catch (e) {
      if (!this.alive) return;
      this.setState({busy: false, error: e instanceof Error ? e.message : '저장하지 못했습니다.'});
      this.props.onGuard(true, false);
    }
  };

  /** 메뉴 하나의 도달 가능 여부와 부여한 기능을 권한표의 현재 편집값으로 요약한다. */
  private summary(menu: PermissionMenu) {
    const allowed = (action: PermAction) => this.state.draft.has(menu.id + ':' + action);
    if (!allowed('view')) return '메뉴 숨김';
    const count = menu.actions.filter(a => a !== 'view' && allowed(a)).length;
    if (!count) return '조회 전용';
    return '조회 외 ' + count + '개' + (allowed('approve') ? ' · 승인 가능' : '');
  }

  private groupView() {
    const g = this.current();
    const locked = this.locked() || this.state.busy;
    const savedAllow = new Set(g?.keys ?? []);
    const savedDeny = new Set(g?.denies ?? []);
    return (
      <>
        <p className="section-note">빈칸 미부여 · 빗금 해당 없음 · 거부 우선</p>
        <div className="perm-scroll">
          <table className="perm-matrix" aria-label="그룹별 메뉴와 버튼 권한">
            <thead>
              <tr>
                <th className="perm-menu">메뉴</th>
                {permActions.map(a => (
                  <th key={a.id} title={a.buttons}>
                    {!this.props.canEdit ? (
                      a.label
                    ) : (
                    <button type="button" className="perm-col" disabled={locked} title={locked ? '시스템 관리자 그룹은 항상 전체 권한이라 바꿀 수 없습니다.' : `모든 메뉴의 '${a.label}' 권한 켜기·끄기`} onClick={() => this.toggleColumn(a.id)}>
                      {a.label}
                    </button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...new Set(this.state.menus.map(sectionOf))].map(sec => (
                <React.Fragment key={sec}>
                  <tr className="perm-section">
                    <th colSpan={permActions.length + 1}>{sec}</th>
                  </tr>
                  {this.state.menus
                    .filter(m => sectionOf(m) === sec)
                    .map(m => (
                      <tr key={m.id}>
                        <th className="perm-menu">
                          {!this.props.canEdit ? (
                            m.title
                          ) : (
                          <button type="button" className="perm-row" disabled={locked || this.state.deny.has(m.id + ':view')} title={this.state.deny.has(m.id + ':view') ? '조회 거부를 먼저 해제하세요.' : '거부를 제외한 이 메뉴 권한 켜기·끄기'} onClick={() => this.toggleRow(m.id)}>
                            {m.title}
                          </button>
                          )}
                          <small>{this.summary(m)}</small>
                        </th>
                        {permActions.map(a => {
                          if (!m.actions.includes(a.id)) return <td key={a.id} className="perm-na" aria-label={`${m.title} ${a.label} 없음`} />;
                          const k = m.id + ':' + a.id;
                          const state = this.cell(k);
                          const changed = state !== this.cell(k, savedAllow, savedDeny);
                          const text = state === 'allow' ? '허용' : state === 'deny' ? '거부' : '';
                          return (
                            <td key={a.id} className={changed ? 'perm-changed' : ''}>
                              {!this.props.canEdit ? (
                                <span className={'perm-cell ' + state} aria-label={`${m.title} ${a.label}: ${text || '미부여'}`}>
                                  {text}
                                </span>
                              ) : (
                              <button
                                type="button"
                                className={'perm-cell ' + state}
                                aria-label={`${m.title} ${a.label}: ${text || '미부여'}`}
                                title={a.id !== 'view' && this.state.deny.has(m.id + ':view') ? '조회 거부를 먼저 해제하세요.' : a.buttons + ' · 미부여 → 허용 → 거부'}
                                disabled={locked || (a.id !== 'view' && this.state.deny.has(m.id + ':view'))}
                                onClick={() => this.cycle(m.id, a.id)}
                              >
                                {text}
                              </button>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
        {!locked && (
          <div className="perm-save">
            <label>
              변경 사유
              <input
                aria-required="true"
                maxLength={200}
                value={this.state.reason}
                placeholder="예: 개발자에게 호출량·부하 관리 사용 중지 신청 권한 부여"
                onChange={e => this.setState({reason: e.target.value, error: ''})}
              />
            </label>
            <div className="action-buttons">
              <button type="button" disabled={this.state.busy || !this.changes()} onClick={() => this.setDraft(new Set(savedAllow), new Set(savedDeny))}>
                되돌리기
              </button>
              <button type="button" className="primary" disabled={this.state.busy || !this.changes()} onClick={() => void this.save()}>
                {this.changes() ? `저장 (변경 ${this.changes()}칸)` : '저장'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  private compareView() {
    const all = this.state.all ?? [];
    const a = this.state.compareAction;
    const owners = this.state.menus.filter(m => m.actions.includes(a));
    return (
      <>
        <label className="perm-compare-pick">
          행위
          <select value={a} onChange={e => this.setState({compareAction: e.target.value as PermAction})}>
            {permActions.map(x => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
          <small>{permActions.find(x => x.id === a)?.buttons}</small>
        </label>
        <div className="perm-scroll">
          <table className="perm-matrix compare">
            <thead>
              <tr>
                <th className="perm-menu">메뉴</th>
                {all.map(g => (
                  <th key={g.group} className={g.group === this.props.group ? 'perm-self' : ''}>
                    {g.name}
                    <small>{g.accounts}명</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {owners.map(m => {
                const who = all.filter(g => g.keys.includes(m.id + ':' + a));
                return (
                  <tr key={m.id} className={who.length ? '' : 'perm-nobody'}>
                    <th className="perm-menu">
                      {m.title}
                      {!who.length && <small className="perm-warn">할 수 있는 그룹 없음</small>}
                    </th>
                    {all.map(g => (
                      <td key={g.group} className={g.group === this.props.group ? 'perm-self' : ''}>
                        {g.keys.includes(m.id + ':' + a) ? (
                          <span className="perm-yes">허용</span>
                        ) : g.denies.includes(m.id + ':' + a) ? (
                          <span className="perm-no">거부</span>
                        ) : null}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </>
    );
  }

  render() {
    const g = this.current();
    return (
      <Section
        title="메뉴·버튼 권한"
        caption={g ? `계정 ${g.accounts}명 · 최근 변경 ${g.updatedBy} ${g.updatedAt}` : '불러오는 중…'}
        action={
          <div className="toolbar-action-group" role="group" aria-label="권한 보기">
            {(
              [
                ['group', '이 그룹 권한'],
                ['compare', '그룹 비교'],
                ['scope', '대상 범위'],
                ['policies', '결재 설정'],
                ['choices', '운영 선택']
              ] as const
            ).map(([k, label]) => (
              <button key={k} type="button" aria-pressed={this.state.view === k} className={this.state.view === k ? 'primary' : ''} disabled={this.state.busy || (k !== this.state.view && (this.changes() > 0 || !!this.state.scopeDirty))}
                title={this.changes() || this.state.scopeDirty ? '변경한 내용을 저장하거나 되돌린 뒤 이동하세요.' : undefined}
                onClick={() => this.setState({view: k, message: '', error: ''})}>
                {label}
              </button>
            ))}
          </div>
        }
      >
        {this.state.view !== 'choices' && this.state.view !== 'policies' && g?.locked && <Feedback kind="warning">시스템 관리자 권한은 보호됩니다.</Feedback>}
        {!g?.locked && !this.props.canEdit && <p className="section-note">조회 전용</p>}
        {this.state.error && <Feedback kind="error">{this.state.error}</Feedback>}
        {this.state.message && <Feedback kind="success">{this.state.message}</Feedback>}
        {this.state.view === 'choices' ? (
          <OperatingChoicePanel port={this.props.port} canEdit={this.props.canEdit}
            onGuard={(dirty, saving) => {
              this.setState({scopeDirty: dirty, busy: saving});
              this.props.onGuard(dirty, saving);
            }} />
        ) : g && this.state.view === 'policies' ? (
          <ApprovalPolicyTable port={this.props.port} group={g} menus={this.state.menus} editable={this.props.canEdit}
            onGuard={(dirty, saving) => {
              this.setState({scopeDirty: dirty, busy: saving});
              this.props.onGuard(dirty, saving);
            }}
            onSaved={updated => this.setState(s => ({
              all: s.all?.map(row => row.group === updated.group ? updated : row) ?? null
            }))} />
        ) : g && this.state.view === 'scope' ? (
          <RoleScopeTable port={this.props.port} group={g} menus={this.state.menus}
            editable={!this.locked() && this.props.canScope}
            onGuard={(dirty, saving) => {
              this.setState({scopeDirty: dirty, busy: saving});
              this.props.onGuard(dirty, saving);
            }}
            onSaved={updated => this.setState(s => ({
              all: s.all?.map(row => row.group === updated.group ? updated : row) ?? null,
              draft: new Set(updated.keys), deny: new Set(updated.denies)
            }))} />
        ) : this.state.all && (this.state.view === 'group' ? this.groupView() : this.compareView())}
      </Section>
    );
  }
}
