package io.utililabs.jag.notification.channel;

import io.utililabs.jag.keymaterial.AlertProtection;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import java.util.Arrays;
import tools.jackson.databind.json.JsonMapper;

/** 원문은 검증 때만 입력한다. 저장 요청에는 같은 세션·채널·수정 번호에서 발급한 보호 자료만 받는다. */
public final class AlertSecrets {
    private final AlertProtection protection;
    private final AlertAddresses addresses;
    private static final JsonMapper JSON=JsonMapper.shared();

    /** 발송용 보호 값은 검증 자료와 용도 및 유효 범위를 구별한다. */
    public AlertSecrets(AlertProtection protection,AlertAddresses addresses) {
        this.protection=protection;
        this.addresses=addresses;
    }

    /** 주소 및 선택 인증정보는 로그에 표시하지 않는다. */
    public record Input(String address,String credential) {
        @Override public String toString() { return "보호 입력"; }
    }

    /** 환경·채널 ID·전송 유형이 바뀌면 기존 주소를 사용할 수 없다. */
    public record Target(String code,AlertDestination.Transport transport,Long revision) {
        private String binding() { return "CHANNEL|"+code+"|"+transport; }
        private String proof(ManagementActor actor) { return "FORM|"+actor.sessionId()+"|"+revision+"|"+binding(); }
    }

    /** 주소를 입력한 요청에만 사용한다. 발송 서비스는 호출하지 않는다. */
    public byte[] seal(Target target,Input value) {
        validate(target,value);
        byte[] plain=JSON.writeValueAsBytes(value);
        try {
            return protection.seal(target.binding(),plain);
        } finally {
            Arrays.fill(plain,(byte)0);
        }
    }

    /** 검증용 보호 값과 저장용 암호문이 서로 사용되지 않게 한다. */
    public byte[] proof(ManagementActor actor,Target target,byte[] stored) {
        return protection.seal(target.proof(actor),stored);
    }

    /** 검증 시 입력한 주소가 현재도 허용되어야 저장된다. */
    public byte[] confirmed(ManagementActor actor,Target target,byte[] proof) {
        var stored=protection.open(target.proof(actor),proof);
        read(target,stored);
        return stored;
    }

    /** 전달 직전에도 현재 승인 원점을 확인한다. 오류에 원문과 공급자 예외를 포함하지 않는다. */
    public Input read(Target target,byte[] stored) {
        var plain=protection.open(target.binding(),stored);
        try {
            var input=JSON.<Input>readValue(plain,JSON.constructType(Input.class));
            if (input==null) throw SafeFailure.invalid("address","전달 주소가 없습니다.");
            validate(target,input);
            return input;
        } catch (tools.jackson.core.JacksonException failure) {
            throw SafeFailure.invalid("address","보호된 전달 주소를 확인하세요.");
        } finally {
            Arrays.fill(plain,(byte)0);
        }
    }

    private void validate(Target target,Input value) {
        addresses.validate(target.transport(),value.address());
        var key=value.credential();
        if (key!=null && (target.transport()==AlertDestination.Transport.EMAIL || key.isBlank()
                || key.length()>2048 || key.codePoints().anyMatch(Character::isISOControl)))
            throw SafeFailure.invalid("credential","전달 채널의 인증정보를 확인하세요.");
    }
}
