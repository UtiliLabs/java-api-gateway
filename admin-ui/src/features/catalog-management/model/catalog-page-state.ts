import type {TablePreferenceContextValue} from '../../../shared/ui/tables/table-preferences';
import {CatalogKind, CatalogPort, CatalogSnapshot, Entry} from './catalog-contract';
import {MessageMap} from '../../../shared/messages/catalog';
import {type ExcelPort} from '../../../shared/api/excel-port';
import type {SettingsWorkbookPort, WorkbookKind} from '../../../shared/api/settings-workbook-port';

export interface CatalogPageProps {
  preferences?: TablePreferenceContextValue;
  /** 설정 전체 엑셀(04 U83). 미연결이면 [엑셀 업로드]·설정 전체 내려받기를 비활성 + 사유로 보인다. */
  workbook?: SettingsWorkbookPort;
  environment?: string;
  messages?: MessageMap;
  kind: CatalogKind;
  port: CatalogPort;
  /** 목록 엑셀 다운로드. 내려받은 파일이 [엑셀 업로드] 양식이다(02 UI-48). */
  excel?: ExcelPort;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (run: () => void) => void;
  onApplied: () => void;
}
export interface CatalogPageState {
  excelFile?: File | null;
  workbookKind?: WorkbookKind | null;
  workbookIds?: readonly string[];
  excelOpen: boolean;
  snapshot: CatalogSnapshot | null;
  selected: string | null;
  mode: 'list' | 'detail' | 'create' | 'edit' | 'copy';
  entry: Entry | null;
  busy: boolean;
  error: string;
  notice: string;
  pendingSync?: boolean;
  confirm: 'save' | null;
  uncertain: boolean;
  validated: boolean;
  /** 수정 화면을 연 뒤 값을 바꿨는가(저장 버튼 잠금 판정). */
  edited?: boolean;
}
