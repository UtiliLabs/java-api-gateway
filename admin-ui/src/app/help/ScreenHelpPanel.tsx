import * as React from 'react';
import {screen, Screen, approvalTarget} from '../router/catalog';
import {recordSpecs} from '../router/record-specs';
import {screenHelp, HelpLink} from '../../shared/help/screen-help';
import {columnHelp} from '../../shared/help/column-help';
import {formHelpItems} from '../../shared/help/field-help';
import {idStandards} from '../../shared/config/id-standards';
import {excelMode, excelNeedsReason} from '../../shared/config/excel-policy';
import {transactionColumns} from '../../features/history-query/model/transaction-display';
import {deploymentColumns} from '../../features/deployment-history/model/deployment-display';
import {menuColumns} from '../../features/menu-management/model/menu-contract';
import {catalogColumns} from '../../features/catalog-management/model/catalog-contract';

/** 도움말 탭: 지금 보고 있는 화면 형태(목록·상세·등록/수정)에 맞춰 처음 열린다. */
export type HelpMode = 'list' | 'detail' | 'form';

interface Props {
  current: Screen;
  /** 열릴 때 처음 선택할 탭(Shell이 화면 DOM으로 판정). */
  mode: HelpMode;
  route: (id: string) => void;
  close: () => void;
}

/** 화면별 실제 목록 열. 전용 화면은 해당 feature의 열 정의를 그대로 쓴다(화면과 도움말이 어긋나지 않게). */
const columnsOf = (s: Screen): readonly string[] =>
  s.id === 'transaction-logs'
    ? transactionColumns
    : s.id === 'deployment-history'
      ? deploymentColumns
      : s.id === 'menu-management'
        ? menuColumns
        : s.id === 'common-codes' || s.id === 'common-messages'
          ? catalogColumns
          : s.columns;

/** 화면 도움말 조회. 하위 화면(예: 파일 로그)은 상위 메뉴 도움말을 쓴다. */
const helpOf = (id: string) => screenHelp[id] ?? screenHelp[id === 'my-password' ? 'my-account' : id.replace(/-file$/, '')];

/** 명세 화면이 아니어도 공통으로 쓰는 상세 화면 조치(설정형 메뉴). */
const lifecycleActions: readonly (readonly [string, string])[] = [
  ['수정', '현재 값을 고칩니다. 저장한 뒤 승인·적용하면 반영됩니다.'],
  ['복사 등록', '현재 값을 복사해 새 항목을 만듭니다(ID는 새로 정합니다).'],
  ['사용 중지 · 사용 재개', '삭제 전 단계. 새 거래에 쓰이지 않게 하고 적용하면 인스턴스에서 빠집니다.'],
  ['삭제', '사용 중지가 모든 인스턴스에 적용되고 참조가 없을 때만 가능합니다.'],
  ['검증 · 승인 신청 → 적용', '저장한 변경을 검사하고 승인 받은 뒤 인스턴스에 반영합니다. 결과는 [설정 적용 관리 › 적용 이력]에 남습니다.']
];
/** 설정 동기화 대상(승인·동기화를 거쳐 인스턴스에 반영되는) 화면. */
const lifecycleScreens = new Set([
  'adapters', 'apis', 'traffic-control', 'value-extraction', 'value-validation', 'value-assignment',
  'communication-policies', 'response-mapping', 'auth-policies', 'scopes', 'clients', 'log-settings', 'common-codes', 'common-messages'
]);

/**
 * 화면별 도움말 패널(04 U49). 매뉴얼을 열지 않고 지금 화면의 용도·데이터 의미·버튼·입력 항목·앞뒤 작업을 본다.
 * 내용은 screen-help(서술), column-help(열 의미), record-specs(조치·입력 명세), id-standards(ID 형식)에서 만들므로
 * 화면이 바뀌면 도움말도 함께 바뀐다. 외부 문자열은 텍스트로만 렌더링한다.
 */
export class ScreenHelpPanel extends React.Component<Props, {tab: HelpMode}> {
  state = {tab: this.props.mode};
  private panel = React.createRef<HTMLDivElement>();
  private opener: Element | null = null;

  componentDidMount() {
    // 열기 전 포커스를 기억했다가 닫을 때 되돌린다(키보드 사용자 위치 보존).
    this.opener = document.activeElement;
    this.panel.current?.focus();
    document.addEventListener('keydown', this.onKey);
  }
  componentWillUnmount() {
    document.removeEventListener('keydown', this.onKey);
    if (this.opener instanceof HTMLElement) this.opener.focus();
  }
  componentDidUpdate(prev: Props) {
    if (prev.current.id !== this.props.current.id || prev.mode !== this.props.mode) this.setState({tab: this.props.mode});
  }
  private onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') this.props.close();
  };
  /** 연결 화면으로 이동하고 패널을 닫는다. */
  private go = (id: string) => {
    this.props.close();
    this.props.route(id);
  };

  private links(title: string, items?: readonly HelpLink[]) {
    if (!items?.length) return null;
    return (
      <section className="help-section">
        <h3>{title}</h3>
        <ul className="help-links">
          {items.map(l => (
            <li key={l.route + l.what}>
              <button type="button" className="help-link" onClick={() => this.go(l.route)}>
                {screen(l.route).title}
              </button>
              <span>{l.what}</span>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  private pairs(title: string, rows: readonly (readonly [string, React.ReactNode])[], className = 'help-pairs') {
    if (!rows.length) return null;
    return (
      <section className="help-section">
        <h3>{title}</h3>
        <dl className={className}>
          {rows.map(([k, v]) => (
            <React.Fragment key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </React.Fragment>
          ))}
        </dl>
      </section>
    );
  }

  private listTab() {
    const s = this.props.current;
    const h = helpOf(s.id);
    const cols = columnsOf(s);
    const mode = excelMode(s.id);
    return (
      <>
        {this.pairs('주요 기능', h?.features ?? [])}
        {this.pairs('이럴 때는 이렇게', h?.cases ?? [])}
        {this.pairs(
          '목록에 보이는 값의 의미',
          cols.map(c => [c, columnHelp(s.id, c) || '이 화면의 기본 값입니다.'] as const),
          'help-pairs help-columns'
        )}
        {this.idGuide()}
        {!!s.filters?.length && (
          <section className="help-section">
            <h3>검색 조건</h3>
            <p className="help-note">앞쪽 조건(기본)은 항상 보이고, 나머지는 [상세 조건]에서 고릅니다. 값을 넣고 [검색]을 누르면 목록이 좁혀집니다.</p>
            <div className="help-chips">
              {s.filters.map(f => (
                <span key={f.label} className={'help-chip' + (f.primary ? ' primary' : '')}>
                  {f.label}
                </span>
              ))}
            </div>
          </section>
        )}
        {mode !== 'none' && (
          <section className="help-section">
            <h3>엑셀</h3>
            <p className="help-note">
              {mode === 'both'
                ? '[엑셀 다운로드]로 받은 파일이 곧 [엑셀 업로드] 양식입니다. 고쳐서 올리면 검증한 뒤 변경으로 저장되고, 승인·적용 후 반영됩니다.'
                : '[엑셀 다운로드]만 있습니다. 시스템이 만든 기록이라 올리기는 없습니다.'}
              {excelNeedsReason(s.id) && ' 개인정보·보안 기록이 포함될 수 있어 내려받기 전에 사유를 입력하고, 사유는 [관리자 감사 이력]에 남습니다.'}
            </p>
          </section>
        )}
        {!!h?.steps?.length && (
          <section className="help-section">
            <h3>이렇게 쓰세요</h3>
            <ol className="help-steps">
              {h.steps.map(x => (
                <li key={x}>{x}</li>
              ))}
            </ol>
          </section>
        )}
      </>
    );
  }

  /** 이 화면 ID를 읽는 법: 형식·예시와 그 예시의 뜻(04 U50). */
  private idGuide() {
    const id = idStandards[this.props.current.id];
    if (!id) return null;
    const meaning = id.explain?.(id.example);
    return (
      <section className="help-section">
        <h3>ID 읽는 법 · {id.label}</h3>
        <p className="help-note">
          <b>{id.format}</b>
          <br />
          예: <code>{id.example}</code>
          {meaning && <> = {meaning}</>}
          <br />
          {id.rule}
        </p>
      </section>
    );
  }

  private detailTab() {
    const s = this.props.current;
    const h = helpOf(s.id);
    const spec = recordSpecs[s.id];
    const actions = (spec?.actions ?? []).map(
      a =>
        [
          a.label,
          <>
            {a.help} <span className="help-effect">→ {a.effect}</span>
            {(a.reason || a.reauth || a.danger) && (
              <span className="help-flags">
                {a.reason && <span className="help-chip">사유 입력</span>}
                {a.reauth && <span className="help-chip">비밀번호 재확인</span>}
                {a.danger && <span className="help-chip danger">되돌리기 어려움</span>}
              </span>
            )}
          </>
        ] as const
    );
    const generic = lifecycleScreens.has(s.id) ? lifecycleActions : [];
    return (
      <>
        <p className="help-note">목록에서 행을 누르면 상세가 열립니다. 위에는 현재 값, 아래에는 할 수 있는 조치가 있습니다. 권한이 없는 버튼은 보이지 않고, 지금 상태 때문에 못 쓰는 버튼은 흐리게 보이며 마우스를 올리면 이유가 나옵니다.</p>
        {this.pairs('상세 화면에서 보는 것', h?.detail ?? [])}
        {this.pairs('상세 화면 조치', [...actions, ...generic])}
        {!actions.length && !generic.length && !h?.detail?.length && (
          <p className="help-note">이 화면은 조회 전용입니다. 상세에서 값을 확인하고 [목록으로]로 돌아갑니다.</p>
        )}
      </>
    );
  }

  private formTab() {
    const s = this.props.current;
    const h = helpOf(s.id);
    const spec = recordSpecs[s.id];
    const id = idStandards[s.id];
    const described = formHelpItems(spec?.form ?? [], h?.form ?? []).map(
      f =>
        [
          f.label,
          <>
            {f.required && <span className="help-chip req">필수</span>}
            {f.fixedOnEdit && <span className="help-chip">변경 불가</span>}
            {f.text}
          </>
        ] as const
    );
    return (
      <>
        <section className="help-section">
          <h3>입력 규칙</h3>
          <ul className="help-rules">
            <li>
              <span className="help-req" aria-hidden="true">*</span> 표시는 필수 입력입니다. 빠지면 저장 전에 해당 칸에 이유가 나옵니다.
            </li>
            <li>저장 전에 서버가 형식·중복·참조를 다시 검사합니다. 화면 표시만으로 허용되지 않습니다.</li>
            <li>[취소]하면 입력한 내용은 저장되지 않습니다. 고친 내용이 있으면 한 번 더 확인합니다.</li>
            {spec?.approval !== false && lifecycleScreens.has(s.id) && (
              <li>{approvalTarget(s.id) ? '일반 개발자가 저장하면 승인 신청이 되고, 승인·적용 후 인스턴스에 반영됩니다. 승인 권한이 있으면 [저장 후 즉시 승인]으로 바로 승인합니다.' : '관리 메뉴라 승인 없이 저장하면 모든 인스턴스에 바로 반영됩니다.'}</li>
            )}
          </ul>
        </section>
        {id && (
          <section className="help-section">
            <h3>ID 추천 형식 · {id.label}</h3>
            <p className="help-note">
              <b>{id.format}</b> · 예: <code>{id.example}</code> · 추천이며 강제하지 않습니다(영문·숫자·- _ . : 2~64자, 중복 불가)
              <br />
              {id.rule} {!id.auto && '등록 후에는 바꿀 수 없습니다.'}
            </p>
          </section>
        )}
        {this.pairs('입력 항목', described)}
        {!described.length && !id && <p className="help-note">이 화면에는 등록·수정 양식이 없습니다.</p>}
      </>
    );
  }

  render() {
    const s = this.props.current;
    const h = helpOf(s.id);
    const tabs: readonly (readonly [HelpMode, string])[] = [
      ['list', '목록 화면'],
      ['detail', '상세 화면'],
      ['form', '등록·수정 화면']
    ];
    return (
      <div className="help-layer" onMouseDown={e => e.target === e.currentTarget && this.props.close()}>
        <div className="help-panel" role="dialog" aria-modal="true" aria-labelledby="help-title" tabIndex={-1} ref={this.panel}>
          <header className="help-head">
            <div>
              <small>화면 도움말</small>
              <h2 id="help-title">{s.title}</h2>
            </div>
            <button type="button" className="icon-button" aria-label="도움말 닫기" onClick={this.props.close}>
              ×
            </button>
          </header>
          <p className="help-purpose">{h?.purpose ?? '이 화면의 도움말을 준비 중입니다.'}</p>
          <div className="help-tabs" role="tablist" aria-label="도움말 구분">
            {tabs.map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={this.state.tab === k}
                className={this.state.tab === k ? 'active' : ''}
                onClick={() => this.setState({tab: k})}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="help-body" role="tabpanel">
            {this.state.tab === 'list' ? this.listTab() : this.state.tab === 'detail' ? this.detailTab() : this.formTab()}
            {this.links('먼저 해 둘 설정', h?.before)}
            {this.links('설정 후 이어서 할 일', h?.after)}
            {!!h?.tips?.length && (
              <section className="help-section help-tips">
                <h3>알아 두기</h3>
                <ul>
                  {h.tips.map(t => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      </div>
    );
  }
}
