package io.utililabs.jag.configuration.workbook;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.adapter.*;
import io.utililabs.jag.adapter.management.AdapterWorkbookTemplate;
import io.utililabs.jag.apicatalog.TradeDocument;
import io.utililabs.jag.apicatalog.TradeWorkbookTemplate;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.configuration.SettingsTemplate.Row;
import io.utililabs.jag.shared.SafeFailure;
import java.net.URI;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 실제 문서 변환기로 행 생략·정렬·삭제·빈 값과 통신 대상 보존을 검증한다. */
class WorkbookPatchTest {
    private final UUID version = UUID.randomUUID();
    private final TradeWorkbookTemplate trades = new TradeWorkbookTemplate(null);
    private final Row parent = new Row("DATA",3,Map.of("id","TRX-01","baseVersion",version.toString(),"name",""));
    private final @NonNull TradeDocument trade = new TradeDocument("주문",true,List.<TradeDocument.ChannelRef>of(
            new TradeDocument.ChannelRef("HTTP-A","recv"),new TradeDocument.ChannelRef("HTTP-B","recv")),
            new TradeDocument.ChannelRef("HTTP-C","send"),"/order",Set.of("POST"),"/orders",
            TradeDocument.Transfer.GENERAL,1000,2000,3000);
    private final ConfigurationItem<@NonNull TradeDocument> current = new ConfigurationItem<>(UUID.randomUUID(),version,5,
            TradeDocument.TYPE,"TRX-01",trade,null,"digest");

    @Test
    void exportRequiresSingleCompleteParent() {
        var rows=trades.flatten("TRX-01",trade);
        assertEquals("TRX-01",RelatedSheets.parentKey(trades,rows));
        assertThrows(SafeFailure.class,()->RelatedSheets.parentKey(trades,Map.of()));
        var first=rows.get("DATA").getFirst();
        assertThrows(SafeFailure.class,()->RelatedSheets.parentKey(trades,Map.of("DATA",List.of(first,first))));
        assertThrows(SafeFailure.class,()->RelatedSheets.parentKey(trades,Map.of("DATA",List.of(List.of("TRX-01")))));
    }

    private Row source(int index,String action) {
        return new Row("SRC",index+3,Map.of("id","TRX-01","rowKey",
                WorkbookPatch.key(version,trades.tabs().get(1),index),"action",action));
    }

    @Test
    void omittedAndSortedRowsKeepTheOriginal() {
        assertEquals(trade,WorkbookPatch.apply(trades,parent,Map.of(),current));
        assertEquals(trade,WorkbookPatch.apply(trades,parent,Map.of("SRC",
                List.of(source(1,"UPDATE"),source(0,"UPDATE"))),current));
    }

    private static Row added(String key,String adapter) {
        return new Row("SRC",6,Map.of("id","TRX-01","rowKey",key,"action","ADD","adapter",adapter,"channel","recv"));
    }

    @Test
    void addedRowsFollowNumericSuffixAndKeepDistinctKeys() {
        var changes=List.of(added("NEW-10","HTTP-Z"),added("NEW-2","HTTP-Y"),added("NEW-02","HTTP-X"));
        var merged=WorkbookPatch.apply(trades,parent,Map.of("SRC",changes),current);
        assertEquals(List.of("HTTP-A","HTTP-B","HTTP-X","HTTP-Y","HTTP-Z"),
                merged.sources().stream().map(row->row.adapter()).toList());
        var repeated=List.of(changes.getFirst(),changes.getFirst());
        assertThrows(SafeFailure.class,()->WorkbookPatch.apply(trades,parent,Map.of("SRC",repeated),current));
    }

    @Test
    void clearSeveralColumnsWithoutClearingUnlistedValues() {
        var configured=new TradeDocument(trade.name(),true,trade.sources(),trade.target(),trade.inboundPath(),
                trade.methods(),trade.targetPath(),trade.transfer(),trade.requestBytes(),trade.responseBytes(),
                trade.timeoutMillis(),null,"VAL-COM-001","VAL-COM-002");
        var before=trades.flatten("TRX-01",configured);
        var row=new Row("DATA",3,Map.of("id","TRX-01","baseVersion",version.toString(),
                "clear","requestValidation, responseValidation"));
        assertEquals(trade,WorkbookPatch.mergeRows(trades,row,Map.of(),before,version));
        for (String clear:List.of("id","requestValidation,","requestValidation,requestValidation","targetPath,unknown")) {
            var invalid=new Row("DATA",3,Map.of("id","TRX-01","baseVersion",version.toString(),"clear",clear));
            assertThrows(SafeFailure.class,()->WorkbookPatch.mergeRows(trades,invalid,Map.of(),before,version));
        }
    }

    @Test
    void explicitDeleteAndClearOnly() {
        var row = new Row("DATA",3,Map.of("id","TRX-01","baseVersion",version.toString(),"clear","targetPath"));
        var changed = WorkbookPatch.apply(trades,row,Map.of("SRC",List.of(source(0,"DELETE"))),current);
        assertNull(changed.targetPath());
        assertEquals(List.of(trade.sources().getLast()),changed.sources());
        assertThrows(SafeFailure.class,()->WorkbookPatch.apply(trades,parent,
                Map.of("SRC",List.of(source(0,"UPDATE"),source(0,"DELETE"))),current));
        var invalid = new Row("DATA",3,Map.of("baseVersion",version.toString(),"clear","targetPath","targetPath","/new"));
        assertThrows(SafeFailure.class,()->WorkbookPatch.apply(trades,invalid,Map.of(),current));
    }

    @Test
    void guideMatchesTheActualWorkbookAndDeleteDoesNotHideChanges() {
        var guide=TemplateGuide.sheet(trades,true);
        assertTrue(guide.rows().stream().anyMatch(row->row.get(0).equals("DATA") &&
                row.get(1).equals("clear") && row.getLast().equals("targetPath")));
        assertFalse(TemplateGuide.sheet(trades,false).rows().stream().anyMatch(row->row.get(1).equals("clear")));
        var fields=new HashMap<>(source(0,"DELETE").cells());
        fields.put("channel","changed");
        var invalid=new Row("SRC",7,fields);
        var failure=assertThrows(SafeFailure.class,()->WorkbookPatch.apply(trades,parent,Map.of("SRC",List.<Row>of(invalid)),current));
        assertEquals("SRC!7!channel",failure.fields().getFirst().path());
        var wrong=new Row("DATA",4,Map.of("id","TRX-02","baseVersion",version.toString()));
        assertThrows(SafeFailure.class,()->WorkbookPatch.apply(trades,wrong,Map.of(),current));
    }

    @Test
    void keepServerClientAndHiddenSelection() {
        var adapters = new AdapterWorkbookTemplate(null);
        var server = new HttpServerChannel("in","수신",true,"localhost",8443,"HTTPS","REQUIRED","HTTP1",
                1024,4096,List.of("127.0.0.1/32"));
        var endpoint = new HttpClientChannel.Endpoint(UUID.randomUUID(),true,URI.create("https://example.invalid"),0,1);
        var client = new HttpClientChannel("out","송신",true,HttpClientChannel.Balance.ROUND_ROBIN,
                100,200,300,50,5,List.<HttpClientChannel.Endpoint>of(endpoint));
        var document = new AdapterDocument("연계",true,AdapterDocument.Protocol.HTTP,List.<AdapterDocument.Channel>of(server,client),List.of("out"));
        var receiving = new ConfigurationLink("SRC","0",ConfigurationKind.ADAPTER,"ADH-01","in");
        assertTrue(document.selectable(ConfigurationKind.TRADE,receiving));
        assertFalse(document.selectable(ConfigurationKind.ADAPTER,receiving));
        assertFalse(document.selectable(ConfigurationKind.TRADE,
                new ConfigurationLink("TGT","",ConfigurationKind.ADAPTER,"ADH-01","in")));
        ConfigurationItem<@NonNull AdapterDocument> item = new ConfigurationItem<>(UUID.randomUUID(),version,2,AdapterDocument.TYPE,"ADH-01",document,null,"digest");
        var row = new Row("DATA",3,Map.of("id","ADH-01","baseVersion",version.toString()));
        assertEquals(document,WorkbookPatch.apply(adapters,row,Map.of(),item));
    }
}
