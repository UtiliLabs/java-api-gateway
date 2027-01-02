package io.utililabs.jag.oauth;

import io.utililabs.jag.configuration.*;
import java.net.URI;
import java.util.*;

/** 자체 인증 서버와 Access 발급 정책의 버전이다. 한 버전에 한 유형만 저장하며 비밀값을 받지 않는다. */
public record OAuthPolicyDocument(String name,boolean enabled,Server server,Access access)
        implements ConfigurationDocument {
    /** 서로 다른 DB 종류를 같은 관리 메뉴에서 다룬다. */
    public static final ConfigurationType<OAuthPolicyDocument> SERVER=type(ConfigurationKind.AUTH_SERVER);
    /** 발급 정책은 서버별 기본값과 Client별 명시 참조를 공유한다. */
    public static final ConfigurationType<OAuthPolicyDocument> TOKEN=type(ConfigurationKind.ACCESS_POLICY);

    private static ConfigurationType<OAuthPolicyDocument> type(ConfigurationKind kind) {
        return new ConfigurationType<>(kind,"auth-policies",OAuthPolicyDocument.class,1,false,true);
    }

    /** 유형 혼합이나 식별 정보가 없는 문서는 이관·단건·양식 모두 거절한다. */
    public OAuthPolicyDocument {
        if ((server==null)==(access==null) || name==null || name.isBlank() || name.length()>200
                || name.chars().anyMatch(Character::isISOControl))
            throw new IllegalArgumentException("정책 이름과 유형을 확인하세요.");
    }

    /** 운영 코드와 일치하는 발급 방식이다. 갱신은 사용자 인증 코드 흐름에서만 허용한다. */
    public enum Grant { CLIENT_CREDENTIALS, AUTHORIZATION_CODE, REFRESH_TOKEN }
    /** 승인된 Access 토큰 형식이다. */
    public enum Format { JWT, OPAQUE }
    /** JWT 서명 정책의 허용 알고리즘이다. */
    public enum Algorithm { RS256, ES256 }

    /** 인증 실패 집계 창과 잠금은 초 단위다. 서버별 운영값은 같은 인증 서버를 쓰는 모든 노드에 적용한다. */
    public record FailureLimit(int window,int attempts,int lock) {
        /** 등록 Client와 실제 접속 IP 조합의 허용 범위를 확인한다. */
        public FailureLimit {
            if (window<60 || window>3600 || attempts<3 || attempts>100 || lock<60 || lock>3600)
                throw new IllegalArgumentException("인증 실패 집계 시간과 잠금은 60~3600초, 횟수는 3~100회입니다.");
        }
    }

    /** 최초 인증부터의 절대 상한과 마지막 사용부터의 유휴 상한이다. 회전·재사용 탐지는 해제할 수 없다. */
    public record Refresh(int absolute,int idle,int renewals) {
        /** 최대 90일, 유휴는 절대 기간 이내다. 갱신 횟수는 양의 정수만 받는다. */
        public Refresh {
            requireTime(absolute,idle);
            if (renewals<1) throw new IllegalArgumentException("갱신 한도는 양의 정수로 입력하세요.");
        }

        /** 운영 기본값과 정책 저장에서 같은 기간 상한을 확인한다. */
        public static void requireTime(int absolute,int idle) {
            if (absolute<3600 || absolute>7776000 || idle<600 || idle>absolute)
                throw new IllegalArgumentException("Refresh 절대·유휴 시간과 갱신 한도를 확인하세요.");
        }
    }

    /** issuer는 비교에 쓰는 원문을 보존한다. 이 입력으로 외부 접속하거나 메타데이터를 읽지 않는다. */
    public record Server(String issuer,List<Grant> grants,String defaultPolicy,String signingKey,FailureLimit failures) {
        /** 쿼리·프래그먼트·사용자 정보가 없는 HTTPS 발급 주체만 받는다. */
        public Server {
            if (failures==null || issuer==null) throw new IllegalArgumentException("issuer와 실패 제한을 입력하세요.");
            var uri=URI.create(issuer);
            if (issuer.length()>2048 || !"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost()==null
                    || uri.getRawUserInfo()!=null || uri.getRawQuery()!=null || uri.getRawFragment()!=null
                    || uri.getPort()==0 || uri.getPort()>65535 || uri.getRawAuthority().endsWith(":"))
                throw new IllegalArgumentException("issuer는 HTTPS 주소로 입력하세요.");
            if (grants==null || grants.stream().anyMatch(Objects::isNull)) throw new IllegalArgumentException("선택 목록에 빈 항목이 있습니다.");
            grants=List.copyOf(grants);
            if (grants.isEmpty() || new HashSet<>(grants).size()!=grants.size()
                    || grants.contains(Grant.REFRESH_TOKEN) && !grants.contains(Grant.AUTHORIZATION_CODE))
                throw new IllegalArgumentException("허용 Grant 조합을 확인하세요.");
            ConfigurationCode.require(defaultPolicy);
            if (signingKey!=null) ConfigurationCode.require(signingKey);
        }
    }

    /** 만료 기준은 초 단위다. Audience는 표시 문구 대신 공통 코드 키를 보존한다. */
    public record Access(Format format,Algorithm algorithm,int seconds,int skew,List<String> audiences,Refresh refresh) {
        /** UI의 허용 범위를 서버에서도 적용한다. Opaque에는 서명 알고리즘을 저장하지 않는다. */
        public Access {
            if (audiences==null || audiences.stream().anyMatch(Objects::isNull)) throw new IllegalArgumentException("선택 목록에 빈 항목이 있습니다.");
            audiences=List.copyOf(audiences);
            requireTime(seconds,skew);
            if (format==null || (format==Format.JWT)!=(algorithm!=null) || audiences.isEmpty() || audiences.stream().anyMatch(String::isBlank)
                    || audiences.size()!=new HashSet<>(audiences).size())
                throw new IllegalArgumentException("형식·서명 알고리즘·유효 시간·시계 오차·Audience를 확인하세요.");
        }
        /** 등록 기본값도 실제 Access 입력 한도 안에 있어야 한다. */
        public static void requireTime(int seconds,int skew) {
            if (seconds<60 || seconds>86400 || skew<0 || skew>120)
                throw new IllegalArgumentException("Access 유효 시간은 60~86400초, 시계 오차는 0~120초입니다.");
        }
    }

    /** 저장 유형은 업무 ID 접두사가 아닌 입력 영역으로 결정한다. */
    public ConfigurationType<OAuthPolicyDocument> policyType() {
        return server==null?TOKEN:SERVER;
    }

    /** 키 원문 없이 설정 참조로만 연결한다. 역참조가 있으면 공통 엔진이 변경 영향을 추적한다. */
    @Override public List<ConfigurationLink> links() {
        if (server==null) return access.audiences().stream().map(audience->
                new ConfigurationLink("AUDIENCE",audience,ConfigurationKind.COMMON_CODE,"AUDIENCE",audience)).toList();
        var policy=ConfigurationLink.to("DEFAULT_ACCESS",ConfigurationKind.ACCESS_POLICY,server.defaultPolicy());
        return server.signingKey()==null?List.of(policy):List.of(policy,
                ConfigurationLink.to("SIGNING_KEY",ConfigurationKind.KEY_ASSET,server.signingKey()));
    }
}
