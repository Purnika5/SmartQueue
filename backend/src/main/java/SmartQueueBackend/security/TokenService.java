package SmartQueueBackend.security;

import SmartQueueBackend.entity.User;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;

/** Issues and checks HS256 JSON Web Tokens. */
@Service
public class TokenService {

    private static final Base64.Encoder ENCODER = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder DECODER = Base64.getUrlDecoder();
    private static final String HEADER = encode("{\"alg\":\"HS256\",\"typ\":\"JWT\"}".getBytes(StandardCharsets.UTF_8));

    private final ObjectMapper mapper = new ObjectMapper();
    private final byte[] secret;
    private final Duration lifetime;

    public TokenService(
            @Value("${smartqueue.jwt.secret:}") String configuredSecret,
            @Value("${smartqueue.jwt.hours:12}") long hours) {
        if (configuredSecret.isBlank()) {
            // No secret configured: use a random one. Everyone signs in again after a restart.
            this.secret = new byte[32];
            new SecureRandom().nextBytes(this.secret);
        } else {
            this.secret = configuredSecret.getBytes(StandardCharsets.UTF_8);
            if (this.secret.length < 32) {
                throw new IllegalStateException("smartqueue.jwt.secret must be at least 32 characters");
            }
        }
        this.lifetime = Duration.ofHours(hours);
    }

    public String issue(User user) {
        try {
            Instant now = Instant.now();
            String payload = encode(mapper.writeValueAsBytes(Map.of(
                    "sub", user.getId().toString(),
                    "iat", now.getEpochSecond(),
                    "exp", now.plus(lifetime).getEpochSecond())));
            String content = HEADER + "." + payload;
            return content + "." + encode(sign(content));
        } catch (Exception ex) {
            throw new IllegalStateException("Could not issue a token", ex);
        }
    }

    /** Returns the user id if the token is genuine and has not expired. */
    public Optional<Long> verify(String token) {
        try {
            String[] parts = token.split("\\.", -1);
            if (parts.length != 3 || !HEADER.equals(parts[0])) {
                return Optional.empty();
            }
            if (!MessageDigest.isEqual(sign(parts[0] + "." + parts[1]), DECODER.decode(parts[2]))) {
                return Optional.empty();
            }
            JsonNode payload = mapper.readTree(DECODER.decode(parts[1]));
            if (payload.path("exp").asLong() <= Instant.now().getEpochSecond()) {
                return Optional.empty();
            }
            return Optional.of(Long.parseLong(payload.path("sub").asText()));
        } catch (Exception ex) {
            return Optional.empty();
        }
    }

    private byte[] sign(String content) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret, "HmacSHA256"));
        return mac.doFinal(content.getBytes(StandardCharsets.US_ASCII));
    }

    private static String encode(byte[] bytes) {
        return ENCODER.encodeToString(bytes);
    }
}
