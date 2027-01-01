import * as React from 'react';
import {createPortal} from 'react-dom';
/**
 * 조회·입력 공통 팝업. 화면 이동 없이 닫기/ESC/키보드 순환 및 원래 포커스 복귀를 보장한다.
 * 입력 팝업(form)은 첫 입력 칸에서 시작하고 [취소]로 닫으며, 처리 중(busy)에는 닫히지 않는다.
 */
export class ReadDialog extends React.Component<{
  title: string;
  onClose: () => void;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  /** [닫기] 오른쪽에 둘 실행 버튼(입력 팝업의 [저장]·[확정] 등). 버튼 순서는 [닫기] [실행]으로 모든 팝업이 같다. */
  footerEnd?: React.ReactNode;
  /** 입력 팝업. 칸 이름을 입력 칸 위에 두는 좁은 폭을 쓴다. */
  form?: boolean;
  /** 처리 중이거나 아직 닫으면 안 되는 단계. 닫기·ESC를 막는다. */
  busy?: boolean;
  /** 닫기 버튼 대신 footer의 버튼으로만 끝낸다(한 번만 보이는 복구 코드 등). */
  locked?: boolean;
}> {
  private root: HTMLDivElement | null = null;
  private previous: HTMLElement | null = null;
  private locked: HTMLElement[] = [];
  private oldOverflow = '';
  componentDidMount() {
    this.previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    let branch: HTMLElement | null = this.root;
    while (branch && branch !== document.body) {
      const parent: HTMLElement | null = branch.parentElement;
      if (!parent) break;
      for (const sibling of Array.from(parent.children)) {
        if (sibling !== branch && sibling instanceof HTMLElement && !sibling.inert && !['SCRIPT', 'STYLE', 'LINK'].includes(sibling.tagName)) {
          sibling.inert = true;
          this.locked.push(sibling);
        }
      }
      branch = parent;
    }
    this.oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const field = this.props.form && this.root?.querySelector<HTMLElement>('.modal-body :is(input, select, textarea):not([disabled])');
    (field || this.root?.querySelector('button'))?.focus();
    document.addEventListener('keydown', this.keydown);
  }
  componentWillUnmount() {
    document.removeEventListener('keydown', this.keydown);
    this.locked.forEach(el => (el.inert = false));
    document.body.style.overflow = this.oldOverflow;
    const p = this.previous;
    requestAnimationFrame(() => {
      if (p?.isConnected && !p.closest('[inert]')) p.focus();
    });
  }
  private close = () => {
    if (!this.props.busy && !this.props.locked) this.props.onClose();
  };
  private keydown = (e: KeyboardEvent) => {
    // 이 팝업 위에 확인창이 떠 있으면 키는 확인창이 받는다. 열린 후보 목록·달력의 ESC는 그 목록만 닫는다.
    if (e.defaultPrevented || this.root?.closest('[inert]')) return;
    if (e.key === 'Escape') {
      if (document.querySelector('.ant-picker-dropdown:not(.ant-picker-dropdown-hidden)')) return;
      e.preventDefault();
      this.close();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = Array.from(
      this.root?.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex="0"]') || []
    ).filter(el => el.getClientRects().length && !el.closest('[inert]'));
    if (!items.length) return;
    const first = items[0],
      last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };
  render() {
    // 팝업은 문서 맨 위(body)에 그려 사이드바·상단 줄까지 덮는다(화면 안 고정·쌓임 순서에 영향받지 않음).
    return createPortal(
      <div className="modal-backdrop">
        <div
          className={'modal dashboard-dialog' + (this.props.form ? ' form-dialog' : '')}
          role="dialog"
          aria-modal="true"
          aria-label={this.props.title}
          aria-busy={!!this.props.busy}
          ref={n => {
            this.root = n;
          }}
        >
          <header className="modal-head">
            <h2>{this.props.title}</h2>
            {!this.props.locked && (
              <button type="button" aria-label="팝업 닫기" disabled={this.props.busy} onClick={this.close}>
                ×
              </button>
            )}
          </header>
          <div className="modal-body">{this.props.children}</div>
          {/* 본문의 버튼으로만 끝내는 단계(locked)에는 빈 버튼 줄을 두지 않는다. */}
          {(!this.props.locked || this.props.footer || this.props.footerEnd) && (
            <footer className="modal-footer">
              {this.props.footer}
              <div className="grow" />
              {!this.props.locked && (
                <button type="button" disabled={this.props.busy} onClick={this.close}>
                  {this.props.form ? '취소' : '닫기'}
                </button>
              )}
              {this.props.footerEnd}
            </footer>
          )}
        </div>
      </div>,
      document.body
    );
  }
}
