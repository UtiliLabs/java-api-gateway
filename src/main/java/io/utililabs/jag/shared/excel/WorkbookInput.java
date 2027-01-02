package io.utililabs.jag.shared.excel;

import io.utililabs.jag.shared.SafeFailure;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.zip.ZipInputStream;
import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;

/** POI가 패키지를 메모리에 올리기 전에 실제로 풀리는 크기와 XML 구조를 제한한다. */
final class WorkbookInput {
    // 빈 칸을 포함한 파서 메모리 보호 상한이다. 양식 생성과 업로드는 같은 한도를 쓴다.
    static final int CELL_LIMIT = 250_000;

    private WorkbookInput() {}

    static void check(byte[] data, int maxBytes) throws IOException, XMLStreamException {
        checkPackage(data,maxBytes);
        inspectXml(data);
    }

    /** 자체 생성 양식도 재업로드할 수 있도록 압축 해제 크기를 확인한다. XML 해석은 외부 입력에만 수행한다. */
    static void checkPackage(byte[] data,int maxBytes) throws IOException {
        var names = new HashSet<String>();
        int remaining = maxBytes;
        var buffer = new byte[8192];
        try (var zip = new ZipInputStream(new ByteArrayInputStream(data))) {
            for (var item = zip.getNextEntry(); item != null; item = zip.getNextEntry()) {
                var name = item.getName().toLowerCase(Locale.ROOT);
                if (name.length() > 256 || !names.add(name) || names.size() > 512 || name.contains("..")
                        || name.startsWith("/") || name.contains("\\") || name.contains("externallinks/")
                        || name.contains("embeddings/") || name.contains("vbaproject")
                        || !(item.isDirectory() || name.endsWith(".xml") || name.endsWith(".rels"))) {
                    throw invalid("외부 연결·매크로·첨부 또는 지원하지 않는 내부 파일이 있습니다.");
                }
                // ZIP 헤더의 선언 크기가 작아도 실제 스트림의 합계로 중단한다.
                for (int n; (n = zip.read(buffer)) != -1;) {
                    remaining -= n;
                    if (remaining < 0) throw invalid("압축 해제 용량 제한을 넘었습니다.");
                }
            }
        }
        if (!names.containsAll(Set.of("[content_types].xml", "xl/workbook.xml", "xl/_rels/workbook.xml.rels"))) {
            throw invalid("XLSX 통합 문서의 필수 항목이 없습니다.");
        }
    }

    static XMLInputFactory factory() {
        var factory = XMLInputFactory.newDefaultFactory();
        factory.setProperty(XMLInputFactory.SUPPORT_DTD, false);
        factory.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES, false);
        factory.setProperty(javax.xml.XMLConstants.ACCESS_EXTERNAL_DTD, "");
        return factory;
    }

    private static void inspectXml(byte[] data) throws IOException, XMLStreamException {
        var factory = factory();
        int cells = 0;
        int strings = 0;
        try (var zip = new ZipInputStream(new ByteArrayInputStream(data))) {
            for (var part = zip.getNextEntry(); part != null; part = zip.getNextEntry()) {
                if (part.isDirectory()) continue;
                // StAX가 문서 끝에서 스트림을 닫아도 다음 ZIP 항목은 읽어야 한다.
                var stream = new java.io.FilterInputStream(zip) {
                    @Override public void close() {}
                };
                var reader = factory.createXMLStreamReader(stream, "UTF-8");
                try {
                    int depth = 0;
                    while (reader.hasNext()) {
                        int event = reader.next();
                        if (event == XMLStreamConstants.DTD || event == XMLStreamConstants.ENTITY_REFERENCE)
                            throw invalid("문서 형식 선언과 외부 엔티티는 사용할 수 없습니다.");
                        if (event == XMLStreamConstants.END_ELEMENT) depth--;
                        if (event != XMLStreamConstants.START_ELEMENT) continue;
                        var tag = reader.getLocalName();
                        if (++depth > 64 || reader.getAttributeCount() > 128
                                || ("c".equals(tag) && ++cells > CELL_LIMIT)
                                || ("si".equals(tag) && ++strings > CELL_LIMIT))
                            throw invalid("시트 구성이 너무 큽니다. 나누어 올리세요.");
                        if ("Relationship".equals(tag) && "External".equalsIgnoreCase(reader.getAttributeValue(null,"TargetMode")))
                            throw invalid("외부 링크는 허용하지 않습니다.");
                        var content = reader.getAttributeValue(null,"ContentType");
                        if (content != null && content.toLowerCase(Locale.ROOT).contains("macroenabled"))
                            throw invalid("매크로 사용 문서는 허용하지 않습니다.");
                    }
                } finally {
                    reader.close();
                }
            }
        }
    }

    static SafeFailure invalid(String message) { return SafeFailure.invalid("file", message); }
}
