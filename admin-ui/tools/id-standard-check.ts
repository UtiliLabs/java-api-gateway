// 검토 표본의 모든 등록 ID가 id-standards 표준을 따르는지 확인한다(로컬 검수 전용, 운영 번들 미포함).
import {fixtures} from '../review/fixtures';
import {idStandards} from '../src/shared/config/id-standards';

let bad = 0,
  total = 0;
for (const [screen, s] of Object.entries(idStandards)) {
  if (s.auto && screen === 'menu-management') continue;
  for (const r of fixtures[screen] || []) {
    total++;
    if (!s.pattern.test(r[0])) {
      bad++;
      console.log(`FAIL ${screen} ${r[0]} (형식 ${s.format})`);
    }
  }
}
console.log(`ID 표준 검사: ${total - bad}/${total} 통과`);
process.exitCode = bad ? 1 : 0;
