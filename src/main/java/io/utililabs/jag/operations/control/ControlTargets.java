package io.utililabs.jag.operations.control;

import io.utililabs.jag.shared.SafeFailure;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;

/** 통제 대상은 한 유형으로만 묶는다. 빈 선택을 전체 통제로 해석하지 않는다. */
record ControlTargets(Kind kind,List<Reference> targets) {
    /** 통신 설정 키는 Adapter 내부에서만 유일하므로 상위 객체 ID와 함께 사용한다. */
    enum Kind { ALL, SRC, TGT, ENDPOINT, API }

    /** 거래 또는 Adapter의 불변 ID이며 연결 서버는 반드시 소속 송신 설정까지 지정한다. */
    record Reference(UUID object,String channel,UUID endpoint) {
        Reference {
            if (object==null || channel!=null && channel.isBlank())
                throw SafeFailure.invalid("targets","대상 ID와 통신 설정 키를 확인하세요.");
        }

        boolean matches(Kind kind) {
            return switch (kind) {
                case ALL -> false;
                case API -> channel==null && endpoint==null;
                case SRC,TGT -> channel!=null && endpoint==null;
                case ENDPOINT -> channel!=null && endpoint!=null;
            };
        }
    }

    ControlTargets {
        if (kind==null || targets==null || (kind==Kind.ALL)!=targets.isEmpty())
            throw SafeFailure.invalid("targets","전체 통제에는 개별 대상을 넣지 마세요. 그 외에는 대상을 선택하세요.");
        var seen=new HashSet<Reference>();
        for (var target:targets) {
            if (target==null || !target.matches(kind) || !seen.add(target))
                throw SafeFailure.invalid("targets","통제 대상의 유형과 중복을 확인하세요.");
        }
        targets=List.copyOf(targets);
    }
}
