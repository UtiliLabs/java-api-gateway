package io.utililabs.jag.configuration;

import io.utililabs.jag.shared.ManagementActor;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** 운영 효력이 없는 편집 문서의 권위 저장소다. 설정 배포와 결재를 요청하지 않는다. */
public interface DraftWorkbook<T> {
    /** 다른 메뉴의 자료를 처리할 수 없는 고정 라우트다. */
    String menu();
    /** 요청의 사용자·환경·운영 세대에 한정된 변환기를 만든다. */
    WorkbookShape<T> shape(ManagementActor actor,ConfigurationSnapshot base);
    /** 모든 대상이 허용되는 편집 가능 문서만 반환한다. */
    List<Original<T>> select(ManagementActor actor,ConfigurationSnapshot base,Map<String,List<String>> query,int limit);
    /** 한 번에 읽는 수정 기준이다. 저장 시 고정 순서로 잠근다. */
    Map<String,Original<T>> originals(ManagementActor actor,ConfigurationSnapshot base,List<String> ids,boolean lock);
    /** 단건과 같은 검증을 적용하며 저장하지 않는다. */
    List<String> validate(ManagementActor actor,ConfigurationSnapshot base,T value,java.time.Instant now);
    /** 관리 트랜잭션 안에서 전건을 저장한다. 실패하면 한 건도 남기지 않는다. */
    List<String> save(ManagementActor actor,ConfigurationSnapshot base,List<Change<T>> changes);

    /** 행 병합에 쓸 편집 가능 상태의 원본이다. */
    record Original<T>(String id,UUID version,long revision,T document) {}
    /** 신규 등록은 원본이 없다. */
    record Change<T>(Original<T> original,T document) {}
}
