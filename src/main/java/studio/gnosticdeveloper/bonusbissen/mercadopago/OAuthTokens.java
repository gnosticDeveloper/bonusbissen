package studio.gnosticdeveloper.bonusbissen.mercadopago;

/** What MP's {@code /oauth/token} returns. {@code expiresInSeconds} is how long the access token lives. */
public record OAuthTokens(String accessToken, String refreshToken, long expiresInSeconds, String userId) {}
