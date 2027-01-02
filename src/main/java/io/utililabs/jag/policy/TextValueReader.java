package io.utililabs.jag.policy;

import com.google.re2j.Pattern;
import com.google.re2j.PatternSyntaxException;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.Charset;
import java.util.List;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;

/** 등록된 문자셋으로 엄격히 디코딩된 본문에서 단일값만 반환한다. 전문이나 패턴을 오류에 남기지 않는다. */
final class TextValueReader {
    private TextValueReader() {}

    /** 같은 규격으로 여러 필드를 읽을 때 요청 안에서 한 레코드를 공유한다. */
    record Dialect(Charset charset,char delimiter,String escape,String quote) {
        CSVFormat format() {
            return CSVFormat.RFC4180.builder().setDelimiter(delimiter)
                    .setEscape(symbol(escape)).setQuote(symbol(quote)).get();
        }

        private static Character symbol(String value) { return value==null?null:value.charAt(0); }
    }

    static List<String> fields(String text,CSVFormat format) {
        if (text==null) return List.of();
        try (var parser=CSVParser.parse(text,format)) {
            var records=parser.iterator();
            if (!records.hasNext()) return List.of();
            var row=records.next();
            return records.hasNext()?List.of():row.toList();
        } catch (IOException | UncheckedIOException malformed) {
            return List.of();
        }
    }

    /** 식의 크기는 다른 경로와 같은 구조 상한이다. 컴파일은 등록·적용 시에만 수행한다. */
    static Pattern pattern(String expression) {
        if (expression==null || expression.isBlank() || expression.length()>512)
            throw new IllegalArgumentException("TEXT 패턴 길이를 확인하세요.");
        try {
            var result=Pattern.compile(expression);
            if (result.groupCount()>1 || result.matcher("").find())
                throw new IllegalArgumentException("빈 값과 일치하지 않는 패턴과 최대 한 개의 캡처 그룹을 사용하세요.");
            return result;
        } catch (PatternSyntaxException invalid) {
            throw new IllegalArgumentException("지원하는 TEXT 패턴 문법을 확인하세요.");
        }
    }

    static String match(String text,Pattern pattern) {
        if (text==null) return null;
        var matcher=pattern.matcher(text);
        if (!matcher.find()) return null;
        var result=matcher.group(pattern.groupCount());
        return matcher.find()?null:result;
    }
}
