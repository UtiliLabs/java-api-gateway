import * as React from 'react';
import {DetailFields, StatusChip} from './DetailFields';
import {DetailTable} from './DetailTable';
import {Section} from './Section';
import {ActionBridgeContext} from './RecordFrame';
import type {DetailMessage, DetailSection, DetailView} from './detail-view';

/**
 * 공통 업무 상세 렌더러. 읽기 모델(DetailView)의 섹션을 순서대로 그린다. 섹션 순서·내용 기준은 detail-view.ts에 있다.
 * 다른 화면으로 가는 길은 값 안의 ID 링크뿐이다(별도 '연관 조회' 줄 없음). 변경 행위는 [업무 조치] 섹션이 맡는다.
 */
export function DetailSections({view}: {view: DetailView}) {
  return (
    <>
      {view.sections.map(s => (
        <Section key={s.title} title={s.title} caption={s.caption} alert={s.alert} action={s.actions?.length ? <SectionActions ids={s.actions} /> : undefined}>
          <SectionContent s={s} />
        </Section>
      ))}
    </>
  );
}

/** 섹션에 딸린 조치 버튼(제목 줄 오른쪽). 같은 화면의 조치 통로로 팝업을 연다. 권한이 없으면 그리지 않고, 못 쓰면 비활성 + 사유. */
function SectionActions({ids}: {ids: readonly string[]}) {
  const {bridge} = React.useContext(ActionBridgeContext);
  if (!bridge) return null;
  return (
    <>
      {ids.map(id => {
        const state = bridge.state(id);
        if (state === 'hidden') return null;
        return (
          <button key={id} type="button" disabled={!!state} title={state || undefined} onClick={() => bridge.start(id, {})}>
            {bridge.label(id)}
          </button>
        );
      })}
    </>
  );
}

function SectionContent({s}: {s: DetailSection}) {
  return (
    <>
      {s.fields && <DetailFields fields={s.fields} />}
      {s.table && <DetailTable {...s.table} label={s.title} />}
      {s.blocks && (
        <div className="detail-blocks">
          {s.blocks.map(b => (
            <figure key={b.label}>
              <figcaption>
                <b>{b.label}</b>
                {b.caption && <small>{b.caption}</small>}
                <button type="button" className="text-link" onClick={() => copy(b.content)}>
                  복사
                </button>
              </figcaption>
              <pre tabIndex={0}>{b.content}</pre>
            </figure>
          ))}
        </div>
      )}
      {!!s.messages?.length && <MessageFlow messages={s.messages} />}
      {!!s.flow?.length && (
        <ol className="detail-flow" aria-label={s.title + ' 단계'}>
          {s.flow.map((step, i) => (
            <li key={i}>
              <b>{step.label}</b>
              <StatusChip status={step.state} />
              {step.caption && <small>{step.caption}</small>}
            </li>
          ))}
        </ol>
      )}
      {s.months &&
        (s.monthsYear ? <YearMonths key={s.monthsYear} months={s.months} year={s.monthsYear} actions={s.monthsActions} /> : <MonthStrip months={s.months} />)}
      {s.note && <p className={s.noteTone === 'warning' ? 'section-note warning' : 'section-note'}>{s.note}</p>}
    </>
  );
}

type Months = NonNullable<DetailSection['months']>;

/** 받은 달을 나란히 보인다. */
function MonthStrip({months}: {months: Months}) {
  return (
    <div className="month-grids">
      {months.map(m => (
        <figure key={m.month}>
          <figcaption>
            <b>{`${Number(m.month.slice(0, 4))}년 ${Number(m.month.slice(5))}월`}</b>
            {m.caption && <small>{m.caption}</small>}
          </figcaption>
          <MonthGrid {...m} />
        </figure>
      ))}
      <MonthLegend />
    </div>
  );
}

/**
 * 연간 달력(04 U99·U102): 도구 줄 [연도 선택] | [연도 생성] [엑셀 내려받기] [엑셀 올리기] 아래에 그 해 1~12월과 휴일 목록. 등록한 연도는 바로 쓰인다(초안·확정 없음).
 * 날짜는 달력·휴일 목록에서 눌러 바꾼다(별도 버튼 없음). 엑셀 왕복은 인터넷이 없는 곳에서 달력을 마련하는 통로다(04 U101).
 * 달력에 딸린 조치는 이 도구 줄에만 있고, 같은 화면의 조치 통로(ActionBridge)로 팝업을 열어 권한·사유·본인 확인 규칙을 그대로 따른다.
 * 연도 선택지는 서버가 준 연도(만든 연도)뿐이다(값 하드코딩 없음). 선택한 연도는 화면 안 상태일 뿐 저장하지 않는다.
 */
function YearMonths({months, year, actions}: {months: Months; year: number; actions?: DetailSection['monthsActions']}) {
  const {bridge} = React.useContext(ActionBridgeContext);
  const years = [...new Set(months.map(m => Number(m.month.slice(0, 4))))].sort((a, b) => a - b);
  const [picked, setPicked] = React.useState(years.includes(year) ? year : years[0]);
  const y = years.includes(picked) ? picked : years[0];
  const shown = y ? months.filter(m => Number(m.month.slice(0, 4)) === y) : [];
  const can = (id?: string) => (id && bridge ? bridge.state(id) : 'hidden');
  const [gen, day, down, up] = [can(actions?.generate), can(actions?.day), can(actions?.download), can(actions?.upload)];
  const pick = day === '' ? (date: string) => bridge!.start(actions!.day!, {date}) : undefined;
  // 휴일 목록: 그 해의 휴일(이름 있는 날)과 직접 지정한 날. 확인·수정 단계에서 훑어보는 용도다.
  const holidays = shown
    .flatMap(m =>
      Object.entries(m.days)
        .filter(([k, v]) => v === '휴일' || m.manual?.includes(k))
        .map(([k, v]) => ({date: k, kind: v, note: m.notes?.[k] || '', manual: !!m.manual?.includes(k)}))
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  const weekday = (d: string) => '일월화수목금토'[new Date(`${d}T00:00:00Z`).getUTCDay()];
  const button = (state: string, label: string, onClick: () => void, primary = false) =>
    state !== 'hidden' && (
      <button type="button" className={primary ? 'primary' : ''} disabled={!!state} title={state || undefined} onClick={onClick}>
        {label}
      </button>
    );
  return (
    <div className="year-months">
      <div className="year-bar">
        {y ? (
          <label className="year-select">
            <span>연도</span>
            <select aria-label="연도" value={y} onChange={e => setPicked(Number(e.target.value))}>
              {years.map(v => (
                <option key={v} value={v}>
                  {`${v}년`}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <span className="year-empty">만든 연도가 없습니다.</span>
        )}
        <div className="year-actions">
          {button(gen, '연도 생성', () => bridge!.start(actions!.generate!, {}))}
          {button(down, '엑셀 내려받기', () => bridge!.start(actions!.download!, {year: String(y || year)}))}
          {button(up, '엑셀 올리기', () => bridge!.start(actions!.upload!, {}))}
        </div>
      </div>
      {y ? (
        <div className="year-body">
          <div className="month-grids year" aria-label={`${y}년`}>
            {shown.map(m => (
              <figure key={m.month}>
                <figcaption>
                  <b>{`${Number(m.month.slice(5))}월`}</b>
                </figcaption>
                <MonthGrid {...m} onPick={pick} />
              </figure>
            ))}
            <MonthLegend />
          </div>
          <aside className="year-holidays" aria-label={`${y}년 휴일 목록`}>
            <h4>
              {y}년 휴일 <small>{holidays.length}일</small>
            </h4>
            <ul>
              {holidays.map(h => (
                <li
                  key={h.date}
                  {...(pick
                    ? {role: 'button', tabIndex: 0, onClick: () => pick(h.date), onKeyDown: (e: React.KeyboardEvent) => e.key === 'Enter' && pick(h.date)}
                    : {})}
                >
                  <span className="d">
                    {h.date.slice(5).replace('-', '.')} ({weekday(h.date)})
                  </span>
                  <span className="n">{h.note || h.kind}</span>
                  {h.manual && <small>직접 지정</small>}
                </li>
              ))}
            </ul>
            {pick && <p className="fine">날짜를 누르면 바꿀 수 있습니다.</p>}
          </aside>
        </div>
      ) : null}
    </div>
  );
}

/** 범례: 색과 함께 휴일 이름·점선 테두리로도 구분한다(색만으로 구분하지 않는다). */
function MonthLegend() {
  return (
    <p className="month-legend">
      <span className="sat">토요일</span>
      <span className="sun">일요일·휴일</span>
      <span className="extra">직접 지정한 날(점선)</span>
    </p>
  );
}

const copy = (text: string) => void navigator.clipboard?.writeText(text).catch(() => undefined);

/**
 * 전문 구간 보기. 네 구간(수신 요청 → 송신 요청 → 원본 응답 → 최종 응답)을 한 묶음 안에 순서대로 두고,
 * 구간마다 제목 줄(이름·방향·시작 줄·크기) 아래 Header·Body를 같은 높이로 나란히 둔다.
 * 구간 사이는 얇은 선으로만 나눈다(요청·응답 머리글이나 안쪽 상자를 따로 두지 않는다).
 * 본문은 텍스트로만 그린다(HTML로 해석하지 않는다).
 */
function MessageFlow({messages}: {messages: readonly DetailMessage[]}) {
  return (
    <div className="message-flow">
      {messages.map(m => (
        <article key={m.title} className="message-stage" aria-label={m.title}>
          <header>
            <b>{m.title}</b>
            <span className="message-route">{m.route}</span>
            <code>{m.start}</code>
            {m.note && <span className="message-note">{m.note}</span>}
            <span className="message-size">{m.size}</span>
          </header>
          <div className="message-panes">
            <figure>
              <figcaption>
                <b>Header</b>
                <button type="button" className="text-link" onClick={() => copy(m.start + '\n' + m.header)}>
                  복사
                </button>
              </figcaption>
              <pre tabIndex={0} className="message-header">
                {m.header.split('\n').map((line, i) => {
                  // 헤더 이름과 값을 나눠 이름은 조금 옅게, 값은 본문색으로 보인다(훑어볼 때 값이 먼저 보이게).
                  const at = line.indexOf(': ');
                  return (
                    <span key={i}>
                      {at > 0 ? (
                        <>
                          <i>{line.slice(0, at + 1)}</i>
                          {line.slice(at + 1)}
                        </>
                      ) : (
                        line
                      )}
                      {'\n'}
                    </span>
                  );
                })}
              </pre>
            </figure>
            <figure>
              <figcaption>
                <b>Body</b>
                {m.body && (
                  <button type="button" className="text-link" onClick={() => copy(m.body)}>
                    복사
                  </button>
                )}
              </figcaption>
              {m.body ? <pre tabIndex={0}>{jsonTokens(m.body)}</pre> : <pre className="message-empty">(본문 없음)</pre>}
            </figure>
          </div>
        </article>
      ))}
    </div>
  );
}

/** JSON 본문의 이름 칸만 색으로 구분한다. JSON이 아니어도 그대로 텍스트로 보인다(정규식은 줄 단위·선형). */
function jsonTokens(body: string): React.ReactNode {
  return body.split('\n').map((line, i) => {
    const m = /^(\s*)("(?:[^"\\]|\\.)*")(\s*:)(.*)$/.exec(line);
    return (
      <span key={i}>
        {m ? (
          <>
            {m[1]}
            <i>{m[2]}</i>
            {m[3]}
            {m[4]}
          </>
        ) : (
          line
        )}
        {'\n'}
      </span>
    );
  });
}

/** 날짜 구분(공통 코드 DAY_KIND) → 달력 칸 표시 등급. 휴일 이름은 칸 안에 글자로도 보인다(색만으로 구분하지 않는다). */
const dayClass = (kind: string, manual: boolean) => (kind === '휴일' ? 'holiday' : kind === '주말' ? 'weekend' : manual ? 'extra' : 'biz');

/**
 * 월 달력 격자(일~토). 날짜 구분이 없는 날은 평일=근무일, 토·일=주말로 계산해 보인다.
 * @param month 'YYYY-MM'
 * @param days 날짜별 구분('YYYY-MM-DD' → 구분 이름)
 * @param notes 날짜별 설명(공휴일 이름 등). 칸 안 작은 글자·title·화면 낭독기 이름에 쓴다.
 * @param manual 운영자가 직접 바꾼 날짜(임시 근무일·임시 휴일). 자동 갱신 대상이 아님을 표시한다.
 */
function MonthGrid({
  month,
  days,
  notes,
  manual,
  onPick
}: {
  month: string;
  days: Readonly<Record<string, string>>;
  notes?: Readonly<Record<string, string>>;
  manual?: readonly string[];
  /** 날짜를 눌러 바꿀 수 있으면(날짜 지정 권한) 그 날짜를 넘긴다. */
  onPick?: (date: string) => void;
}) {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({length: count}, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const key = (d: number) => `${month}-${String(d).padStart(2, '0')}`;
  const kindOf = (d: number, col: number) => days[key(d)] || (col === 0 || col === 6 ? '주말' : '근무일');
  return (
    <table className="month-grid" aria-label={`${y}년 ${m}월`}>
      <thead>
        <tr>
          {['일', '월', '화', '수', '목', '금', '토'].map(w => (
            <th key={w} scope="col">
              {w}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {Array.from({length: cells.length / 7}, (_, r) => (
          <tr key={r}>
            {cells.slice(r * 7, r * 7 + 7).map((d, c) => {
              if (!d) return <td key={c} className="empty" />;
              const kind = kindOf(d, c);
              const note = notes?.[key(d)];
              return (
                <td
                  key={c}
                  className={dayClass(kind, !!manual?.includes(key(d))) + (c === 0 ? ' sun' : c === 6 ? ' sat' : '')}
                  title={[kind, note, manual?.includes(key(d)) ? '직접 지정' : ''].filter(Boolean).join(' · ')}
                  aria-label={`${m}월 ${d}일 ${kind}${note ? ' ' + note : ''}`}
                  {...(onPick
                    ? {
                        role: 'button',
                        tabIndex: 0,
                        'data-pick': '1',
                        onClick: () => onPick(key(d)),
                        onKeyDown: (e: React.KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick(key(d)))
                      }
                    : {})}
                >
                  <b>{d}</b>
                  {note && kind !== '주말' && <small>{note}</small>}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
