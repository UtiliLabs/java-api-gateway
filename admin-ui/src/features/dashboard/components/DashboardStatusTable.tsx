import {ReportColumns,reportColumns} from '../../../shared/ui/tables/ReportColumns';
import {headingStyle,columnStyle} from '../../../shared/ui/tables/column-layout';
import {compareDisplayValues} from '../../../shared/ui/timestamp-display';
import {statusList} from '../model/status-columns';
import {tableAlign} from '../../../shared/ui/tables/column-align';
import * as React from 'react';
import {channelDisplayId} from '../../../shared/config/adapter-channels';
import {Row} from '../../../shared/api/ui-port';
import type {DashboardProps as Props, DashboardState as State} from '../model/dashboard-state';
import {time} from '../model/observation-time';

interface StatusProps {
  preferences:Props['preferences'];
  refreshSeconds:number;
  s: Readonly<State>;
  can: (id: string,ref?:string) => boolean;
  open: (id: string, row?: Row) => void;
  adapter: (id: string) => void;
  update: React.Component<Props, State>['setState'];
  route: Props['route'];
  loadStatus: () => Promise<void>;
  rows: readonly Row[];
  statusCols: readonly string[];
}

/** 수집 시점의 상태를 표시하고 접근 가능한 관련 화면만 연결한다. */
export function DashboardStatusTable({preferences,refreshSeconds,s, can, open, adapter, update, route, loadStatus, rows, statusCols}: StatusProps) {
  const v = s.status;
  const list=statusList(statusCols,s.view==='adapter');
  const items=reportColumns(list,preferences).filter(c=>c.visible);
  const sorted=items.find(c=>c.sort);
  const column=sorted?statusCols.indexOf(sorted.name):-1;
  const shown=sorted?[...rows].sort((a,b)=>compareDisplayValues(a[column],b[column],sorted.name,sorted.sort==='A')):rows;
  const align=tableAlign(statusCols,rows);
  const indices=items.map(item=>({item,i:statusCols.indexOf(item.name),style:columnStyle(item),head:headingStyle(item)}));
  return (
    <section className="panel mon-status">
      <div className="mon-status-head">
        <h2>Adapter 서비스 상태</h2>
        <div className="seg-toggle" role="group" aria-label="상태 보기 기준">
          {(
            [
              ['role', '역할 기준'],
              ['adapter', 'Adapter 기준']
            ] as const
          ).map(([k, label]) => (
            <button key={k} aria-pressed={s.view === k} className={s.view === k ? 'on' : ''} onClick={() => update({view: k})}>
              {label}
            </button>
          ))}
        </div>
        <label className="mon-auto">
          <input
            type="checkbox"
            checked={s.autoStatus}
            onChange={e => {update({autoStatus:e.target.checked}); if (e.target.checked) void loadStatus();}}
          />
          자동 갱신 ({refreshSeconds}초)
        </label>
        <ReportColumns key={list.route} list={list} prefs={preferences} refresh={()=>update({view:s.view})}/>
        <button disabled={s.statusBusy} onClick={() => void loadStatus()}>
          새로고침
        </button>
      </div>
      <div className="mon-status-meta">
        <span>
          {v
            ? s.view === 'adapter'
              ? `관측된 통신 설정 ${v.rows.length}건을 Adapter ${rows.length}개로 요약 · 일부 설정만 장애면 '주의'`
              : `통신 설정 전체 ${v.total}건 · 장애 우선 ${rows.length}건 · 확인된 상태 ${v.observed}건`
            : '상태 미관측'}
        </span>
        <span>
          {s.statusBusy
            ? '조회 중…'
            : s.statusError || (v ? `관측 ${v.observedNodes}/${v.expectedNodes} · ${time(v.observedAt)}` : '')}
        </span>
      </div>
      <div className="mon-state-scroll">
        <table>
          <thead>
            <tr>
              {indices.map(({item,i,head}) => (
                <th key={i} style={head} className={align[i]}>
                  {item.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map(r => (
              <tr key={r[0]}>
                {indices.map(({i,style}) => {const c=r[i];return (
                  <td key={i} style={style} className={align[i]}>
                    {i === 0 && !can('adapters',r[0]) ? (
                      // Adapter 관리 조회 권한이 없으면 상태 팝업 링크 없이 ID만 보인다(04 U88).
                      <span title={c}>{channelDisplayId(c)}</span>
                    ) : i === 0 ? (
                      <button
                        className="text-link"
                        onClick={() => adapter(r[0])}
                        title={c}
                      >
                        {/* 통신 설정 ID만 보이고 설정명은 마우스를 올리면 보인다(04 U80). Adapter 이름은 옆 열에 있다. */}
                        {channelDisplayId(c)}
                      </button>
                    ) : i === 3 ? (
                      <span
                        className={
                          'status ' +
                          (c === '장애' ? 'danger' : c === '주의' ? 'warning' : c === '정상' ? 'good' : 'neutral')
                        }
                      >
                        {c}
                      </span>
                    ) : (
                      c
                    )}
                  </td>
                );})}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <div className="empty">관측값 없음</div>}
      </div>
      <div className="mon-status-foot">
        <small>오류 건수는 최근 5분 완료 관측 구간 기준</small>
        {/* 조회 권한이 있는 메뉴로 가는 버튼만 보인다(04 U88). */}
        <div>
          {can('adapters') && <button onClick={() => route('adapters')}>Adapter 관리</button>}
          {can('transaction-logs') && <button onClick={() => open('transaction-logs')}>거래 로그</button>}
          {can('instances') && <button onClick={() => open('instances')}>인스턴스</button>}
          {can('protection') && <button onClick={() => open('protection')}>자동 통제 현황</button>}
        </div>
      </div>
    </section>
  );
}
