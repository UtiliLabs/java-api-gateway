import {CodeOptions} from '../../../shared/codes/CodeOptions';
import {RequiredNote} from '../../../shared/ui/forms/RequiredNote';
import {Entry} from '../model/catalog-contract';
import {FormSection} from '../../../shared/ui/forms/FormParts';
import type {CatalogPageProps as Props, CatalogPageState as State} from '../model/catalog-page-state';

interface FormProps {
  kind: Props['kind'];
  s: Readonly<State>;
  e: Entry;
  change: (patch: Partial<Entry>) => void;
  validate: (confirm: boolean) => Promise<void>;
}

/** 등록·수정 입력(공통 입력 표). 그룹·식별 코드는 등록할 때만 정한다. */
export function CatalogForm({kind, s, e, change, validate}: FormProps) {
  const fixed = s.mode === 'edit';
  return (
    <form
      id="catalog-form"
      onSubmit={ev => {
        ev.preventDefault();
        void validate(true);
      }}
    >
      <RequiredNote />
      <fieldset disabled={s.busy || !!s.confirm}>
        <FormSection
          title="기본 정보"
          note={`허용 변수: ${e.variables.map(v => '{' + v + '}').join(', ') || '없음'} · 다른 설정이 쓰고 있는 항목은 사용 중지할 수 없습니다.`}
        >
          <label>
            그룹
            <input
              aria-required={!fixed}
              disabled={fixed || kind === 'message'}
              value={e.group}
              placeholder={kind === 'code' ? 'BIZ_CATEGORY' : 'CUSTOM'}
              onChange={ev => change({group: ev.target.value, id: ''})}
            />
          </label>
          <label>
            식별 코드
            <input
              aria-required={!fixed}
              disabled={fixed}
              value={e.id}
              placeholder="GROUP.CODE"
              onChange={ev => change({id: ev.target.value})}
            />
          </label>
          <label>
            이름
            <input aria-required="true" maxLength={80} value={e.name} onChange={ev => change({name: ev.target.value})} />
          </label>
          <label>
            사용 여부
            <select
              disabled={e.protected || e.references > 0 || !s.snapshot?.canChangeStatus}
              value={e.enabled ? 'Y' : 'N'}
              onChange={ev => change({enabled: ev.target.value === 'Y'})}
            >
              <CodeOptions group="USE_YN" />
            </select>
          </label>
          <label className="wide">
            {kind === 'message' ? '표시 문구' : '설명'}
            <textarea aria-required={kind === 'message'} maxLength={1000} rows={4} value={e.text} onChange={ev => change({text: ev.target.value})} />
          </label>
        </FormSection>
      </fieldset>
    </form>
  );
}
