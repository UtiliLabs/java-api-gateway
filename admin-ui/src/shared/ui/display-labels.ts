/** UI 표시 전용. 권위 코드, 입력값, 식별자 및 export 원본은 변경하지 않는다. */
const labels:Record<string,string>={Generation:'설정 버전',Revision:'변경 버전',ACK:'인스턴스 적용 현황',NORMAL:'정상 처리',CLOSED:'정상 처리',OPEN:'자동 차단',HALF_OPEN:'복구 확인 중',RECOVERING:'복구 중',LIMIT:'처리량 제한',WARN:'주의'};
export function headingLabel(value:string){return labels[value]||value;}
export function stateLabel(value:string,field:string){if(!/상태|결과|통제|처리|적용|동기화/.test(field))return value;if(value==='UNKNOWN')return /거래|결과/.test(field)?'결과 불명':'상태 미확인';if(value==='PENDING')return /적용|동기화/.test(field)?'적용 대기':'처리 대기';return labels[value]||value;}
export function stateTone(value:string){return /^(장애|실패|자동 차단|차단|일부 적용 실패|결과 불명)$/.test(value)?'danger':/^(주의|처리량 제한|복구 중|복구 확인 중|처리 대기|적용 대기|적용 진행 중)$/.test(value)?'warning':/^(정상|정상 처리|성공|사용|활성|승인|전체 적용 완료)$/.test(value)?'good':'neutral';}
