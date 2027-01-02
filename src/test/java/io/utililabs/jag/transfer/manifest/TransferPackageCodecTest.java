package io.utililabs.jag.transfer.manifest;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.DeploymentEnvironment;
import io.utililabs.jag.shared.SafeFailure;
import io.utililabs.jag.transfer.mapping.TransferMapping;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;
import static org.junit.jupiter.api.Assertions.*;

/** 파일 무결성과 참조 치환이 원문을 변형하거나 수신·송신을 교환하지 않는지 확인한다. */
class TransferPackageCodecTest {
    private static TransferPackage.@NonNull Entry trade(String code) {
        return new TransferPackage.Entry(new TransferPackage.Key(ConfigurationKind.TRADE,code),1,2,
                JsonMapper.shared().readTree("""
                    {"name":"한글 거래","sources":[{"adapter":"ADH-01","channel":"입력"}],
                     "target":{"adapter":"ADH-02","channel":"출력"}}
                    """));
    }

    private static TransferPackage sample() {
        return new TransferPackage(1,UUID.randomUUID(),DeploymentEnvironment.DEV,DeploymentEnvironment.TEST,
                false,List.<TransferPackage.Entry>of(trade("TRX-01")));
    }

    @Test void boundariesAndDamage() {
        var value = sample();
        var bytes = TransferPackageCodec.encode(value);
        assertEquals(value,TransferPackageCodec.decode(bytes));
        bytes[bytes.length-2] ^= 1;
        assertThrows(SafeFailure.class,() -> TransferPackageCodec.decode(bytes));
        assertThrows(SafeFailure.class,() -> TransferPackageCodec.decode(new byte[TransferPackageCodec.LIMIT+1]));
        assertThrows(SafeFailure.class,() -> new TransferPackage(1,value.id(),value.source(),value.source(),false,value.items()));
        assertThrows(SafeFailure.class,() -> new TransferPackage(1,value.id(),value.source(),value.destination(),
                false,List.<TransferPackage.Entry>of(trade("TRX-01"),trade("trx-01"))));
    }

    @Test void newAdapterFollowsReferencesWithoutChangingTheFile() {
        var key = new TransferPackage.Key(ConfigurationKind.ADAPTER,"ADH-01");
        var file = new TransferPackage(1,UUID.randomUUID(),DeploymentEnvironment.DEV,DeploymentEnvironment.TEST,
                true,List.<TransferPackage.Entry>of(trade("TRX-01"),new TransferPackage.Entry(key,1,1,JsonMapper.shared().createObjectNode())));
        var rename = new TransferMapping.Rename(key,"ADH-03");
        var result = TransferMapping.mapped(file,List.of(),List.<TransferMapping.Rename>of(rename));
        assertEquals("ADH-03",result.getLast().code());
        assertTrue(result.getLast().requireNew());
        assertEquals("ADH-03",JsonMapper.shared().readTree(result.getFirst().json()).at("/sources/0/adapter").asString());
        assertEquals("ADH-01",TransferMapping.references(file).getFirst().adapter());
        assertThrows(SafeFailure.class,() -> TransferMapping.mapped(file,List.of(),List.<TransferMapping.Rename>of(rename,rename)));
        assertThrows(SafeFailure.class,() -> TransferMapping.mapped(file,List.of(),
                List.<TransferMapping.Rename>of(new TransferMapping.Rename(key,"adh-01"))));
    }

    @Test void mappingPreservesTheOriginalPackage() {
        var file = sample();
        var original = TransferPackageCodec.encode(file);
        var refs = TransferMapping.references(file);
        assertEquals(2,refs.size());
        var destination = new TransferMapping.Ref("SERVER","ADH-03","새 입력");
        var replacement = new TransferMapping.Replacement(refs.getFirst(),destination);
        var result = TransferMapping.mapped(file,List.<TransferMapping.Replacement>of(replacement));
        assertEquals("새 입력",JsonMapper.shared().readTree(result.getFirst().json()).at("/sources/0/channel").asString());
        assertArrayEquals(original,TransferPackageCodec.encode(file));
        assertThrows(SafeFailure.class,() -> TransferMapping.mapped(file,List.<TransferMapping.Replacement>of(replacement,replacement)));
        assertThrows(SafeFailure.class,() -> TransferMapping.mapped(file,
                List.<TransferMapping.Replacement>of(new TransferMapping.Replacement(refs.getFirst(),refs.getLast()))));
        assertThrows(SafeFailure.class,() -> TransferMapping.mapped(file,
                List.<TransferMapping.Replacement>of(new TransferMapping.Replacement(destination,refs.getFirst()))));
    }
}
