package io.utililabs.jag.configuration.node;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.channels.FileLock;
import java.nio.channels.OverlappingFileLockException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/**
 * 인스턴스 기록 파일과 중복 실행 잠금이다. 잠금은 프로세스가 끝날 때까지 잡고, 갑자기 종료하면 OS가 푼다.
 * 기록은 새 파일에 쓰고 디스크에 확정한 뒤 이름을 바꾼다. 쓰는 중에 종료해도 이전 기록이 남는다.
 */
final class NodeRecordFile implements AutoCloseable {
    private final Path file;
    private final Path draft;
    private final FileChannel guard;
    private final FileLock lock;

    private NodeRecordFile(Path directory, FileChannel guard, FileLock lock) {
        this.file = directory.resolve("node.json");
        this.draft = directory.resolve("node.json.new");
        this.guard = guard;
        this.lock = lock;
    }

    /** 디렉터리를 만들고 잠근다. 같은 호스트에서 이미 실행 중이면 거절한다. */
    static NodeRecordFile open(Path directory) {
        FileChannel guard = null;
        try {
            Files.createDirectories(directory);
            guard = FileChannel.open(directory.resolve("node.lock"), StandardOpenOption.CREATE,
                    StandardOpenOption.WRITE, LinkOption.NOFOLLOW_LINKS);
            FileLock lock = guard.tryLock();
            if (lock != null) {
                return new NodeRecordFile(directory, guard, lock);
            }
        } catch (OverlappingFileLockException inProcess) {
            // 같은 프로세스가 이미 잡고 있다. 아래에서 같은 사유로 거절한다.
        } catch (IOException failure) {
            close(guard);
            throw new UncheckedIOException("인스턴스 디렉터리를 사용할 수 없습니다: " + directory, failure);
        }
        close(guard);
        throw new NodeRefused("NODE_ID_IN_USE", "이 호스트에서 같은 인스턴스 ID가 이미 실행 중입니다.");
    }

    /** 기록을 읽는다. 없으면 새 인스턴스로 시작한다. 읽을 수 없으면 추측하지 않고 기동을 멈춘다. */
    NodeRecord read() {
        try {
            if (Files.notExists(file, LinkOption.NOFOLLOW_LINKS)) return NodeRecord.fresh();
            // 예약 기록 손상을 새 기동으로 간주하면 이전 거래 ID를 재사용할 수 있다.
            if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS) || Files.size(file) > 4096) {
                throw new IllegalArgumentException();
            }
            NodeRecord saved = JsonMapper.shared().readerFor(NodeRecord.class).readValue(Files.readString(file, StandardCharsets.UTF_8));
            if (saved == null || saved.generation() < 0) throw new IllegalArgumentException();
            return saved;
        } catch (IOException failure) {
            throw new UncheckedIOException("인스턴스 기록을 읽을 수 없습니다: " + file, failure);
        } catch (JacksonException | IllegalArgumentException broken) {
            throw new NodeRefused("NODE_RECORD_BROKEN", "인스턴스 기록 파일이 손상되었습니다: " + file);
        }
    }

    /** 디스크에 확정한 뒤에만 돌아온다. */
    synchronized void write(NodeRecord record) {
        if (!lock.isValid()) throw new NodeRefused("NODE_ID_IN_USE", "인스턴스 기록 잠금이 해제되었습니다.");
        try {
            var bytes = ByteBuffer.wrap(JsonMapper.shared().writeValueAsBytes(record));
            try (var channel = FileChannel.open(draft, StandardOpenOption.CREATE, StandardOpenOption.WRITE,
                    StandardOpenOption.TRUNCATE_EXISTING, LinkOption.NOFOLLOW_LINKS)) {
                while (bytes.hasRemaining()) {
                    channel.write(bytes);
                }
                channel.force(true);
            }
            Files.move(draft, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException failure) {
            throw new UncheckedIOException("인스턴스 기록을 저장할 수 없습니다: " + file, failure);
        }
    }

    @Override
    public synchronized void close() {
        if (!guard.isOpen()) return;
        try (guard) {
            lock.release();
        } catch (IOException ignored) {
            // 종료 중이다. 채널이 닫히면 OS가 잠금을 푼다.
        }
    }

    private static void close(FileChannel channel) {
        if (channel != null) {
            try {
                channel.close();
            } catch (IOException ignored) {
                // 처음 발생한 사유를 그대로 전달한다.
            }
        }
    }
}
