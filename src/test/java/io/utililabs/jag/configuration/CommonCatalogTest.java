package io.utililabs.jag.configuration;

import io.utililabs.jag.configuration.catalog.CatalogContributor;
import io.utililabs.jag.configuration.catalog.CommonCodeQuery;
import io.utililabs.jag.configuration.catalog.CommonMessageQuery;
import io.utililabs.jag.configuration.catalog.MessageContributor;
import io.utililabs.jag.configuration.revision.DocumentCodec;
import io.utililabs.jag.configuration.revision.ReleaseReader;
import io.utililabs.jag.configuration.revision.ReleaseStore;
import io.utililabs.jag.configuration.snapshot.SnapshotCompiler;
import io.utililabs.jag.shared.AdministratorDirectory;
import io.utililabs.jag.shared.ObjectAccess;
import io.utililabs.jag.shared.ObjectActions;
import java.sql.SQLException;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** 설치 자료와 활성 스냅샷, 대상별 목록이 같은 코드·메시지를 읽는지 통합 환경에서 확인한다. */
class CommonCatalogTest {
    @Test
    void installedCatalogSupportsScopedListsAndRejectsProgramMismatch() throws SQLException {
        try (var pg = new PostgresInstallation()) {
            pg.install(true, true, () -> {});
            var db = pg.owner();
            var active = new ReleaseStore(db).active("TEST");
            var codec = new DocumentCodec(List.of(CatalogContributor.CODES, CatalogContributor.MESSAGES));
            var items = new ReleaseReader(db, codec).items(active.release(), Map.of());
            var compiler = new SnapshotCompiler(List.<SnapshotContributor<?>>of(new CatalogContributor(List.of()), new MessageContributor()));
            var snapshot = compiler.compile(ConfigurationSnapshot.EMPTY, items).released(active.release(), active.generation());
            var accounts = snapshot.find(CatalogContributor.CODES, "ACCOUNT").orElseThrow();
            var unknown = snapshot.find(CatalogContributor.MESSAGES, "UI.RESULT_UNKNOWN").orElseThrow();
            assertEquals(Set.of("ACTIVE", "LOCKED", "DISABLED"), snapshot.part(CodeBook.class).codes("ACCOUNT"));
            assertTrue(snapshot.part(CodeBook.class).codes("UNKNOWN_GROUP").isEmpty());
            assertEquals(unknown.document().text(), snapshot.part(MessageBook.class).text(unknown.code()));

            var directory = mock(AdministratorDirectory.class);
            when(directory.labels(anyCollection())).thenReturn(Map.of());
            var group = new ObjectAccess(false, Set.of(accounts.id()));
            var message = new ObjectAccess(false, Set.of(unknown.id()));
            var none = new ObjectAccess(false, Set.of());
            var codes = new CommonCodeQuery(db, directory, "TEST").list(Map.of(), new ObjectActions(group, group, none));
            assertEquals(3, codes.total());
            assertTrue(codes.items().stream().allMatch(row -> row.group().equals("ACCOUNT") && row.applied()
                    && row.canEdit() && !row.canChangeStatus()));
            var texts = new CommonMessageQuery(db, directory, "TEST").list(Map.of(), new ObjectActions(message, none, none));
            assertEquals(1, texts.total());
            assertEquals(unknown.code(), texts.items().getFirst().id());
            assertFalse(texts.items().getFirst().canEdit());

            var incompatible = new CatalogContributor(List.<CodeGroupBinding>of(new CodeGroupBinding("ACCOUNT", Set.of("ACTIVE"))));
            assertThrows(ConfigurationRejected.class, () -> new SnapshotCompiler(List.<SnapshotContributor<?>>of(incompatible))
                    .compile(ConfigurationSnapshot.EMPTY, items));
        }
    }
}
