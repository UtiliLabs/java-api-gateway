import type {MessageMap} from '../../messages/catalog';
import * as React from 'react';
import {createPortal} from 'react-dom';
import {Message} from '../../messages/Message';
interface Props {
  messages?: MessageMap;
  title: string;
  message: string;
  /** 메시지 아래 추가 내용(예: 보존 기간 단축 시 예상 삭제 대상과 확인 체크). 확인 가능 여부는 confirmDisabled로 묶는다. */
  details?: React.ReactNode;
  /** 여러 입력 칸을 받는 경우 공통 입력 팝업의 폭과 간격을 사용한다. */
  formLayout?: boolean;
  confirmLabel: string;
  busy?: boolean;
  confirmDisabled?: boolean;
  cancelLabel?: string;
  returnFocus?: HTMLElement | null;
  onCancel: () => void;
  onConfirm: () => void;
}
/** 공통 이탈 확인. 본인 확인 비밀번호가 있으면 그 칸에서, 없으면 안전한 취소 버튼에서 시작하고 키보드 접근을 보장한다. */
export class ConfirmDialog extends React.Component<Props> {
  private root: HTMLDivElement | null = null;
  private previous: HTMLElement | null = null;
  private locked: HTMLElement[] = [];
  componentDidMount() {
    this.previous = this.props.returnFocus || (document.activeElement as HTMLElement);
    // 중첩된 검토 모달도 Shell 탐색과 다른 업무 조작을 차단한다. 기존 inert 소유권은 보존한다.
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
    (this.root?.querySelector<HTMLElement>('input[type=password]:not([disabled])') || this.root?.querySelector<HTMLElement>('button:not([disabled])'))?.focus();
    document.addEventListener('keydown', this.keydown);
  }

  componentWillUnmount() {
    document.removeEventListener('keydown', this.keydown);
    this.locked.forEach(el => {
      el.inert = false;
    });
    const previous = this.previous;
    requestAnimationFrame(() => {
      if (
        previous?.isConnected &&
        !previous.closest('[inert]') &&
        // 아래에 입력 팝업이 남아 있으면 그 팝업 안으로만 돌려준다.
        Array.from(document.querySelectorAll('[aria-modal="true"]')).every(m => m.contains(previous)) &&
        (document.activeElement === document.body || !document.activeElement?.isConnected)
      )
        previous.focus();
    });
  }
  private keydown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (!this.props.busy) this.props.onCancel();
    }
    // 비밀번호를 입력하고 Enter를 누르면 확인 버튼과 같다.
    if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type === 'password' && this.root?.contains(e.target)) {
      e.preventDefault();
      if (!this.props.busy && !this.props.confirmDisabled) this.props.onConfirm();
    }
    if (e.key === 'Tab') {
      // 추가 내용의 체크 상자도 탭 순환에 포함한다.
      const buttons = this.root?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])');
      if (!buttons?.length) return;
      const first = buttons[0],
        last = buttons[buttons.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };
  render() {
    // 팝업은 문서 맨 위(body)에 그려 사이드바·상단 줄까지 덮는다(화면 안 고정·쌓임 순서에 영향받지 않음).
    return createPortal(
      <div className="modal-backdrop">
        <div
          className={this.props.formLayout ? 'modal form-dialog' : 'modal confirm-modal'}
          role="alertdialog"
          aria-modal="true"
          aria-label={this.props.title}
          aria-busy={!!this.props.busy}
          ref={n => {
            this.root = n;
          }}
        >
          <header className="modal-head">
            <h2>{this.props.title}</h2>
          </header>
          <div className="modal-body">
            <p>{this.props.message}</p>
            {this.props.details}
          </div>
          <footer className="modal-footer">
            <div className="grow" />
            <button disabled={this.props.busy} onClick={this.props.onCancel}>
              {/* 확인 버튼이 '변경 취소'·'신청 취소'면 [취소]가 두 개로 보이지 않게 [닫기]로 쓴다. */}
              {this.props.cancelLabel || (this.props.confirmLabel.includes('취소') ? '닫기' : <Message messages={this.props.messages} id="UI.CANCEL" />)}
            </button>
            <button className="primary" disabled={this.props.busy || this.props.confirmDisabled} onClick={this.props.onConfirm}>
              {this.props.busy ? <Message messages={this.props.messages} id="UI.PROCESSING" /> : this.props.confirmLabel}
            </button>
          </footer>
        </div>
      </div>,
      document.body
    );
  }
}
