import * as React from 'react';
/** 조회 팝업. 화면 이동 없이 닫기/ESC/키보드 순환 및 원래 포커스 복귀를 보장한다. */
export class ReadDialog extends React.Component<{
  title: string;
  onClose: () => void;
  children?: React.ReactNode;
  footer?: React.ReactNode;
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
        if (
          sibling !== branch &&
          sibling instanceof HTMLElement &&
          !sibling.inert &&
          !['SCRIPT', 'STYLE', 'LINK'].includes(sibling.tagName)
        ) {
          sibling.inert = true;
          this.locked.push(sibling);
        }
      }
      branch = parent;
    }
    this.oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    this.root?.querySelector('button')?.focus();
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
  private keydown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      this.props.onClose();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = Array.from(
      this.root?.querySelectorAll<HTMLElement>(
        'button:not([disabled]),input:not([disabled]),select:not([disabled]),a[href],[tabindex="0"]'
      ) || []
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
    return (
      <div className="modal-backdrop">
        <div
          className="modal dashboard-dialog"
          role="dialog"
          aria-modal="true"
          aria-label={this.props.title}
          ref={n => {
            this.root = n;
          }}
        >
          <header className="modal-head">
            <h2>{this.props.title}</h2>
            <button aria-label="팝업 닫기" onClick={this.props.onClose}>
              ×
            </button>
          </header>
          <div className="modal-body">{this.props.children}</div>
          <footer className="modal-footer">
            {this.props.footer}
            <div className="grow" />
            <button onClick={this.props.onClose}>닫기</button>
          </footer>
        </div>
      </div>
    );
  }
}
