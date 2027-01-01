import {registerChannelIds} from '../../shared/config/adapter-channels';
import {messageText} from '../../shared/messages/catalog';
import * as React from 'react';
import {applyListPaging} from '../../shared/ui/tables/table-preferences';
import {UiPort} from '../../shared/api/ui-port';
import type {WorkspaceState} from './workspace-state';
/** 메뉴·공통 코드·채널 표시 정보를 읽는다. 요청 세대가 달라진 응답은 전역 사전과 화면 모두에 적용하지 않는다. */
export class SessionCatalogs {
  constructor(
    private readonly port: UiPort,
    private readonly state: () => WorkspaceState,
    private readonly update: React.Component<unknown, WorkspaceState>["setState"],
    private readonly refresh: () => void
  ) {}

  /** 세션이 바뀌거나 화면이 해제되면 진행 중인 모든 요청과 이전 사용자 표시 값을 폐기한다. */
  clear() {
    this.menuRequest++;
    this.messageRequest++;
    this.codeRequest++;
    registerChannelIds([]);
    applyListPaging({});
  }
  private menuRequest = 0;
  private messageRequest = 0;
  private codeRequest = 0;
  /** 활성 공통 코드(선택 상자 값). 실패하면 이전 값을 유지하고, 처음부터 없으면 선택 상자가 사유와 함께 비활성된다. */
  private reloadCodes = async () => {
    const ticket = ++this.codeRequest;
    try {
      const codes = await this.port.catalog.activeCodes();
      if (ticket === this.codeRequest && this.state().session) {
        // 목록 건수 선택지·기본값(04 U78)도 공통 코드에서 온다: 이후 여는 모든 목록에 적용된다.
        applyListPaging(codes);
        this.update({codes});
      }
    } catch {
      /* 선택 상자가 missingCodeReason으로 사유를 보인다 */
    }
    if (ticket === this.codeRequest && this.state().session) void this.reloadChannelIds(ticket);
  };
  /**
   * 통신 설정 ID 표시 사전(04 U80). 목록 칸은 'Adapter ID · 설정명' 대신 짧은 ID를 보이고 설정명은 마우스를 올리면 보인다.
   * 실패해도 원래 참조를 그대로 보이므로 화면 기능에는 영향이 없다.
   */
  private reloadChannelIds = async (ticket: number) => {
    try {
      const rows = await this.port.list('adapter-channels');
      if (ticket === this.codeRequest && this.state().session) {
        registerChannelIds(rows);
        this.refresh();
      }
    } catch {
      /* 권한이 없거나 일시 실패: 원래 참조 표시 */
    }
  };
  /** 활성 카탈로그(문구·공통 코드)만 반영하고 세션 종료 후 지연 응답은 폐기한다. */
  reloadMessages = async () => {
    void this.reloadCodes();
    const ticket = ++this.messageRequest;
    try {
      const messages = await this.port.catalog.activeMessages();
      if (ticket === this.messageRequest && this.state().session) this.update({messages});
    } catch {
      /* 정상 활성 문구 또는 안전 기본 리소스 유지 */
    }
  };
  /** 인증 이후 권위 메뉴만 사용하며 지연 응답을 폐기한다. */
  reloadMenu = async () => {
    const ticket = ++this.menuRequest;
    try {
      const nodes = await this.port.menus.navigation();
      if (ticket === this.menuRequest && this.state().session) this.update({menuNodes: nodes, menuError: ''});
    } catch {
      if (ticket === this.menuRequest && this.state().session)
        this.update({menuNodes: null, menuError: messageText(this.state().messages, 'UI.MENU_LOAD_FAILED')});
    }
  };
}
