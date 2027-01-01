/**
 * 로그·알림 상세 읽기 모델(검토 대역): 파일 로그 · 알림 발송 규칙 · 알림 수신 그룹.
 * 항목 이름·순서는 등록 화면과 같다(specSections). Webhook 주소·서명 비밀은 '등록됨'만 보인다.
 */
import type {DetailField, DetailSection, DetailView} from '../src/shared/ui/pages/detail-view';
import type {Values} from '../src/shared/ui/forms/record-spec';
import {full, specSections, type Row, type Rows} from './detail-parts';
import {deliveryRows, recipientAccounts, recipientRows} from './notification-recipients';

/** 파일 로그: 설정 레벨은 이 대상에 정한 값, 적용 레벨은 상속까지 따져 실제로 쓰는 값이다. */
export function fileLogDetail(r: Row, v: Values): DetailView {
  const [id, , , effective, source] = r;
  return {
    title: `파일 로그 · ${id}`,
    sections: specSections('log-settings-file', v, {extra: {'기본 정보': [['적용 레벨', effective], ['출처', source]]}})
  };
}

/** 최근 발송 표. 발송 결과는 이 메뉴에만 있으므로 상세에서 보인다. */
const deliveries = (rows: readonly Row[], cells: (x: Row) => readonly string[], columns: readonly string[]): DetailSection => ({
  title: '최근 발송',
  caption: `${rows.length}건`,
  table: {columns: ['발송 일시', ...columns, '결과'], rows: rows.map(x => [full(x[0]), ...cells(x), x[6]])}
});
export function notificationRuleDetail(r: Row, v: Values): DetailView {
  const group = recipientRows.find(g => g[1] === r[3]);
  const sections = specSections('notifications', v);
  // 수신 그룹은 이름으로 저장하므로 ID 자동 링크 대신 그룹 상세를 여는 값으로 바꾼다.
  const linked = (f: DetailField): DetailField => (f[0] === '수신 그룹' && group ? [f[0], {text: group[1], route: 'notification-recipients', openId: group[0]}] : f);
  return {
    title: `${r[1]} · ${r[0]}`,
    sections: [
      ...sections.map(s => ({...s, ...(s.fields ? {fields: s.fields.map(linked)} : {})})),
      deliveries(deliveryRows.filter(x => x[1] === r[0]), x => [x[3], x[5]], ['대상', '전달 채널'])
    ]
  };
}

export function recipientDetail(r: Row, d: Rows, v: Values): DetailView {
  const [id, name, , members, channels] = r;
  const people = members.split(' · ').filter(Boolean);
  const rules = (d.notifications || []).filter(x => x[3] === name);
  return {
    title: `${name} · ${id}`,
    sections: [
      ...specSections('notification-recipients', v, {omit: ['members']}),
      {
        title: '수신자',
        caption: `${people.length}명`,
        table: {
          columns: ['로그인 ID', '직원명', '받는 방법'],
          rows: people.map(m => [recipientAccounts[m] || '—', m, channels.includes('Email') ? '관리자 화면, 계정 메일' : '관리자 화면']),
          open: {route: 'admin-accounts', column: 0}
        }
      },
      {title: '받는 알림', caption: `${rules.length}건`, table: {columns: ['규칙 ID', '규칙 이름', '이벤트', '사용 여부'], rows: rules.map(x => [x[0], x[1], x[2], x[4]])}}
    ]
  };
}
