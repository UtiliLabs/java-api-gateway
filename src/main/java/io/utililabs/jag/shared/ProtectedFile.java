package io.utililabs.jag.shared;

import org.jspecify.annotations.Nullable;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.AclEntry;
import java.nio.file.attribute.AclEntryPermission;
import java.nio.file.attribute.AclEntryType;
import java.nio.file.attribute.AclFileAttributeView;
import java.nio.file.attribute.FileAttribute;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.List;
import java.util.EnumSet;
import java.util.Set;

/**
 * 비밀이 들어가는 파일을 소유자만 읽고 쓸 수 있게 만든다. 이미 있는 파일과 심볼릭 링크는 덮어쓰거나 따라가지 않는다.
 * 권한을 먼저 좁힌 뒤 내용을 쓰므로 다른 사용자가 중간에 읽을 수 없다.
 */
public final class ProtectedFile {
    private static final Set<StandardOpenOption> FRESH = EnumSet.of(StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);

    private ProtectedFile() {}

    /**
     * 새 파일을 만들고 디스크에 확정한다. 상위 디렉터리가 없으면 만든다. 쓰다가 실패하면 만든 파일을 지운다.
     *
     * @throws java.nio.file.FileAlreadyExistsException 같은 이름의 파일이 이미 있다
     */
    public static void create(Path file, byte[] content) throws IOException {
        Files.createDirectories(file.toAbsolutePath().normalize().getParent());
        boolean posix = Files.getFileStore(file.toAbsolutePath().normalize().getParent()).supportsFileAttributeView("posix");
        FileAttribute<?>[] owner = posix
                ? new FileAttribute<?>[] {PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------"))}
                : new FileAttribute<?>[0];
        boolean complete = false;
        FileChannel channel = FileChannel.open(file, FRESH, owner);
        try (channel) {
            if (!posix) {
                restrict(file);
            }
            var bytes = ByteBuffer.wrap(content);
            while (bytes.hasRemaining()) {
                channel.write(bytes);
            }
            channel.force(true);
            complete = true;
        } finally {
            if (!complete) {
                channel.close();
                Files.deleteIfExists(file);
            }
        }
    }

    /** 파일 시스템에 따라 권한 뷰가 없을 수 있으므로 미지원 상태를 호출자에게 전달한다. */
    private static <V extends java.nio.file.attribute.FileAttributeView> @Nullable V attributes(
            Path file,Class<? extends V> type) {
        return Files.getFileAttributeView(file,type,java.nio.file.LinkOption.NOFOLLOW_LINKS);
    }

    /** Windows에서는 상속받은 권한을 버리고 소유자 항목 하나만 남긴다. */
    private static void restrict(Path file) throws IOException {
        var view = attributes(file,AclFileAttributeView.class);
        if (view==null) throw new IOException("파일 권한을 제한할 수 없는 저장소입니다.");
        view.setAcl(List.of(AclEntry.newBuilder().setType(AclEntryType.ALLOW).setPrincipal(view.getOwner())
                .setPermissions(AclEntryPermission.values()).build()));
    }
}
