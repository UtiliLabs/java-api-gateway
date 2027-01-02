import {CodeOptions} from '../../../shared/codes/CodeOptions';
import type {FileLogPort,FileLogDocument} from '../../../shared/api/contracts/file-log';
import {PolicyPicker} from '../../../shared/ui/forms/PolicyPicker';
import {Section} from '../../../shared/ui/pages/Section';
import {PolicyRecord,type PolicyProps} from '../../configuration-management/components/PolicyRecord';

/** 파일 정책은 레벨·보존만 관리한다. 전문 수집과 DB 보호 방식은 DB 로그 탭의 소유다. */
export function FileLogPage(props:PolicyProps<FileLogPort>) {
  const initial:FileLogDocument={kind:'FILE',scope:'',target:null,name:'파일 로그 예외',level:'INHERIT',enabled:true};
  return <PolicyRecord<FileLogDocument> {...props} title="파일 로그" subject="정책" initial={initial}
    kind="LOG" hideDescription hideName fixedStatus={doc=>doc.scope==='ENV'}
    fields={(doc,update,editing)=>{
      const common=doc.scope==='ENV';
      return <>
        <label>대상 구분<select aria-required required disabled={!!props.id} value={doc.scope}
          onChange={e=>update({scope:e.currentTarget.value as FileLogDocument['scope'],target:null})}>
          <option value="">선택하세요</option>
          <CodeOptions group="LOG_TARGET_KIND" only={common?['ENV']:['ADAPTER','NODE']}/>
        </select></label>
        {!common && <PolicyPicker key={doc.scope} direction={doc.scope} search={props.port.search} label="대상 ID"
          value={doc.target} required disabled={!!props.id||!editing} change={target=>update({target,name:target})}/>}
        <label>설정 레벨<select required aria-required value={doc.level} onChange={e=>update({level:e.target.value})}>
          {!common && <option value="INHERIT">상속</option>}<CodeOptions group="LOG_LEVEL"/>
        </select></label>
      </>;
    }}
    sections={(doc,update,editing,busy)=>{
      const file=doc.file;
      if (!file || doc.scope!=='ENV') return null;
      return <Section title="보존 · 정리"><fieldset className="form-grid" disabled={!editing||busy}>
        <label>파일 보존 기간 (일)<input type="number" required aria-required min={1} max={365} value={file.retentionDays||''}
          onChange={e=>update({file:{...file,retentionDays:Number(e.target.value)}})}/></label>
        <label>총 용량 상한 (GB)<input type="number" required aria-required min={1} max={1000} value={file.maxTotalBytes/1e9||''}
          onChange={e=>update({file:{...file,maxTotalBytes:Number(e.target.value)*1e9}})}/></label>
        <label>최대 파일 수<input type="number" required aria-required min={1} value={file.maxFiles||''}
          onChange={e=>update({file:{...file,maxFiles:Number(e.target.value)}})}/></label>
        <label>지난 파일 압축<select value={file.compressed?'Y':'N'}
          onChange={e=>update({file:{...file,compressed:e.target.value==='Y'}})}><CodeOptions group="USE_YN"/></select></label>
        <label>정리 시간 ({file.timezone})<input className="time-minute" type="time" required aria-required value={file.cleanupTime}
          onChange={e=>update({file:{...file,cleanupTime:e.target.value}})}/></label>
      </fieldset></Section>;
    }}/>
}
