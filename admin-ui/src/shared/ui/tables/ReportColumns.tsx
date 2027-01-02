import {useState} from 'react';
import {choices,type ColumnList} from './column-layout';
import {ColumnSettingsDialog} from './ColumnSettingsDialog';
import {PREFERENCE_VERSION,tablePreferenceKey,type TablePreferenceContextValue} from './table-preferences';

/** 집계·관측 목록은 업무 조회나 수집을 반복하지 않고 이미 받은 값의 표시만 변경한다. */
export function reportColumns(list:ColumnList,prefs?:TablePreferenceContextValue) {
  let order:readonly string[]|undefined;
  if (prefs) {
    const saved=prefs.port.read(tablePreferenceKey(prefs,list.route));
    if (!saved?.followColumns) order=saved?.order;
  }
  return choices(list,order??prefs?.columnDefaults);
}

/** 차트가 있는 화면도 공통 컬럼 설정과 같은 사용자·환경 경계를 쓴다. */
export function ReportColumns({list,prefs,refresh}:{list:ColumnList;prefs?:TablePreferenceContextValue;refresh:()=>void}) {
  const [open,toggle]=useState(false);
  if (!prefs) return null;
  const key=tablePreferenceKey(prefs,list.route);
  const prior=prefs.port.read(key);
  return <>
    <button type="button" onClick={()=>toggle(true)}>컬럼 설정</button>
    {open && <ColumnSettingsDialog lists={[list]} initial={prior?.followColumns?prefs.columnDefaults??[]:prior?.order??prefs.columnDefaults??[]}
      defaults={prefs.columnDefaults} cancel={()=>toggle(false)} save={(order,followColumns)=>{
        prefs.port.write(key,{v:PREFERENCE_VERSION,hidden:[],size:0,order,followColumns});
        toggle(false);
        refresh();
      }}/>}
  </>;
}
