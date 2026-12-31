import React from 'react';
import {CodeOptions} from '../src/shared/codes/CodeOptions';
import {fileEnvironment, type FileFields, type JdbcFields, type JobProtocol} from './batch-adapter-model';

/**
 * 파일·DB Adapter 전용 입력(04 U69). 프로토콜에 필요한 칸만 보이고(선택적 구성), 비밀은 [키·인증서 관리]의 참조만 고른다.
 * 검증 규칙은 `batch-adapter-model.ts` 한 곳에 있고 서버가 같은 규칙으로 다시 검사한다.
 */
export function BatchAdapterFields(props: {
  protocol: JobProtocol;
  jdbc: JdbcFields;
  file: FileFields;
  credentials: readonly string[];
  drivers: readonly string[];
  onJdbc: (patch: Partial<JdbcFields>) => void;
  onFile: (patch: Partial<FileFields>) => void;
}) {
  const {protocol: p, jdbc: j, file: f} = props;
  if (p === 'JDBC')
    return (
      <div className="rv-grid two">
        <label>
          DB 종류
          <select aria-label="DB 종류" aria-required="true" value={j.dbKind} onChange={e => props.onJdbc({dbKind: e.target.value, driverRef: ''})}>
            <CodeOptions group="DB_KIND" by="name" />
          </select>
        </label>
        <label>
          JDBC Driver
          <select aria-label="JDBC Driver" aria-required="true" value={j.driverRef} onChange={e => props.onJdbc({driverRef: e.target.value})}>
            <option value="">선택</option>
            {props.drivers.map(d => (
              <option key={d}>{d}</option>
            ))}
          </select>
          <small className="muted">PostgreSQL Driver는 WAR에 들어 있습니다. 그 밖의 Driver는 설치자가 drivers 폴더에 두고 SHA-256으로 등록·승인한 것만 목록에 나옵니다.</small>
        </label>
        <label>
          DB 접속 계정
          <select aria-label="DB 접속 계정" aria-required="true" value={j.credentialRef} onChange={e => props.onJdbc({credentialRef: e.target.value})}>
            <option value="">선택</option>
            {props.credentials.map(c => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          연결 풀 최대
          <input aria-label="연결 풀 최대" inputMode="numeric" value={j.poolMax} onChange={e => props.onJdbc({poolMax: e.target.value})} />
        </label>
        <label>
          연결 획득 대기(ms)
          <input aria-label="연결 획득 대기" inputMode="numeric" value={j.acquireMs} onChange={e => props.onJdbc({acquireMs: e.target.value})} />
        </label>
        <label>
          조회 제한 시간(초)
          <input aria-label="조회 제한 시간" inputMode="numeric" value={j.queryTimeoutSec} onChange={e => props.onJdbc({queryTimeoutSec: e.target.value})} />
        </label>
        <label className="rv-check">
          <input type="checkbox" checked={j.readOnly} onChange={e => props.onJdbc({readOnly: e.target.checked})} /> 읽기 전용 계정(SRC 조회 전용 권장)
        </label>
      </div>
    );
  return (
    <div className="rv-grid two">
      {p !== 'LOCAL_FILE' && (
        <>
          <label>
            원격 기본 디렉터리
            <input aria-label="원격 기본 디렉터리" aria-required="true" value={f.root} placeholder="/outbound/erp" onChange={e => props.onFile({root: e.target.value})} />
          </label>
          <label>
            {p === 'SFTP' ? '계정·SSH 키' : '파일 서버 계정'}
            <select aria-label="파일 서버 계정" aria-required="true" value={f.credentialRef} onChange={e => props.onFile({credentialRef: e.target.value})}>
              <option value="">선택</option>
              {props.credentials.map(c => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        </>
      )}
      {p === 'SFTP' && (
        <label>
          호스트 키 지문
          <input aria-label="호스트 키 지문" aria-required="true" value={f.hostKey} placeholder="SHA256:…" onChange={e => props.onFile({hostKey: e.target.value})} />
          <small className="muted">처음 접속에서 자동 신뢰하지 않습니다. 상대 서버 관리자에게 받은 지문을 입력합니다.</small>
        </label>
      )}
      {p === 'LOCAL_FILE' && <p className="rv-caption">허용된 기준 경로: {fileEnvironment.localRoots.join(' · ')}</p>}
      <label>
        최대 파일 크기(MB)
        <input aria-label="최대 파일 크기" inputMode="numeric" value={f.maxFileMb} onChange={e => props.onFile({maxFileMb: e.target.value})} />
      </label>
      <label>
        임시 저장 상한(MB)
        <input aria-label="임시 저장 상한" inputMode="numeric" value={f.tempQuotaMb} onChange={e => props.onFile({tempQuotaMb: e.target.value})} />
      </label>
      <label>
        동시 전송 수
        <input aria-label="동시 전송 수" inputMode="numeric" value={f.concurrency} onChange={e => props.onFile({concurrency: e.target.value})} />
      </label>
      <label>
        전송 제한 시간(초)
        <input aria-label="전송 제한 시간" inputMode="numeric" value={f.timeoutSec} onChange={e => props.onFile({timeoutSec: e.target.value})} />
      </label>
    </div>
  );
}
