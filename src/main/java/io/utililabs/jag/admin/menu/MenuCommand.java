package io.utililabs.jag.admin.menu;

import java.util.Map;
import java.util.regex.Pattern;

import io.utililabs.jag.shared.InputDocument;

/** 메뉴 트리를 바꾸는 명령이다. 저장과 사전 검증이 같은 명령을 쓴다. */
public sealed interface MenuCommand {
    /** 메뉴 ID 형식이다. 이동하면 새 위치에 맞게 서버가 다시 정한다. */
    Pattern ID = Pattern.compile("[A-Z0-9_-]{1,64}");

    /** 탐색 그룹을 만든다. 메뉴 ID는 서버가 위치에 맞게 정한다. */
    record Create(Fields fields) implements MenuCommand {}

    /** 이름·위치·순서·표시 여부를 바꾼다. 배치하지 않은 화면은 이 명령으로 배치한다. */
    record Edit(String id, Fields fields) implements MenuCommand {}

    /** 표시 예외만 받는다. 경로나 SQL, 권한 정보로 해석하지 않는다. */
    record Columns(String id,java.util.List<String> defaults) implements MenuCommand {
        private static Columns read(String id,InputDocument input) {
            var values=input.texts("defaults",256,160);
            var labels=new java.util.HashSet<String>();
            for (var value:values) {
                if (value.length()<4 || !ColumnLayout.valid(value) || "+-".indexOf(value.charAt(0))<0 || value.substring(1).isBlank()
                        || !labels.add(ColumnLayout.key(value))) {
                    input.reject("defaults","중복된 컬럼이나 표시 형식을 확인하세요.");
                    break;
                }
            }
            return new Columns(id,java.util.List.copyOf(values));
        }
    }

    /** 저장과 사전 검증에 같은 열 목록 검사를 적용한다. */
    static MenuCommand columns(String id,Map<String,Object> body) {
        var input=InputDocument.of(body);
        var command=Columns.read(id,input);
        input.finish();
        return command;
    }

    /** 표시 여부만 바꾼다. */
    record Show(String id, boolean visible) implements MenuCommand {}

    /** 관리자가 만든 빈 탐색 그룹을 지운다. */
    record Remove(String id) implements MenuCommand {}

    /**
     * 메뉴 입력 값이다.
     *
     * @param parent 상위 그룹의 메뉴 ID. 최상위이면 null이다
     */
    record Fields(String name, String parent, int order, boolean visible) {
        private static Fields read(InputDocument input) {
            return new Fields(input.text("name", 80),
                    input.optionalMatching("parent", ID, 64, "상위 그룹을 다시 선택하세요."),
                    (int) input.number("order", 0, 1_000_000), input.flag("visible", true));
        }
    }

    /** 등록 입력을 읽는다. */
    static MenuCommand create(Map<String, Object> body) {
        var input = InputDocument.of(body);
        var fields = Fields.read(input);
        input.finish();
        return new Create(fields);
    }

    /** 수정 입력을 읽는다. */
    static MenuCommand edit(String id, Map<String, Object> body) {
        var input = InputDocument.of(body);
        var fields = Fields.read(input);
        input.finish();
        return new Edit(id, fields);
    }

    /** 표시 여부 입력을 읽는다. */
    static MenuCommand show(String id, Map<String, Object> body) {
        var input = InputDocument.of(body);
        boolean visible = input.flag("visible");
        input.finish();
        return new Show(id, visible);
    }

    /** 저장하기 전에 결과를 미리 볼 명령을 읽는다. kind가 명령 종류를 정한다. */
    static MenuCommand preview(Map<String, Object> body) {
        var input = InputDocument.of(body);
        String kind = input.choice("kind", java.util.List.of("create", "edit", "visibility", "delete", "columns"));
        String id = kind.equals("create") ? null : input.matching("id", ID, 64, "메뉴를 다시 선택하세요.");
        var fields = kind.equals("create") || kind.equals("edit") ? Fields.read(input) : null;
        var columns = kind.equals("columns") ? Columns.read(id,input) : null;
        boolean visible = kind.equals("visibility") && input.flag("visible");
        input.finish();
        return switch (kind) {
            case "create" -> new Create(fields);
            case "edit" -> new Edit(id, fields);
            case "columns" -> columns;
            case "visibility" -> new Show(id, visible);
            default -> new Remove(id);
        };
    }
}
