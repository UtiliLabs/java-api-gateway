package io.utililabs.jag.keymaterial;

import java.io.ByteArrayInputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import static org.junit.jupiter.api.Assertions.*;

/** 최종 통합 시험의 일회성 공개 인증 자료다. 업무·시험 어디에도 개인키를 반환하지 않는다. */
public record TestClientCertificates(byte[] leaf, byte[] ca, byte[] crl, byte[] revoked, X509Certificate certificate) {
    /** JUnit이 소유한 독립 임시 폴더에서만 키를 만든다. */
    public static TestClientCertificates issue(Path directory) throws Exception {
        var tool = new LocalIssuer(directory, UUID.randomUUID().toString());
        tool.run("-genkeypair", "-alias", "issuer", "-keyalg", "RSA", "-keysize", "3072",
                "-dname", "CN=Local Test CA", "-ext", "BC=ca:true", "-ext", "KU=keyCertSign,cRLSign");
        tool.run("-genkeypair", "-alias", "caller", "-keyalg", "RSA", "-keysize", "2048", "-dname", "CN=Caller");
        tool.run("-certreq", "-alias", "caller", "-file", "caller.csr");
        tool.run("-gencert", "-alias", "issuer", "-infile", "caller.csr", "-outfile", "caller.der",
                "-ext", "KU=digitalSignature", "-ext", "EKU=clientAuth");
        tool.run("-exportcert", "-alias", "issuer", "-file", "issuer.der");
        tool.run("-gencrl", "-alias", "issuer", "-file", "valid.crl");
        var leaf = Files.readAllBytes(directory.resolve("caller.der"));
        var ca = Files.readAllBytes(directory.resolve("issuer.der"));
        var crl = Files.readAllBytes(directory.resolve("valid.crl"));
        var certificate = (X509Certificate) CertificateFactory.getInstance("X.509")
                .generateCertificate(new ByteArrayInputStream(leaf));
        tool.run("-gencrl", "-alias", "issuer", "-id", certificate.getSerialNumber().toString(), "-file", "revoked.crl");
        return new TestClientCertificates(leaf, ca, crl, Files.readAllBytes(directory.resolve("revoked.crl")), certificate);
    }

    /** 비밀번호는 자식 프로세스의 환경으로만 전달한다. JUnit이 암호화 저장소와 시험 자료를 삭제한다. */
    private record LocalIssuer(Path directory, String password) {
        void run(String... arguments) throws Exception {
            var exe = System.getProperty("os.name").startsWith("Windows") ? "keytool.exe" : "keytool";
            var command = new ArrayList<>(List.of(Path.of(System.getProperty("java.home"), "bin", exe).toString()));
            command.addAll(List.of(arguments));
            command.addAll(List.of("-keystore", "test.p12", "-storetype", "PKCS12", "-storepass:env", "JAG_TEST_STORE"));
            var builder = new ProcessBuilder(command).directory(directory.toFile())
                    .redirectOutput(ProcessBuilder.Redirect.DISCARD).redirectError(ProcessBuilder.Redirect.DISCARD);
            builder.environment().put("JAG_TEST_STORE", password);
            var process = builder.start();
            try {
                process.getOutputStream().close();
                assertTrue(process.waitFor(30, TimeUnit.SECONDS), arguments[0]);
                assertEquals(0, process.exitValue(), arguments[0]);
            } finally {
                if (process.isAlive()) process.destroyForcibly().waitFor();
            }
        }

        @Override
        public String toString() {
            return "LocalIssuer";
        }
    }
}
