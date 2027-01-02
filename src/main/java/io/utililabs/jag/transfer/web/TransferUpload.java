package io.utililabs.jag.transfer.web;

import io.utililabs.jag.shared.SafeFailure;
import io.utililabs.jag.transfer.application.TransferImport;
import io.utililabs.jag.transfer.manifest.TransferPackageCodec;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Arrays;
import java.util.function.Function;
/** Base64 파일과 매핑·검증 정보까지 12MiB로 제한한다. 요청을 읽기 전에 동시 작업 수를 제한한다. */
final class TransferUpload {
    <T> T read(HttpServletRequest request,Function<TransferImport.Input,T> handler) {
        var input = io.utililabs.jag.shared.BoundedUpload.read(request,TransferImport.Input.class,12*1024*1024);
        if (input.file()==null) throw invalid();
        try {
            if (input.file().length>TransferPackageCodec.LIMIT) throw invalid();
            return handler.apply(input);
        } finally {
            Arrays.fill(input.file(),(byte)0);
        }
    }

    private static SafeFailure invalid() {
        return SafeFailure.invalid("file","이관 파일 형식과 크기(최대 8MiB)를 확인하세요.");
    }
}
