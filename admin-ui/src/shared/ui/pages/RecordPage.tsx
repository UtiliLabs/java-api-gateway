import {headingLabel, stateLabel} from '../display-labels';
import {Message} from '../../messages/Message';
import {MessageMap, messageText, DraftError} from '../../messages/catalog';
import * as React from 'react';
import {Feedback} from '../feedback/Feedback';
import {RecordHeader} from './RecordHeader';
import {DetailFields} from './DetailFields';
import type {Row} from '../../api/ui-port';
interface Props {
  readOnlyMetadata?: React.ReactNode;
  customDetail?: React.ReactNode;
  /** 상세 제목 재정의(업무 상세 모델 제목 등). */
  heading?: string;
  /** 상세 하단 '변경·적용 처리' 영역(사용 중지·승인 신청·동기화·삭제·수정). 권한 없는 사용자는 상위에서 생략한다. */
  operations?: React.ReactNode;
  messages?: MessageMap;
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
    return (
      <section className="panel record-page" aria-label={`${this.props.title} ${label}`}>
        <RecordHeader
          eyebrow={`${this.props.title} · ${label}`}
          title={
            this.props.mode === 'create'
              ? `${this.props.title} 신규 등록`
              : (this.props.mode === 'detail' && this.props.heading) || recordTitle(this.props.columns, this.props.row)
          }
          headingRef={n => {
            this.heading = n;
          }}
          actions={
            <button disabled={this.state.busy} onClick={this.props.onClose}>
              목록으로
            </button>
          }
        />
        <div className="record-body">
          {detail ? (
            <>
              {this.props.customDetail ?? (
                <DetailFields
                  fields={this.props.columns.map(
                    (c, i) => [headingLabel(c), stateLabel(this.state.values[i], c)] as const
                  )}
                />
              )}
              {this.props.operations && <div className="record-operations">{this.props.operations}</div>}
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
          {detail && this.props.readOnlyMetadata}
          {detail && this.props.reference}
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
        </div>
        <footer className="record-footer">
          {!detail && (
            <button disabled={this.state.busy} onClick={this.props.onClose}>
              취소
            </button>
          )}
          <div className="grow" />
          {detail && this.props.editable && (
            <div className="record-actions">
              <button onClick={() => this.props.onMode('copy')}>복사등록</button>
              <button className="primary" onClick={() => this.props.onMode('edit')}>
                수정
              </button>
            </div>
          )}
          {!detail && !this.state.confirm && (
            <button className="primary" type="submit" form="record-form">
              저장 확인
            </button>
          )}
        </footer>
      </section>
    );
  }
}
