// 계층형 메뉴 ID 기본 메뉴의 목록 표본 행을 출력한다(로컬 검수 전용). fixtures['menu-management'] 갱신에 사용.
import {initialMenus} from '../review/menu-store';
import {menuRows, menuIdPattern} from '../src/features/menu-management/model/menu-contract';

const nodes = initialMenus();
const rows = menuRows(nodes);
const bad = nodes.filter(n => !menuIdPattern.test(n.id));
console.log(JSON.stringify(rows));
console.error(`메뉴 ${nodes.length}개 · 계층형 ID 위반 ${bad.length}개`);
