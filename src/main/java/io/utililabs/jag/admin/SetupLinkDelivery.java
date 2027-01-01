package io.utililabs.jag.admin;

/**
 * 새 계정과 비밀번호 초기화에 쓰는 일회용 설정 링크를 본인에게 보내는 수단이다. 알림 모듈이 구현하고 기동 계층이 연결한다.
 * 링크를 아는 사람은 비밀번호를 정할 수 있으므로 구현은 토큰과 받는 주소를 로그·이력·오류에 남기지 않는다.
 */
public interface SetupLinkDelivery {
    /** 보낼 수단이 없는 설치다. 계정을 만들고도 링크를 전하지 못하는 상태가 되지 않도록 등록과 초기화를 미리 막는다. */
    SetupLinkDelivery UNAVAILABLE = new SetupLinkDelivery() {
        @Override
        public boolean available() {
            return false;
        }

        @Override
        public boolean send(String login, String email, String token) {
            return false;
        }
    };

    /** 지금 보낼 수 있는지 확인한다. 계정을 저장하기 전에 부른다. */
    boolean available();

    /**
     * 저장이 확정된 뒤 트랜잭션 밖에서 보낸다. 실패해도 계정 저장은 취소되지 않으며 화면이 다시 보내도록 안내한다.
     *
     * @param token 30분 동안 한 번만 쓸 수 있는 값
     * @return 전달 수단이 받아들였으면 참
     */
    boolean send(String login, String email, String token);
}
