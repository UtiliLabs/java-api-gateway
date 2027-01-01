"""로컬 개발 기록의 조건 행에서 구현률만 계산한다. 제품 시험·Git 변경은 실행하지 않는다."""
from collections import defaultdict
from pathlib import Path
import argparse
import re

STATUS = Path(__file__).resolve().parents[2] / "DEVELOPMENT-STATUS.md"
BEGIN = "<!-- progress:start -->"
END = "<!-- progress:end -->"
GROUP = re.compile(r"^### (\d+)단계 / ([IJ]\d+) (.+?) \((\d+)건\)$")
ROW = re.compile(r"^- \[([ x!-])\] ([IJ]\d+-\d{2}) (.+)$")


def rate(values):
    """부분·차단은 분모에만 남긴다. 정수 연산으로 소수 첫째 자리까지 내린다."""
    if not values:
        raise SystemExit("집계할 구현 조건이 없습니다.")
    n = values.count("x")
    tenths = n * 1000 // len(values)
    return f"{tenths // 10}.{tenths % 10}% ({n}/{len(values)})"


def calculate(source):
    groups, rows = {}, {}
    stages = defaultdict(list)
    group = None
    for line in source.splitlines():
        if match := GROUP.fullmatch(line):
            stage, group, title, count = match.groups()
            if group in groups:
                raise SystemExit(f"{group} 중복")
            groups[group] = title, int(count)
            stages[stage].append(group)
        elif match := ROW.fullmatch(line):
            state, key, description = match.groups()
            if key in rows or key.split("-")[0] != group:
                raise SystemExit(f"중복 또는 소유 묶음 오류 {key}")
            if state == "x" and " → " not in description:
                raise SystemExit(f"완료 근거가 필요합니다. {key}")
            rows[key] = state

    expected = {f"{key}-{i:02d}" for key, (_, n) in groups.items() for i in range(1, n + 1)}
    total = re.search(r"^구현 분모 (\d+)건$", source, re.M)
    if not total or int(total[1]) != len(rows) or expected != rows.keys():
        raise SystemExit(f"승인 분모 또는 조건 ID 불일치 {sorted(expected ^ rows.keys())}")
    active = re.search(r"^현재 기능 (.+?) \[([IJ0-9, -]+)\]$", source, re.M)
    if not active:
        raise SystemExit("현재 기능과 조건 ID를 지정하십시오.")
    title, selection = active.groups()
    keys = [x.strip() for x in selection.split(",")]
    current = keys[0].split("-")[0]
    if len(set(keys)) != len(keys) or any(k not in rows or not k.startswith(current + "-") for k in keys):
        raise SystemExit("현재 기능은 같은 묶음의 고유 ID로 지정하십시오.")

    def states(names):
        return [v for key, v in rows.items() if key.split("-")[0] in names]

    report = ["| 구현 범위 | 완료율 (완료/전체) |", "|---|---:|"]
    summary = []

    def add(name, values, include):
        result = rate(values)
        report.append(f"| {name} | {result} |")
        if include:
            summary.append(f"{name} {result}")

    add("전체", list(rows.values()), True)
    for stage, names in stages.items():
        add(stage + "단계", states(names), current in names)
        for key in names:
            add(key + " " + groups[key][0], states([key]), key == current)
    add(title, [rows[k] for k in keys], True)
    return "\n".join(report), " · ".join(summary)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="로컬 문서의 집계 표만 바꾼다.")
    args = parser.parse_args()
    if not STATUS.is_file():
        raise SystemExit("로컬 개발 기록이 없습니다. 최초 인수 절차를 따르십시오.")
    source = STATUS.read_text(encoding="utf-8")
    table, summary = calculate(source)
    if args.write:
        if source.count(BEGIN) != 1 or source.count(END) != 1 or source.index(BEGIN) > source.index(END):
            raise SystemExit("집계 표의 시작·종료 표식을 확인하십시오.")
        content = source.split(BEGIN)[0] + BEGIN + "\n" + table + "\n" + END + source.split(END)[1]
        if content != source:
            if STATUS.read_text(encoding="utf-8") != source:
                raise SystemExit("동시 변경을 다시 읽으십시오.")
            STATUS.write_text(content, encoding="utf-8", newline="\n")
    print(summary)


if __name__ == "__main__":
    main()
