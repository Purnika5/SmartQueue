package SmartQueueBackend.security;

import SmartQueueBackend.entity.User;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

class TokenServiceTests {

    private final TokenService tokens = new TokenService("a-secret-that-is-long-enough-for-tests", 1);

    @Test
    void acceptsItsOwnTokensOnly() {
        String token = tokens.issue(user());
        assertEquals(Optional.of(7L), tokens.verify(token));
        assertTrue(new TokenService("", 1).verify(token).isEmpty(), "other secret");
        assertTrue(tokens.verify(token.substring(0, token.length() - 3) + "AAA").isEmpty(), "changed signature");
        assertTrue(tokens.verify("mock-token-1").isEmpty());
    }

    @Test
    void rejectsExpiredTokens() {
        var expired = new TokenService("a-secret-that-is-long-enough-for-tests", -1);
        assertTrue(tokens.verify(expired.issue(user())).isEmpty());
    }

    private static User user() {
        User user = new User();
        user.setId(7L);
        return user;
    }
}
