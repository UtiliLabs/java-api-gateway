import * as React from 'react';
/**
 * 엑셀 올리기(업로드) 버튼. 내려받기는 목록 표의 [엑셀 다운로드]가 담당하며, 올리기는 내려받은 파일과 같은 양식만 받는다(02 UI-48).
 * disabledReason이 있으면 버튼을 비활성화하고 사유를 보여 준다(서버 미연결 등 상태 사유). 업로드 권한이 없으면 호출하는 쪽이 이 버튼을 그리지 않는다(04 U88).
 */
export class ExcelToolbar extends React.Component<{onFile: (file: File) => void; canWrite?: boolean; disabledReason?: string}> {
  private input: HTMLInputElement | null = null;
  render() {
    const {onFile, canWrite = true} = this.props;
    return (
      <span className="excel-inline-actions">
        {canWrite && (
          <span className="excel-inline-actions">
            <button
              disabled={!!this.props.disabledReason}
              title={this.props.disabledReason || '[엑셀 다운로드]로 받은 파일(같은 양식)을 고쳐 올립니다. 올린 내용은 검증한 뒤 변경으로 저장하며, 승인·적용하면 반영됩니다.'}
              onClick={() => this.input?.click()}
            >
              엑셀 업로드
            </button>
            <input
              ref={el => {
                this.input = el;
              }}
              type="file"
              accept=".xlsx"
              aria-label="엑셀 파일 선택"
              onChange={e => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) onFile(file);
              }}
            />
          </span>
        )}
      </span>
    );
  }
}
