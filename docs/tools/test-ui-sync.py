"""동기화 검사 부정 시험. 임시 복제본만 변경하며 현행 ROOT는 건드리지 않는다."""
from pathlib import Path
from tempfile import TemporaryDirectory
from shutil import copytree
import subprocess,sys,json
root=Path(__file__).resolve().parents[2]
result=[]
with TemporaryDirectory() as td:
    target=Path(td)/'root';copytree(root,target)
    command=[sys.executable,str(target/'docs/tools/verify-ui-sync.py')]
    def run(label,expected,path=None,change=None):
        if path is not None:
            f=target/path; original=f.read_bytes();f.write_bytes(change(original))
        try:
            p=subprocess.run(command,capture_output=True,text=True,timeout=20)
            assert (p.returncode==0)==(expected is None),(label,p.stdout,p.stderr)
            if expected: assert expected in p.stderr,(label,p.stderr)
            result.append({'test':label,'result':'PASS','observed':(p.stderr or p.stdout).strip()})
            print(label,'PASS',flush=True)
        finally:
            if path is not None:f.write_bytes(original)
    run('정상 기준선',None)
    run('원천표 불일치 거절','정본 표본 불일치','admin-ui/review/fixtures.ts',lambda b:b.replace(b'SRC-001',b'SRC-999',1))
    run('HTML 단독 변경 거절','HTML 내장 소스 불일치','admin-ui/preview.html',lambda b:b.replace(b'<script>',b'<script>/*drift*/',1))
    run('React 소스 단독 변경 거절','React 원천 재생성 결과 불일치','admin-ui/src/app/router/catalog.ts',lambda b:b.replace('"대시보드"'.encode(),'"다른 화면"'.encode(),1))
    run('복구 후 기준선',None)
(root/'docs/artifacts/ui-sync-negative-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
