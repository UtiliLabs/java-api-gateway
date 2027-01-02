import {applyStatisticPolicy} from '../../features/statistics/model/statistics';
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
    this.codeRequest++;
    registerChannelIds([]);
    applyListPaging({});
    applyStatisticPolicy({});
  }
  private menuRequest = 0;
  private codeRequest = 0;
  /** 같은 세대의 선택 값과 문구를 함께 교체한다. 한쪽이라도 실패하면 직전 세대를 유지한다. */
  reloadMessages = async () => {
    const ticket = ++this.codeRequest;
    try {
      const [codes, messages] = await Promise.all([
        this.port.catalog.activeCodes(), this.port.catalog.activeMessages()
      ]);
      if (ticket !== this.codeRequest || !this.state().session) return;
      applyListPaging(codes);
      applyStatisticPolicy(codes);
      this.update({codes, messages});
    } catch {
      /* 최초 적재 실패 시 공통 선택 상자가 사유를 보이고 문구는 안전 기본값을 쓴다. */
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
