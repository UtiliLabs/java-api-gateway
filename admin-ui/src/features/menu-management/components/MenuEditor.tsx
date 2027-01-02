import * as React from 'react';
import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {RequiredNote} from '../../../shared/ui/forms/RequiredNote';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {Section} from '../../../shared/ui/pages/Section';
import {FormSection} from '../../../shared/ui/forms/FormParts';
import {childrenOf, MenuFields, MenuNode, MenuSnapshot, menuPath, nextMenuId} from '../model/menu-contract';
import type {MenuPageState as State} from '../model/menu-page-state';

/**
 * 표시 위치 선택지. 숫자를 직접 입력하지 않고 "맨 앞 / ○○ 다음"으로 고르면 순서 값을 계산한다.
 * 현재 위치는 원래 값을 유지하고, 다른 위치는 앞뒤 메뉴 순서의 중간값(정수)을 사용한다.
 */
const positions = (nodes: readonly MenuNode[], form: MenuFields): [string, number][] => {
  const sib = childrenOf(nodes, form.parent || null).filter(n => n.id !== form.id);
  const out: [string, number][] = [];
  const mid = (a: number, b: number) => Math.floor((a + b) / 2);
  sib.forEach((n, k) => {
    const prev = k === 0 ? -1 : sib[k - 1].order;
    const value = k === 0 ? Math.max(0, n.order - 5) : mid(prev, n.order);
    out.push([k === 0 ? `맨 앞 (${n.name} 앞)` : `${sib[k - 1].name} 다음`, value]);
  });
  out.push([sib.length ? `맨 뒤 (${sib[sib.length - 1].name} 다음)` : '첫 메뉴', (sib[sib.length - 1]?.order ?? 0) + 10]);
  // 현재 순서가 선택지에 없으면(수정 시) 그대로 유지하는 항목을 맨 위에 둔다.
  if (!out.some(([, v]) => v === form.order) && Number.isFinite(form.order) && form.order > 0)
    out.unshift(['현재 위치 유지', form.order]);
  return out;
};

interface Props {
  state: Readonly<State>;
  focus: (heading: HTMLHeadingElement | null) => void;
  load: () => Promise<void>;
  disabled: boolean;
  field: <K extends keyof MenuFields>(key: K, value: MenuFields[K]) => void;
  validate: (save: boolean) => Promise<void>;
  cancel: () => void;
  tree: (snapshot: MenuSnapshot) => React.ReactNode;
}

/** 편집 중인 탐색 그룹과 업무 화면의 배치·표시 순서를 입력받고 검증 결과를 표시한다. */
export function MenuEditor({state, focus, load, disabled, field, validate, cancel, tree}: Props) {
  const {snapshot: s, editor: e, saving, preview, uncertain} = state;
  const nodes = s?.nodes || [];
  const row = nodes.find(n => n.id === state.selected);
  const groups = nodes.filter(n => n.kind === 'group');
  const form = e?.fields;
  if (!e || !form) return null;
  // 수정은 바꾼 값이 있어야 저장한다(모든 메뉴 공통, 04 U124).
  const unchanged =
    e.kind === 'edit' && !!row && row.name === form.name && (row.parent ?? '') === form.parent && row.order === form.order && row.visible === form.visible;
  return (
    <RecordFrame
      label="메뉴 편집"
      title={e.kind === 'edit' ? `메뉴 수정 · ${form.id}` : e.kind === 'place' ? '업무 화면 등록' : '탐색 그룹 등록'}
      headingRef={n => {
        focus(n);
      }}
      actions={
        <button disabled={saving} onClick={cancel}>
          취소
        </button>
      }
      footer={
        <>
          <button onClick={cancel} disabled={saving}>
            취소
          </button>
          <div className="grow" />
          <button disabled={disabled} onClick={() => void validate(false)}>
            검증
          </button>
          <button className="primary" type="submit" form="menu-form" disabled={disabled || unchanged} title={unchanged ? '변경한 내용이 없습니다.' : undefined}>
            저장
          </button>
        </>
      }
    >
      <form
        id="menu-form"
        onSubmit={x => {
          x.preventDefault();
          void validate(true);
        }}
      >
        <RequiredNote />
        <FormSection title="기본 정보">
          <label>
            메뉴 ID
            <input
              aria-label="메뉴 ID"
              disabled
              value={
                e.kind === 'create'
                  ? nextMenuId(nodes, form.parent || null)
                  : (nodes.find(n => n.id === form.id)?.parent ?? '') !== form.parent
                    ? `${form.id} → ${nextMenuId(nodes, form.parent || null, form.id)} (이동 시 새로 부여)`
                    : form.id
              }
            />
          </label>
          <label>
            메뉴 이름
            <input
              aria-label="메뉴 이름"
              aria-required="true"
              value={form.name}
              disabled={disabled}
              required
              maxLength={80}
              onChange={x => field('name', x.target.value)}
            />
          </label>
          <label>
            유형
            <input
              disabled
              value={
                e.kind === 'create' ? '탐색 그룹' : nodes.find(n => n.id === form.id)?.kind === 'group' ? '탐색 그룹' : '업무 화면'
              }
            />
          </label>
          <label>
            상위 메뉴
            <select
              required={e.kind === 'place' || row?.kind === 'screen'}
              aria-label="상위 메뉴"
              aria-required="true"
              value={form.parent}
              disabled={disabled || (!!row?.protected && e.kind === 'edit')}
              onChange={x => field('parent', x.target.value)}
            >
              {/* 탐색 그룹은 최상위(1단계)에도 둘 수 있다. 업무 화면은 그룹 아래에만 둔다. */}
              {(e.kind === 'create' || nodes.find(n => n.id === form.id)?.kind === 'group') && (
                <option value="">최상위 (1단계)</option>
              )}
              {e.kind === 'place' && <option disabled value="">상위 메뉴 선택</option>}
              {groups
                .filter(g =>
                  e.kind === 'create' || nodes.find(n => n.id === form.id)?.kind === 'group' ? g.root && g.id !== form.id : g.id !== form.id
                )
                .map(g => (
                  <option key={g.id} value={g.id}>
                    {g.id} · {menuPath(nodes, g.id)}
                  </option>
                ))}
            </select>
          </label>
          <label>
            표시 위치
            <select
              aria-label="표시 위치"
              aria-required="true"
              value={String(form.order)}
              disabled={disabled || (!!row?.protected && e.kind === 'edit')}
              onChange={x => field('order', Number(x.target.value))}
            >
              {positions(nodes, form).map(([label, order]) => (
                <option key={label} value={String(order)}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            표시 여부
            <select
              aria-label="표시 여부"
              value={form.visible ? 'SHOW' : 'HIDE'}
              disabled={disabled || (!!row?.protected && e.kind === 'edit')}
              onChange={x => field('visible', x.target.value === 'SHOW')}
            >
              <CodeOptions group="MENU_VISIBILITY" only={['SHOW', 'HIDE']} />
            </select>
          </label>
        </FormSection>
      </form>
      {state.error && <Feedback kind="error">{state.error}</Feedback>}
      {uncertain && <button onClick={() => void load()}>최신 메뉴 다시 조회</button>}
      {preview && (
        <Section title="검증 결과 미리보기" caption="검증 완료 · 저장 전">
          {tree(preview)}
        </Section>
      )}
    </RecordFrame>
  );
}
