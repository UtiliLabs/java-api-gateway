import {exportReason} from '../../../shared/api/contracts/dashboard-policy';
import * as React from 'react';
import {observationRange,observationSteps,type DashboardRange,type WindowMinutes} from '../../../shared/api/contracts/dashboard';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {DateField} from '../../../shared/ui/forms/DateField';
import {time} from '../model/observation-time';
import type {DashboardProps,DashboardState} from '../model/dashboard-state';

interface Controls {
  display:import('../../../shared/api/contracts/dashboard-policy').DashboardPolicy;
  refreshSeconds:number;
  s:Readonly<DashboardState>;
  maximum:number;
  historyMaximum:number;
  months:number;
  exportAllowed:boolean;
  download?:DashboardProps['port']['exportDashboard'];
  can:(id:string,ref?:string) => boolean;
  adapter:(id:string) => void;
  update:React.Component<DashboardProps,DashboardState>['setState'];
  loadChart:() => Promise<void>;
  selectChart:(patch:Partial<DashboardState>) => void;
}

const kst = (ms:number) => new Date(ms+9*3600000).toISOString().slice(0,19);

/** 달력 입력은 마지막 조회 결과와 분리한다. 입력을 바꾼 후에는 재조회해야 파일을 받을 수 있다. */
export function DashboardControls({display,refreshSeconds,s,maximum,historyMaximum,months,exportAllowed,download,can,adapter,update,loadChart,selectChart}:Controls) {
  const [draft,setDraft] = React.useState<DashboardRange>();
  const [saving,setSaving] = React.useState(false);
  const [failure,fail] = React.useState('');
  const t = s.trend;
  const issue = s.status?.rows.find(r => r[3] === '장애') ?? s.status?.rows.find(r => r[3] === '주의');
  const dirty = draft && (draft.start !== s.range?.start || draft.end !== s.range?.end);
  const toggle = () => {
    fail('');
    if (draft) {
      setDraft(undefined);
      selectChart({range:undefined,autoChart:true});
    } else {
      const end = t ? Date.parse(t.observedAt) : Math.floor(Date.now()/5000)*5000;
      setDraft({start:kst(end-s.window*60000),end:kst(end)});
      update({autoChart:false});
    }
  };
  const query = () => {
    if (!draft) return;
    try {
      observationRange(draft,historyMaximum,months);
      fail('');
      selectChart({range:draft,autoChart:false});
    } catch (error) {fail(error instanceof Error ? error.message : '조회 기간을 확인하세요.');}
  };
  const reason = s.range && t && !dirty ? exportReason(display,s.range,[...s.incoming,...s.selected],t.nodes.length) : '';
  const disabled = !download ? '이력 파일 서비스에 연결할 수 없습니다.'
    : !t || !s.range || dirty || s.chartError || s.chartBusy ? '입력한 기간으로 먼저 조회하세요.' : reason;
  const save = async () => {
    if (!download || !t || !s.range || disabled || saving) return;
    setSaving(true); fail('');
    try {await download(t.window,t.targets.map(i => i.id),t.sources.map(i => i.id),s.range);}
    catch {fail('관측 대상과 내려받기 권한을 다시 확인하세요.');}
    finally {setSaving(false);}
  };
  return <section className="panel mon-controls">
    {draft ? <>
      <span className="search-range mon-history-range">
        <span className="mon-boundary"><span>시작</span>
        <DateField kind="datetime" seconds label="이력 시작 일시" value={draft.start}
          onChange={start => {fail('');setDraft({...draft,start});}}/>
        </span>
        <span className="mon-boundary"><span>~ 종료</span>
        <DateField kind="datetime" seconds label="이력 종료 일시" value={draft.end} max={kst(Date.now())}
          onChange={end => {fail('');setDraft({...draft,end});}}/>
        </span>
      </span>
      <button className="primary" disabled={s.chartBusy || saving} onClick={query}>이력 조회</button>
      {exportAllowed && <button disabled={!!disabled || saving} title={disabled || '조회한 구간을 내려받습니다.'}
        onClick={() => void save()}>이력 내려받기</button>}
      {exportAllowed && reason && <small role="status">{reason}</small>}
      {exportAllowed && !reason && !dirty && t && <small>엑셀 · 조회 요약과 지표별 차트 · 5초 원자료</small>}
      {dirty && !failure && <small>{s.range ? '기간 변경됨 · 조회 전' : '조회 전 · 직전 차트 표시'}</small>}
    </> : <>
      <label>관측 기간
        <select aria-label="관측 기간" value={'M'+s.window}
          onChange={e => selectChart({window:Number(e.target.value.slice(1)) as WindowMinutes})}>
          <CodeOptions group="DASHBOARD_WINDOW" only={Object.keys(observationSteps).filter(m => Number(m)<=maximum).map(m => 'M'+m)}/>
        </select>
      </label>
      <button onClick={toggle}>날짜별 이력</button>
    </>}
    {failure && <span role="alert" className="warning">{failure}</span>}
    {((s.chartBusy && !t) || s.chartError || !t || t.observedNodes < t.expectedNodes) &&
      <span role="status" className={s.chartBusy ? undefined : 'warning'}>
        {s.chartBusy && !t ? '조회 중…' : s.chartError || (t ? '수집 서버 '+t.observedNodes+'/'+t.expectedNodes+'대' : '미관측')}
      </span>}
    {draft ? <button onClick={toggle}>실시간 복귀</button> : <>
      {issue && !s.statusError && <span className="mon-select" title={issue[6]+' · 상태 확인 '+time(s.status!.observedAt)}>
        <span className={issue[3] === '장애' ? 'status danger' : 'status warning'}>{issue[3]}</span>
        {can('adapters',issue[0]) ? <button onClick={() => adapter(issue[0])}>
          {issue[2] === 'SRC' ? '수신' : '송신'} · {issue[0]}
        </button> : issue[0]}
        <small>상태 {time(s.status!.observedAt)}</small>
      </span>}
      {t && <small>차트 기준 {time(t.observedAt)}</small>}
      <label className="mon-auto"><input type="checkbox" checked={s.autoChart}
        onChange={e => {const autoChart = e.target.checked; update({autoChart}, () => {if (autoChart) void loadChart();});}}/>자동 갱신 ({refreshSeconds}초)</label>
      <button className="primary" disabled={s.chartBusy} onClick={() => void loadChart()}>새로고침</button>
    </>}
  </section>;
}
