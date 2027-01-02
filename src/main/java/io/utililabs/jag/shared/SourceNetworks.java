package io.utililabs.jag.shared;

import org.jspecify.annotations.NonNull;
import java.net.InetAddress;
import java.util.List;
import org.springframework.security.web.util.matcher.IpAddressMatcher;

/** 수신 설정에 등록한 주소·CIDR을 스냅샷 준비 때만 해석한다. 호스트 이름을 통한 외부 조회를 하지 않는다. */
public final class SourceNetworks {
    private final List<IpAddressMatcher> networks;

    /** 단일 IPv4·IPv6 주소 또는 전체 비트 수 이내의 접두 길이만 허용한다. */
    public SourceNetworks(List<String> values) {
        networks = values.stream().map(SourceNetworks::compile).toList();
    }

    private static IpAddressMatcher compile(String value) {
        return new IpAddressMatcher(canonical(value));
    }

    /** 접두부 밖의 호스트 비트를 지워 같은 IPv4·IPv6 대역을 중복 등록하지 않게 한다. DNS를 조회하지 않는다. */
    public static @NonNull String canonical(String value) {
        try {
            int slash = value.indexOf('/');
            var address = InetAddress.ofLiteral(slash < 0 ? value : value.substring(0, slash));
            int bits = address.getAddress().length * 8;
            int prefix = slash < 0 ? bits : Integer.parseUnsignedInt(value.substring(slash + 1));
            if (prefix < 0 || prefix > bits || value.contains("%")) throw new IllegalArgumentException();
            var bytes=address.getAddress();
            for (int i=prefix; i<bits; i++) bytes[i/8] &= (byte) ~(1 << (7-i%8));
            return InetAddress.getByAddress(bytes).getHostAddress()+"/"+prefix;
        } catch (IllegalArgumentException | java.net.UnknownHostException invalid) {
            throw new IllegalArgumentException("수신 허용 IP 주소와 네트워크 접두 길이를 확인하세요.");
        }
    }

    /** 빈 목록은 주소 제한이 없다. 제한이 있으면 수신 소켓에서 확인한 주소만 판정한다. */
    public boolean allows(String peer) {
        if (networks.isEmpty()) return true;
        if (peer == null) return false;
        try {
            var address = InetAddress.ofLiteral(peer).getHostAddress();
            return networks.stream().anyMatch(network -> network.matches(address));
        } catch (IllegalArgumentException invalid) {
            return false;
        }
    }
}
