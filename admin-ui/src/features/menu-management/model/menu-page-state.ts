import type {TablePreferenceContextValue} from '../../../shared/ui/tables/table-preferences';
import type {MessageMap} from '../../../shared/messages/catalog';
import {type ExcelPort} from '../../../shared/api/excel-port';
import {MenuCommand, MenuFields, MenuPort, MenuSnapshot} from './menu-contract';

export interface MenuPageProps {
  lists:(route:string)=>readonly import('../../../shared/ui/tables/column-layout').ColumnList[];
  preferences?: TablePreferenceContextValue;
  messages?: MessageMap;
  port: MenuPort;
  /** 목록 엑셀 다운로드(내려받기 전용 · 메뉴 구조는 화면에서만 바꾼다). */
  excel?: ExcelPort;
  openRoles?: () => void;
  onMenu: (snapshot: MenuSnapshot | null) => void;
  onGuard: (dirty: boolean, saving: boolean) => void;
  requestLeave: (action: () => void) => void;
}
export interface MenuPageState {
  snapshot: MenuSnapshot | null;
  busy: boolean;
  saving: boolean;
  error: string;
  placed?: boolean;
  notice: string;
  selected: string | null;
  editor: null | {kind: 'create' | 'place' | 'edit'; fields: MenuFields; version: number; original: string | null};
  preview: MenuSnapshot | null;
  confirm: MenuCommand | null;
  uncertain: boolean;
  currentPreview: boolean;
  group: string;
}
