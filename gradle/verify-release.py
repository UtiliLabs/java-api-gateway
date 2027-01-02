"""최종 CI에서 공급망·운영 WAR 경계를 검증한다. 위반 내용에는 비밀 원문을 출력하지 않는다."""
import hashlib
import json
import re
import subprocess
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
ALLOWED = {"Apache-2.0", "MIT", "BSD-2-Clause", "BSD-3-Clause", "ISC", "EPL-2.0", "PostgreSQL"}
# 재배포 시 택한 조건을 명시한다. 모르는 복수 라이선스를 임의로 OR로 처리하지 않는다.
CHOICE = {
    "ch.qos.logback:logback-classic": "EPL-2.0",
    "ch.qos.logback:logback-core": "EPL-2.0",
    "jakarta.annotation:jakarta.annotation-api": "EPL-2.0",
    # 원본 JAR의 META-INF/LICENSE.md에 명시된 기본 배포 조건을 채택한다.
    "jakarta.jms:jakarta.jms-api": "EPL-2.0",
    "jakarta.transaction:jakarta.transaction-api": "EPL-2.0",
    "jakarta.mail:jakarta.mail-api": "EPL-2.0",
    "org.eclipse.angus:angus-mail": "EPL-2.0",
}
# CycloneDX가 POM의 BSD 이름을 오인한 배포본만 원문과 대조한다. 버전·파일·표기 변경 시 재검토한다.
# CurvesAPI 소스 헤더와 RE2/J re2j-1.9 태그 LICENSE의 세 조건은 NOTICE에 동봉한다.
BSD_ORIGINALS = {
    "com.github.virtuald:curvesapi": ("1.08", "ad95b08b8bbf9d7d17e5e00814898fa23324f32bc5b62f1a37801e6a56ce0079",
                                     {"id": "BSD-4-Clause"}, "CurvesAPI 1.08"),
    "com.google.re2j:re2j": ("1.9", "9ec75b9e5997f2bcd2b522fa2be7e646bbc840265f0685fdc804d47773cac681",
                             {"name": "Go License", "url": "https://golang.org/LICENSE"}, "RE2/J 1.9"),
}
JCK_VERSION = "0.2.1"
JCK_HASH = "53f85734ca51492878834f6426c34ae7159aaf06c1bdf1bac6ff0fabe38fb423"
UI = "WEB-INF/classes/admin-ui/"
DENIED = re.compile(
    r"(?i)(?:^|/)(?:review|__mocks__|fixtures?|node_modules|\.jag-local|src/test|\.git)(?:/|$)"
    r"|(?:^|/)(?:REQUIREMENTS|DEVELOPMENT-STATUS|JAG-0[1-4][^/]*)\.md$"
    r"|(?:^|/)(?:junit-|archunit-|mockito-|spring-boot-test|spring-test-|testcontainers-|wiremock-).*\.jar$"
    r"|\.(?:map|p12|pfx|jks|key|pem|docx|ts|tsx)$"
)
SECRET = re.compile(
    rb"-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----"
    rb"|(?:AKIA|ASIA)[A-Z0-9]{16}|gh[pousr]_[a-zA-Z0-9]{36,}"
    rb"|(?im:^\s*(?:spring\.datasource\.password|client_secret|private_key)\s*[:=]\s*['\"]?[^\s$<{}'\"]{6,})"
)


def require(condition, message):
    """최적화 모드에서도 검사를 생략하지 않는다."""
    if not condition:
        raise SystemExit(message)


def check_untrusted(name, data):
    require(not SECRET.search(data), f"비밀 문자열 의심 파일 {name}")


def check_source():
    paths = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode("utf-8").split("\0")
    for name in filter(None, paths):
        path = ROOT / name
        if path.is_file() and not path.is_symlink():
            check_untrusted(name, path.read_bytes())


def check_licenses(bom):
    require(bom.get("bomFormat") == "CycloneDX" and bom.get("components"), "서버 SBOM 누락")
    for entry in bom["components"]:
        key = entry.get("group", "") + ":" + entry["name"]
        ids = {item.get("license", {}).get("id") for item in entry.get("licenses", [])}
        if key == "io.javacryptokit:java-crypto-kit":
            # 공식 GitHub 배포물은 POM이 없다. 승인된 태그 LICENSE와 같은 배포 해시에만 Apache-2.0 적용.
            hashes = {x["content"] for x in entry.get("hashes", []) if x["alg"] == "SHA-256"}
            require(entry["version"] == JCK_VERSION and hashes == {JCK_HASH}, "공식 JCK SBOM 불일치")
            ids = {"Apache-2.0"}
        if key == "org.bouncycastle:bcprov-jdk18on" and entry["version"] == "1.86":
            if [x.get("license", {}).get("name") for x in entry.get("licenses", [])] == ["Bouncy Castle Licence"]:
                ids = {"MIT"}
        if key in BSD_ORIGINALS:
            version, digest, label, title = BSD_ORIGINALS[key]
            hashes = {x["content"] for x in entry.get("hashes", []) if x["alg"] == "SHA-256"}
            require(entry["version"] == version and hashes == {digest}
                    and entry["licenses"] == [{"license": label}]
                    and title in (ROOT / "NOTICE").read_text(encoding="utf-8"), f"배포 원문 확인 필요 {key}")
            ids = {"BSD-3-Clause"}
        approved = CHOICE.get(key)
        require(approved in ids and approved in ALLOWED if approved else ids and ids <= ALLOWED,
                f"서버 라이선스 확인 필요 {key}")
    packages = json.loads((ROOT / "admin-ui/package-lock.json").read_text(encoding="utf-8"))["packages"]
    require(len(packages) > 1, "npm 잠금 누락")
    for name, entry in packages.items():
        if name:
            require(entry.get("license") in ALLOWED and entry.get("integrity", "").startswith("sha512-"),
                    f"화면 의존성 라이선스·무결성 확인 필요 {name}")


def check_war():
    # 검토 계정 문자열을 검사 파일이나 로그에 복제하지 않는다.
    fixture = (ROOT / "admin-ui/review/mock-port.ts").read_text(encoding="utf-8")
    prefill = re.search(r"""\blet password\s*=\s*['"]([^'"]+)['"]""", fixture)
    require(prefill, "검토 계정 선언이 변경됐으므로 누출 검사 갱신 필요")
    with ZipFile(ROOT / "build/libs/jag.war") as war:
        names = set(war.namelist())
        require(len(names) == len(war.namelist()), "WAR 중복 경로")
        for required in ("META-INF/LICENSE", "META-INF/NOTICE", UI + "index.html",
                         "WEB-INF/classes/io/utililabs/jag/JagApplication.class"):
            require(required in names, f"WAR 필수 경로 누락 {required}")
        bom = json.loads(war.read("WEB-INF/classes/META-INF/sbom/application.cdx.json"))
        check_licenses(bom)
        require(any(c.get("group") == "io.javacryptokit" and c["name"] == "java-crypto-kit"
                    for c in bom["components"]), "JCK SBOM 누락")
        official = f"WEB-INF/lib/java-crypto-kit-{JCK_VERSION}.jar"
        require([n for n in names if "/java-crypto-kit-" in n] == [official]
                and hashlib.sha256(war.read(official)).hexdigest() == JCK_HASH, "JCK 운영 파일 불일치")
        html = war.read(UI + "index.html").decode("utf-8")
        refs = re.findall(r'(?:src|href)="([^"]+)"', html)
        require(any(x.endswith(".js") for x in refs) and
                all(x.startswith("./assets/") and UI + x[2:] in names for x in refs), "UI 진입점과 실제 자산 불일치")
        for name in names:
            require(not DENIED.search(name), f"운영 배포 제외 대상 {name}")
            require(not name.startswith(("WEB-INF/lib/tomcat-embed-", "WEB-INF/lib/jakarta.servlet-api-")),
                    "컨테이너 제공 라이브러리 중복")
            if name.endswith(("/", ".jar")):
                continue
            content = war.read(name)
            check_untrusted(name, content)
            if name.startswith(UI):
                require(prefill[1].encode("utf-8") not in content, "검토 로그인 값 유출")
                require(not re.search(rb"mock-port|createMockPort|signInPrefill\s*:\s*\{|__fixtures__", content),
                        "검토용 조립 유출")


if __name__ == "__main__":
    check_source()
    check_war()
