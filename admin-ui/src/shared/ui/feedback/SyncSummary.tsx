import type {MessageMap} from '../../messages/catalog';
import * as React from 'react';
import {Message} from '../../messages/Message';
/** 설정 적용 상태의 공통 표시. 서버 ACK를 로컬 변경 결과로 추정하지 않는다. */
export function SyncSummary({
  messages,
  generation,
  candidate,
  onHistory,
  onNodes
}: {
  messages?: MessageMap;
  generation?: number;
  candidate?: boolean;
  onHistory?: () => void;
  onNodes?: () => void;
}) {
  return (
    <section className="sync-summary" aria-label="동기화 상태">
      <div>
        <b>
          <Message messages={messages} id="UI.SYNC_STATUS" />
        </b>
        <p>
          {generation === undefined ? (
            <Message messages={messages} id="UI.SYNC_UNCONNECTED" />
          ) : (
            <Message messages={messages} id="UI.SYNC_LOCAL" params={{generation: String(generation)}} />
          )}
          {candidate && (
            <span>
              {' '}
              · <Message messages={messages} id="UI.SYNC_CANDIDATE" />
            </span>
          )}
        </p>
        {generation !== undefined && (
          <small>
            <Message messages={messages} id="UI.SYNC_LOCAL_ONLY" />
          </small>
        )}
      </div>
      {(onHistory || onNodes) && (
        <div className="toolbar-action-group">
          {onHistory && (
            <button onClick={onHistory}>
              <Message messages={messages} id="UI.SYNC_HISTORY" />
            </button>
          )}
          {onNodes && (
            <button onClick={onNodes}>
              <Message messages={messages} id="UI.SYNC_NODES" />
            </button>
          )}
        </div>
      )}
    </section>
  );
}
