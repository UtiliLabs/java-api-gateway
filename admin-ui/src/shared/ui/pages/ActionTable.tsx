import * as React from 'react';

/** 상세 화면 '업무 조치' 표(모든 메뉴 공통): 한 줄에 조치 묶음 하나(묶음 이름 | 버튼·설명). 항목 표와 같은 모양이다. */
export function ActionTable({children}: {children: React.ReactNode}) {
  return <div className="action-table">{children}</div>;
}

/**
 * 조치 묶음 한 줄. 버튼 아래 설명은 꼭 필요한 한 문장만 둔다(자세한 설명은 버튼에 마우스를 올리면 보인다).
 * @param blocked 지금 상태 때문에 쓸 수 없는 버튼 [버튼 이름, 이유]. 이유가 같은 버튼은 한 줄로 묶어 보인다.
 */
export function ActionRow({
  name,
  children,
  note,
  blocked = []
}: {
  name: string;
  children?: React.ReactNode;
  note?: React.ReactNode;
  blocked?: readonly (readonly [string, string])[];
}) {
  const reasons = new Map<string, string[]>();
  for (const [label, why] of blocked) if (why) reasons.set(why, [...(reasons.get(why) || []), label]);
  return (
    <div className="action-row" role="group" aria-label={name}>
      <div className="action-name">{name}</div>
      <div className="action-cell">
        {children && <div className="action-buttons">{children}</div>}
        {note && <p>{note}</p>}
        {[...reasons].map(([why, labels]) => (
          <p key={why}>
            <b>{labels.join(' · ')}</b> {why}
          </p>
        ))}
      </div>
    </div>
  );
}
