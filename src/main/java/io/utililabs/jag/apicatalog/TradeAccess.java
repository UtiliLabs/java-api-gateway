package io.utililabs.jag.apicatalog;

import java.security.cert.X509Certificate;
import java.util.UUID;

/** 승인 거래와 인증된 Client 사이의 사용 권한 판정이다. 접속 주소나 거래 등록 사실만으로 허용하지 않는다. */
public interface TradeAccess {
    /** 신원 확인 실패·권한 거절·권위 불가를 분리해 응답한다. */
    enum Decision { UNAUTHENTICATED, DENIED, UNAVAILABLE, GRANTED }

    /** 인증기가 검증한 공개 코드와 단일 클레임만 전달한다. 미확인 값은 입력 헤더로 보충하지 않는다. */
    record Identity(String clientCode,java.util.Map<String,String> claims) {
        /** 인증기 소유의 가변 맵이 요청 도중 변경되지 않게 복사한다. */
        public Identity {
            if (clientCode==null || clientCode.isBlank()) throw new IllegalArgumentException("인증 Client 코드가 필요합니다.");
            claims=java.util.Map.copyOf(claims);
        }
    }

    /** 검증된 Client와 송신 직전에 보안 세대를 다시 확인하는 판정이다. 원본 인증 증거는 보관하지 않는다. */
    record Result(Decision decision, UUID clientId, java.util.function.BooleanSupplier current, Identity identity) {
        /** 부가 정보가 없는 기존 판정은 추출값을 제공하지 않는다. */
        public Result(Decision decision,UUID clientId,java.util.function.BooleanSupplier current) {
            this(decision,clientId,current,null);
        }
        /** 허용 판정에는 반드시 Client 식별자와 유효성 재확인 수단이 있다. */
        public Result {
            java.util.Objects.requireNonNull(decision);
            if (decision == Decision.GRANTED) {
                java.util.Objects.requireNonNull(clientId);
                java.util.Objects.requireNonNull(current);
            } else if (current != null || identity != null) {
                throw new IllegalArgumentException("거절된 거래에는 송신 권한이 없습니다.");
            }
        }

        /** 신원 확인이 끝나지 않은 거절이다. 외부 입력값을 Client 식별자로 쓰지 않는다. */
        public static Result reject(Decision decision) {
            return new Result(decision, null, null);
        }
    }

    /** 컨테이너가 제공한 연결 증거를 사용한다. peer는 실제 연결 주소, certificate는 인증서가 없을 때 null이다. */
    Result decide(UUID tradeVersion, TradeDocument.ChannelRef source, String peer, X509Certificate certificate);
}
