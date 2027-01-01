import * as React from 'react';
import {Section} from '../pages/Section';

/**
 * 등록·수정 화면의 입력 묶음(모든 메뉴 공통): 글자 제목 + 입력 표. 상세의 섹션·항목 표와 같은 모양이다.
 * 표 한 칸은 '항목 이름 | 입력'이다. `<label>항목 이름<input/></label>`을 넣으면 공통 CSS가 이름 칸과 입력 칸으로 나눈다.
 */
export function FormSection({title, caption, action, note, children}: {title: string; caption?: React.ReactNode; action?: React.ReactNode; note?: React.ReactNode; children: React.ReactNode}) {
  return (
    <Section title={title} caption={caption} action={action}>
      <div className="form-grid">{children}</div>
      {note && <p className="section-note">{note}</p>}
    </Section>
  );
}

/** 입력 하나로 끝나지 않는 칸(이름 | 여러 입력·버튼). 입력이 하나면 `<label>`을 쓴다. */
export function FormField({name, wide, required, children}: {name: string; wide?: boolean; required?: boolean; children: React.ReactNode}) {
  return (
    <div className={'form-field' + (wide ? ' wide' : '')} role="group" aria-label={name}>
      <span className="form-name" aria-required={required || undefined}>
        {name}
      </span>
      <div className="form-control">{children}</div>
    </div>
  );
}

/**
 * 여러 개를 더하는 입력(통신 설정·규칙)의 상자 하나: 머리줄(이름 | 버튼) + 입력 표 + 소제목 묶음(FormGroup).
 * 상자는 한 겹이다. 안에 다른 상자나 섹션을 넣지 않는다.
 */
export function FormBox({title, label, className = '', aside, actions, children}: {title: React.ReactNode; label: string; className?: string; aside?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode}) {
  return (
    <article className={'form-box ' + className} aria-label={label}>
      <header>
        <b>{title}</b>
        {aside}
        {actions && <div className="form-box-actions">{actions}</div>}
      </header>
      {children}
    </article>
  );
}

/** 미리보기 결과를 처음부터 읽게 한다. 키보드 초점은 실행 버튼에 그대로 둔다. */
export function FormResult({text, label}: {text: string; label: string}) {
  const output = React.useRef<HTMLPreElement>(null);
  React.useEffect(() => {
    const element = output.current;
    if (!element || !text) return;
    element.scrollTop = 0;
    element.scrollIntoView({block: 'nearest', inline: 'nearest'});
  }, [text]);
  return text ? (
    <pre ref={output} className="form-result" role="status" tabIndex={0} aria-label={label}>
      {text}
    </pre>
  ) : null;
}

/** 상자(FormBox) 안의 소제목 묶음. folded를 주면 접어 두고 필요할 때만 편다(고급 설정). */
export function FormGroup({title, note, folded, children}: {title: string; note?: React.ReactNode; folded?: boolean; children: React.ReactNode}) {
  const body = (
    <>
      <div className="form-grid">{children}</div>
      {note && <p className="section-note">{note}</p>}
    </>
  );
  return folded ? (
    <details className="form-group">
      <summary>{title}</summary>
      {body}
    </details>
  ) : (
    <div className="form-group" role="group" aria-label={title}>
      <h4>{title}</h4>
      {body}
    </div>
  );
}
