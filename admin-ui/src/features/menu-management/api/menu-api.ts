import {ApiFailure, route, type AdminHttp} from '../../../shared/api/http/admin-http';
import {MenuError, type MenuCommand, type MenuNode, type MenuPort, type MenuSnapshot} from '../model/menu-contract';

/** 서버가 판정한 보호 상태와 변경 정보를 표시용 값으로 바꾼다. 그룹 참조는 서버의 삭제 검사에 맡긴다. */
type Item = Omit<MenuNode, 'protected' | 'createdBy' | 'createdAt' | 'updatedAt' | 'updatedBy'> & {
  locked: boolean;
  createdAt: string | null;
  updatedAt: string | null;
  createdBy: string | null;
  updatedBy: string | null;
};
interface Tree {version: number; nodes: Item[]}

function menuNode({locked, createdAt, updatedAt, createdBy, updatedBy, ...node}: Item): MenuNode {
  return {...node, protected: locked, createdAt: createdAt ?? '', updatedAt: updatedAt ?? '',
    createdBy: createdBy ?? '', updatedBy: updatedBy ?? ''};
}

/** 사전 검증과 저장에서 같은 필드를 사용한다. 생성 ID와 최종 위치는 서버가 결정한다. */
function commandOf(command: MenuCommand) {
  if (command.kind === 'columns') return {kind:'columns',id:command.id,body:{defaults:command.defaults}} as const;
  if (command.kind === 'delete') return {kind: 'delete', id: command.id, body: undefined} as const;
  if (command.kind === 'visibility') return {kind: 'visibility', id: command.id, body: {visible: command.visible}} as const;
  const {id, name, order, visible, parent} = command.fields;
  const body = {name, order, visible, ...(parent ? {parent} : {})};
  return command.kind === 'create' ? {kind: 'create', id: undefined, body} as const : {kind: 'edit', id, body} as const;
}

async function request<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!(error instanceof ApiFailure) || !error.status || error.status >= 500) throw error;
    const status = error.status === 409 ? 409 : error.status === 401 || error.status === 403 ? 403 : 422;
    throw new MenuError(status, error.summary);
  }
}

/** 탐색은 현재 사용자의 허용 트리만 읽는다. 관리 화면은 숨긴 메뉴를 포함한 별도 트리와 버전을 쓴다. */
export function menuApi(http: AdminHttp, allowed: (key: string) => boolean): MenuPort {
  const snapshot = (tree: Tree): MenuSnapshot => ({
    version: tree.version,
    nodes: tree.nodes.map(menuNode),
    permissions: [
      ...(allowed('menu-management:view') ? ['menu.read'] : []),
      ...(allowed('menu-management:edit') ? ['menu.create', 'menu.edit', 'menu.delete'] : [])
    ]
  });
  return {
    navigation: () => request(async () => (await http.get<Item[]>('navigation')).map(menuNode)),
    read: () => request(async () => snapshot(await http.get<Tree>('menus'))),
    validate: command => request(async () => {
      const {kind, id, body} = commandOf(command);
      const result = await http.send<Tree>('POST', 'menus/validate', {kind, id, ...body},
        {revision: command.version, recorded: false});
      if (!result) throw new Error('메뉴 검증 결과가 없습니다.');
      return snapshot(result);
    }),
    apply: command => request(async () => {
      const {kind, id, body} = commandOf(command);
      const options = {revision: command.version};
      switch (kind) {
        case 'create': await http.send('POST', 'menus', body, options); break;
        case 'edit': await http.send('PATCH', route`menus/${id}`, body, options); break;
        case 'visibility': await http.send('POST', route`menus/${id}/visibility`, body, options); break;
        case 'columns': await http.send('POST',route`menus/${id}/columns`,body,options); break;
        case 'delete': await http.send('DELETE', route`menus/${id}`, undefined, options); break;
      }
    })
  };
}
