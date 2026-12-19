import type {TablePreferenceContextValue} from '../../shared/ui/tables/table-preferences';
import type {Permissions} from './permissions';
import type {MessageMap} from '../../shared/messages/catalog';
import * as React from 'react';
import {Screen} from './catalog';
import {UiPort} from '../../shared/api/ui-port';
import {ScreenPage} from './ScreenPage';
import {TableViewState} from '../../shared/ui/tables/RecordsTable';
import {recipientScreen} from '../../features/notifications/model/recipient-screen';
interface Props {
  preferences?: TablePreferenceContextValue;
  messages?: MessageMap;
  screen: Screen;
  port: UiPort;
  route: (id: string) => void;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (action: () => void) => void;
  /** 등록·수정 입력 화면이 열린 동안 목록·상세를 숨긴다(검색·상세 상태는 보존). */
  hidden?: boolean;
  /** 입력 저장·조치 후 목록·상세 재조회 신호. */
  revision?: number;
  /** 저장 결과 안내(목록 위). */
  notice?: string;
  /** 로그인 세션 실효 권한(04 U52). 수신 대상·발송 규칙 모두 [알림 설정 관리] 권한을 따른다. */
  permissions?: Permissions;
  /** 탭별 등록 버튼·상세 조치(명세 기반). */
  hooks?: (screenId: string) => {
    createActions?: readonly {label: string; danger?: boolean; disabledReason?: string; run: () => void}[];
    onCreate?: () => void;
    detailOperations?: (row: readonly string[]) => React.ReactNode;
  };
}
/** 수신 대상과 발송 규칙은 독립 조회 상태를 갖고 하나의 메뉴에 속한다. 원천 인가와 발송 동작은 서버 경계에 둔다. */
export class NotificationPage extends React.Component<Props, {tab: 'recipients' | 'rules'}> {
  state: {tab: 'recipients' | 'rules'} = {tab: 'recipients'};
  private views: Partial<Record<'recipients' | 'rules', TableViewState>> = {};
  render() {
    const tab = this.state.tab;
    const screen = tab === 'recipients' ? recipientScreen : this.props.screen;
    const {hidden, notice, hooks, ...rest} = this.props;
    const h = hooks?.(screen.id) || {};
    return (
      <div hidden={hidden}>
      {notice && (
        <p className="rv-alert info form-notice" role="status">
          {notice}
        </p>
      )}
      <ScreenPage
        key={tab}
        {...rest}
        createActions={h.createActions}
        onCreate={h.onCreate}
        detailOperations={h.detailOperations}
        screen={screen}
        initialView={this.views[tab]}
        onViewChange={view => {
          this.views[tab] = view;
        }}
      >
        {() => (
          <div className="tabs" role="tablist" aria-label="알림 업무 구분">
            {(['recipients', 'rules'] as const).map(id => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                className={tab === id ? 'selected' : ''}
                onClick={() => this.props.requestLeave(() => this.setState({tab: id}))}
              >
                {id === 'recipients' ? '수신 대상' : '발송 규칙'}
              </button>
            ))}
          </div>
        )}
      </ScreenPage>
      </div>
    );
  }
}
