import * as React from 'react';
import {ConfirmDialog} from '../dialogs/ConfirmDialog';

interface Props {
  formId?: string;
  busy: boolean;
  confirm: boolean;
  uncertain: boolean;
  canValidate: boolean;
  canSave: boolean;
  /** 수정 화면에서 아직 바꾼 값이 없는가. [저장]을 잠그고 이유를 보인다. */
  unchanged?: boolean;
  cancelLabel: string;
  validateLabel: string;
  saveLabel: string;
  confirmTitle: string;
  confirmMessage: string;
  /** 확인 창 추가 내용(영향 미리보기 등). */
  confirmDetails?: React.ReactNode;
  /** 확인 창의 확인 버튼만 막는 사유(예: 삭제 대상 확인 체크 전). */
  confirmBlocked?: boolean;
  confirmLabel: string;
  recovery: React.ReactNode;
  onCancel: () => void;
  onValidate: () => void;
  onContinue: () => void;
  onConfirm: () => void;
}

/**
 * 등록·수정 화면 실행 버튼의 공통 내용: [취소] … [검증] [저장] + 저장 확인 창. RecordFrame의 footer에 넣으면 머리 띠 오른쪽에 그려진다.
 * 권한과 상태 전이는 업무 소유자가 결정한다.
 */
export function CandidateActions(p: Props) {
  // 결과 불명일 때에는 저장 진입점을 제거하고 권위 재조회만 제공한다.
  if (p.uncertain) return <>{p.recovery}</>;
  return (
    <>
      <button type="button" disabled={p.busy} onClick={p.onCancel}>
        {p.cancelLabel}
      </button>
      <div className="grow" />
      {p.canValidate && (
        <button type="button" disabled={p.busy} onClick={p.onValidate}>
          {p.validateLabel}
        </button>
      )}
      <button type="submit" form={p.formId} className="primary" disabled={p.busy || !p.canSave || p.unchanged} title={p.unchanged ? '변경한 내용이 없습니다.' : undefined}>
        {p.saveLabel}
      </button>
      {p.confirm && (
        <ConfirmDialog
          title={p.confirmTitle}
          message={p.confirmMessage}
          details={p.confirmDetails}
          confirmLabel={p.confirmLabel}
          cancelLabel="계속 편집"
          busy={p.busy}
          confirmDisabled={!p.canSave || !!p.confirmBlocked}
          onCancel={p.onContinue}
          onConfirm={() => {
            if (!p.busy && p.canSave && !p.confirmBlocked) p.onConfirm();
          }}
        />
      )}
    </>
  );
}
