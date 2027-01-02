import {managedAuditScreens} from '../../../shared/ui/tables/audit-columns';
import * as React from 'react';
import {Row} from '../../../shared/api/ui-port';
import {RecordsTable} from '../../../shared/ui/tables/RecordsTable';
import {ReadDialog} from '../../../shared/ui/dialogs/ReadDialog';
import {ProtectionPanel} from '../../traffic-control';
import {statusAdapterId} from '../model/dashboard-contract';
import type {DashboardProps as Props, DashboardState as State} from '../model/dashboard-state';

interface DialogProps {
  s: Readonly<State>;
  props: Props;
  rows: readonly Row[];
  statusCols: readonly string[];
  can: (id: string, ref?:string) => boolean;
  close: () => void;
  update: React.Component<Props, State>['setState'];
  selectChart: (patch: Partial<State>) => void;
}

/** 현재 선택과 조회된 상태를 전달받아 상세·메뉴 이동·선택 창을 표시한다. */
export function DashboardDialog({s, props, rows, statusCols, can, close, update, selectChart}: DialogProps) {
  const {screen} = props;
  const receiving = s.popup === 'source-selection';
  const selecting = receiving || s.popup === 'selection';
  const options = receiving ? s.sources : s.targets;
  const title =
    selecting
      ? receiving ? '수신 통신 설정 선택' : '송신 통신 설정 선택'
      : s.popup === 'status'
        ? 'Adapter 운영 상태'
        : s.popup === 'protection'
          ? '자동 통제 현황'
          : s.popup
            ? screen(s.popup).title
            : '';
  const cols =
    s.popup === 'status'
      ? s.detail && !s.detail[0].includes(' · ')
        ? statusCols
        : screen('dashboard').columns
      : s.popup && !['selection', 'source-selection', 'protection', 'transaction-logs'].includes(s.popup)
        ? screen(s.popup).columns
        : [];
  if (!s.popup) return null;
  return (
    <ReadDialog
      title={title}
      onClose={close}
      footer={
        selecting ? (
          <button
            className="primary"
            onClick={() => {
              const chosen = new Set(s.draft);
              const selected = options.filter(r => chosen.has(r[0])).map(r => r[0]);
              close();
              selectChart(receiving ? {incoming: selected} : {selected});
            }}
          >
            적용
          </button>
        ) : s.popup !== 'protection' ? (
          <>
            {s.popup === 'status' && s.detail && can('adapters',s.detail[0]) && (
              // 장애 설정을 고른 상태면 그 Adapter 상세로 바로 간다(전체 목록에서 다시 찾지 않는다, UI-14).
              <button
                className="primary"
                onClick={() => {
                  const id = statusAdapterId(s.detail![0]);
                  close();
                  props.route('adapters', undefined, id);
                }}
              >
                {statusAdapterId(s.detail[0])} 상세로 이동
              </button>
            )}
            <button
              onClick={() => {
                const id = s.popup === 'status' ? 'adapters' : s.popup!;
                close();
                props.route(id);
              }}
            >
              전체 업무 화면으로 이동
            </button>
          </>
        ) : undefined
      }
    >
      {selecting ? (
        <div className="mon-picker">
          <small>선택은 이번 로그인 동안 유지됩니다. 공통 기본값은 Adapter 관리에서 변경합니다.</small>
          <input
            placeholder="Adapter ID · 이름 · 통신 설정명 · 프로토콜"
            aria-label="Adapter 검색"
            value={s.query}
            onChange={e => update({query: e.target.value})}
          />
          <div>
            <button onClick={() => update({draft: options.map(r => r[0])})}>전체 선택</button>
            <button onClick={() => update({draft: []})}>전체 해제</button>
            <button onClick={() => update({draft: [...(receiving ? s.defaultSources : s.defaultTargets)]})}>기본 선택 복원</button>
            <span>{s.draft.length}개 선택</span>
          </div>
          <div className="mon-picker-rows">
            {options
              .filter(r => r.slice(0,4).join(' ').toLowerCase().includes(s.query.toLowerCase()))
              .map(r => (
                <label key={r[0]}>
                  <input
                    type="checkbox"
                    checked={s.draft.includes(r[0])}
                    onChange={e =>
                      update({
                        draft: e.target.checked ? [...s.draft, r[0]] : s.draft.filter(x => x !== r[0])
                      })
                    }
                  />
                  {r[0]} · {r[1]} · {r[2]} {r[3]}
                  {(receiving ? s.defaultSources : s.defaultTargets).includes(r[0]) && <small> · 기본</small>}
                </label>
              ))}
          </div>
        </div>
      ) : s.popup === 'protection' ? (
        <ProtectionPanel
          environment={props.environment}
          read={props.port.readProtection ? () => props.port.readProtection!() : undefined}
        />
      ) : s.popup === 'transaction-logs' ? (
        props.transactionLogs()
      ) : s.detail ? (
        <div>
          <button onClick={() => update({detail: null})}>목록으로</button>
          {s.popup === 'status' && can('adapters',s.detail[0]) && (
            <p className="hint">
              {statusAdapterId(s.detail[0])}의 통신 설정별·대상 서버별 상태는 [Adapter 관리] 상세에서 확인합니다. 장애가 이어지면
              상세의 [통신 설정 운영]에서 Server 설정은 [재구동], Client·Consumer·Producer 등 나머지 설정은 [재접속]을 사유와
              함께 요청합니다.
            </p>
          )}
          <dl className="details">
            {cols.map((c, i) => (
              <div key={c}>
                <dt>{c}</dt>
                <dd>{s.detail?.[i] ?? '미확인'}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <RecordsTable
          preferences={props.preferences}
          preferenceScreen={s.popup || 'dashboard'}
          auditFor={s.popup && managedAuditScreens.has(s.popup) ? () => undefined : undefined}
          columns={cols}
          rows={s.popup === 'status' ? rows : s.popupRows}
          busy={s.popupBusy}
          error={s.popupError}
          onOpen={row => update({detail: row})}
        />
      )}
    </ReadDialog>
  );
}
