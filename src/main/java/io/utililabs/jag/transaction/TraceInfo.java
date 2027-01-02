package io.utililabs.jag.transaction;

/** 저장 정책이 이미 적용된 선택 정보다. 원문을 진단 로그에 남기지 않으며 초과값·제어문자는 부분 저장하지 않는다. */
public record TraceInfo(String eid,String info1,String info2,String info3,String info4,String info5) {
    /** 빈 칸과 형식 위반은 해당 칸만 미기록으로 처리한다. */
    public TraceInfo {
        if (!FlowId.valid(eid)) eid=null;
        info1=bounded(info1);
        info2=bounded(info2);
        info3=bounded(info3);
        info4=bounded(info4);
        info5=bounded(info5);
    }

    private static String bounded(String value) {
        // PostgreSQL varchar(100)은 바이트나 UTF-16 코드 단위 수가 아닌 문자 수를 제한한다.
        if (value==null || value.length()>200 || value.isBlank() || value.codePointCount(0,value.length())>100)
            return null;
        return value.codePoints().anyMatch(c->Character.isISOControl(c)
                || Character.getType(c)==Character.SURROGATE) ? null : value;
    }

    @Override public String toString() { return "거래 선택 정보"; }
}
