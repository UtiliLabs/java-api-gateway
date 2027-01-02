/** 메뉴 표시 계약. 제품 route/action 및 서버 인가와 별개의 읽기·변경 모델이다. */
export interface MenuNode {
  id: string;
  name: string;
  kind: 'screen' | 'group';
  parent: string | null;
  order: number;
  visible: boolean;
  route: string | null;
  columnDefaults?: readonly string[];
  /** 제품 카탈로그에서 받은 사용 대상 코드다. 탐색 그룹에는 표시하지 않는다. */
  audience?: string;
  root: boolean;
  user: boolean;
  protected: boolean;
  references: number;
  revision: number;
  createdByName?: string;
  updatedByName?: string;
  createdBy: string;
  createdAt: string;
  updatedBy: string;
  updatedAt: string;
}
export interface MenuSnapshot {
  version: number;
  nodes: MenuNode[];
  permissions: readonly string[];
}
export interface MenuFields {
  id: string;
  name: string;
  parent: string;
  order: number;
  visible: boolean;
}
export type MenuCommand =
  | {kind: 'create' | 'place' | 'edit'; fields: MenuFields; version: number}
  | {kind: 'columns'; id:string; defaults:readonly string[]; version:number}
  | {kind: 'visibility'; id: string; visible: boolean; version: number}
  | {kind: 'delete'; id: string; version: number};
export interface MenuPort {
  navigation(): Promise<readonly MenuNode[]>;
  read(): Promise<MenuSnapshot>;
  validate(command: MenuCommand): Promise<MenuSnapshot>;
  apply(command: MenuCommand): Promise<void>;
}
export class MenuError extends Error {
  constructor(
    readonly status: 403 | 409 | 422,
    message: string
  ) {
    super(message);
    this.name = 'MenuError';
  }
}
/** 실제 서버의 미연결 기본 거부. 검토 대역을 참조하지 않는다. */
export const unavailableMenu: MenuPort = {
  async navigation() {
    throw new Error('탐색 메뉴 API 미연결');
  },
  async read() {
    throw new Error('메뉴 조회 API 미연결');
  },
  async validate() {
    throw new Error('메뉴 검증 API 미연결');
  },
  async apply() {
    throw new Error('메뉴 변경 API 미연결');
  }
};
