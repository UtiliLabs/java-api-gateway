import {headingLabel, stateLabel} from '../display-labels';
import {Message} from '../../messages/Message';
import {MessageMap, messageText, DraftError} from '../../messages/catalog';
import * as React from 'react';
import {Feedback} from '../feedback/Feedback';
import {HeaderActions, RecordFrame} from './RecordFrame';
import {DetailFields} from './DetailFields';
import {Section} from './Section';
import type {Row} from '../../api/ui-port';
interface Props {
  /** 상세 맨 위 '변경 중인 내용'(진행 중인 변경이 있을 때만 내용이 있다). */
  change?: React.ReactNode;
  /** 등록 및 수정 정보(또는 기록 저장 정보) 섹션. 상세 맨 아래(업무 조치 다음)에 온다(04 U95). */
  readOnlyMetadata?: React.ReactNode;
  /** 업무 상세 섹션들. 없으면 목록 열 전체를 '기본 정보'로 보인다. */
  customDetail?: React.ReactNode;
  /** 상세 제목 재정의(업무 상세 모델 제목 등). */
  heading?: string;
  /** '업무 조치'(사용 중지·승인 신청·적용·삭제 등). 등록 및 수정 정보 바로 위. 권한 없는 사용자는 상위에서 생략한다. */
  operations?: React.ReactNode;
  messages?: MessageMap;
  /** 업무 상세 섹션 뒤에 이어지는 업무 전용 섹션. */
  reference?: React.ReactNode;
  title: string;
  columns: string[];
  row: Row | null;
  mode: 'detail' | 'create' | 'edit' | 'copy';
  editable: boolean;
  onClose: () => void;
  onMode: (mode: 'edit' | 'copy') => void;
  onSave: (values: Row) => Promise<void>;
  onGuard: (dirty: boolean, saving: boolean) => void;
}
/**
 * 상세 제목은 화면명이 아니라 레코드 자체(이름 · ID)로 표시한다(모든 메뉴 공통).
 * 앞쪽 열(2~4번째) 중 처음 나오는 이름류(이름·명·범위·제목) 열 값으로 "이름 · ID"를 만들고, 없으면 식별 열 값만 쓴다.
 * 예: 거래 승인 신청 '거래 이름'(3번째 열) · 로그 설정 '범위'(환경 공통).
 */
export function recordTitle(columns: readonly string[], row: Row | null): string {
  if (!row) return '';
  const id = row[0] || '';
  const at = columns.slice(1, 4).findIndex(c => /(이름|명|범위|제목)$/.test(c));
  const name = at >= 0 ? row[at + 1] : '';
  return name && name !== id ? `${name} · ${id}` : id;
}
/** 독립 상세/등록/수정/복사 페이지. 목록 표본 필드는 실제 저장 DTO가 아니다. */
export class RecordPage extends React.Component<
  Props,
  {values: string[]; error: string; confirm: boolean; busy: boolean}
> {
  private initial = this.props.columns.map((_, i) =>
    this.props.mode === 'copy' && i === 0 ? '' : this.props.row?.[i] || ''
  );
  state = {values: [...this.initial], error: '', confirm: false, busy: false};
  private heading: HTMLHeadingElement | null = null;
  componentDidMount() {
    this.heading?.focus();
  }
  /** 입력이 원래 값과 달라진 경우만 이탈 보호를 활성화한다. */
  private dirty = (values: string[]) => values.some((v, i) => v !== this.initial[i]);
  private change = (i: number, value: string) => {
    const values = [...this.state.values];
    values[i] = value;
    this.props.onGuard(this.dirty(values), false);
    this.setState({values});
  };
  private saving = false;
  private save = async () => {
    if (this.saving || this.state.busy || !this.state.confirm) return;
    this.saving = true;
    this.props.onGuard(this.dirty(this.state.values), true);
    this.setState({busy: true, error: ''});
    try {
      await this.props.onSave(this.state.values.map(v => v.trim()));
    } catch (e) {
      this.props.onGuard(this.dirty(this.state.values), false);
      this.setState({
        error: messageText(this.props.messages || {}, e instanceof DraftError ? e.messageId : 'UI.SAVE_FAILED'),
        busy: false,
        confirm: false
      });
    } finally {
      this.saving = false;
    }
  };
  render() {
    const detail = this.props.mode === 'detail';
    const label = {detail: '상세', create: '신규 등록', edit: '수정', copy: '복사등록'}[this.props.mode];
    const editing = !detail && !this.state.confirm;
    return (
      <RecordFrame
        label={`${this.props.title} ${label}`}
        recordId={detail ? this.props.row?.[0] : undefined}
        title={
          this.props.mode === 'create'
            ? `${this.props.title.replace(/ 관리$/, '')} 등록`
            : (detail && this.props.heading) || recordTitle(this.props.columns, this.props.row)
        }
        headingRef={n => {
          this.heading = n;
        }}
        // 등록·수정의 [취소]는 실행 버튼(footer)과 함께 머리말 오른쪽에 한 번만 둔다.
        actions={
          detail && (
            <button disabled={this.state.busy} onClick={this.props.onClose}>
              목록으로
            </button>
          )
        }
        footer={
          editing && (
            <>
              <button disabled={this.state.busy} onClick={this.props.onClose}>
                취소
              </button>
              <div className="grow" />
              <button className="primary" type="submit" form="record-form">
                저장 확인
              </button>
            </>
          )
        }
      >
        {detail && this.props.editable && (
          <HeaderActions>
            <button onClick={() => this.props.onMode('copy')}>복사등록</button>
            <button className="primary" onClick={() => this.props.onMode('edit')}>
              수정
            </button>
          </HeaderActions>
        )}
        {detail ? (
          <>
            {this.props.change}
            {this.props.customDetail ?? (
              <Section title="기본 정보">
                <DetailFields
                  fields={this.props.columns.map(
                    (c, i) => [headingLabel(c), stateLabel(this.state.values[i], c)] as const
                  )}
                />
              </Section>
            )}
            {this.props.reference}
            {/* 업무 조치 → 등록 및 수정 정보: 누가 언제 바꿨는지는 가장 덜 보는 참고 정보라 모든 상세에서 맨 아래에 둔다(04 U95). */}
            {this.props.operations}
            {this.props.readOnlyMetadata}
          </>
        ) : (
          <form
            id="record-form"
            onSubmit={e => {
              e.preventDefault();
              if (this.state.busy || this.state.confirm) return;
              if (this.state.values.some(v => !v.trim())) {
                this.setState({error: messageText(this.props.messages || {}, 'UI.REQUIRED')});
                return;
              }
              this.setState({confirm: true, error: ''});
            }}
          >
            <div className="form-grid">
              {this.props.columns.map((c, i) => (
                <label key={c}>
                  {c}
                  <input
                    required
                    aria-required={!(i === 0 && this.props.mode === 'edit')}
                    readOnly={i === 0 && this.props.mode === 'edit'}
                    disabled={this.state.busy || this.state.confirm}
                    value={this.state.values[i]}
                    onChange={e => this.change(i, e.target.value)}
                  />
                </label>
              ))}
            </div>
          </form>
        )}
        {this.state.error && <Feedback kind="error">{this.state.error}</Feedback>}
        {this.state.confirm && (
          <div className="notice" role="status">
            <b>
              <Message messages={this.props.messages} id="UI.SAVE_CONFIRM" />
            </b>
            <p>
              <Message messages={this.props.messages} id="UI.SAVE_DESCRIPTION" />
            </p>
            <button onClick={() => this.setState({confirm: false})} disabled={this.state.busy}>
              계속 편집
            </button>{' '}
            <button className="primary" disabled={this.state.busy} onClick={this.save}>
              확인 · 저장
            </button>
          </div>
        )}
      </RecordFrame>
    );
  }
}
