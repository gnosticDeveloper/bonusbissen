package studio.gnosticdeveloper.bonusbissen.exception;

public class TooManyRequestsException extends RuntimeException {

    private final String publicMessage;
    private final long retryAfterSeconds;

    public TooManyRequestsException(String message, String publicMessage, long retryAfterSeconds) {
        super(message);
        this.publicMessage = publicMessage;
        this.retryAfterSeconds = retryAfterSeconds;
    }

    public String getPublicMessage() {
        return publicMessage;
    }

    public long getRetryAfterSeconds() {
        return retryAfterSeconds;
    }
}
