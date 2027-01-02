import type {ChannelChoice} from '../../api/contracts/trade-candidate';
import {serverPageCap} from '../tables/table-preferences';

/** 거래 등록과 이관 모두 방향별 초과 판정용 마지막 행은 선택지에서 제외한다. */
export function channelOptions(rows: ChannelChoice[]) {
  const server = rows.filter(row => row.function === 'SERVER');
  const client = rows.filter(row => row.function === 'CLIENT');
  return {
    SERVER: server.slice(0, serverPageCap),
    CLIENT: client.slice(0, serverPageCap),
    notice: server.length > serverPageCap || client.length > serverPageCap
      ? `수신·송신별 최대 ${serverPageCap}건을 표시합니다. 검색어를 더 입력하세요.` : ''
  };
}
