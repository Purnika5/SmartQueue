package SmartQueueBackend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Request bodies accepted by the API. */
public final class Requests {

    private Requests() {
    }

    public record Login(
            @NotBlank(message = "Enter your email.") String email,
            @NotBlank(message = "Enter your password.") String password) {
    }

    public record Register(
            @NotBlank(message = "Enter your name.") @Size(max = 80, message = "That name is too long.") String name,
            @NotBlank(message = "Enter your email.") @Email(message = "That email address doesn't look right.") String email,
            @NotNull(message = "Choose a password.")
            @Size(min = 8, max = 72, message = "Use a password of 8 to 72 characters.") String password) {
    }

    public record CreateUser(
            @NotBlank(message = "Enter a name.") @Size(max = 80, message = "That name is too long.") String name,
            @NotBlank(message = "Enter an email.") @Email(message = "That email address doesn't look right.") String email,
            @NotNull(message = "Choose a password.")
            @Size(min = 8, max = 72, message = "Use a password of 8 to 72 characters.") String password,
            @NotBlank(message = "Choose a role.") String role) {
    }

    public record Join(
            @NotNull(message = "Choose a service.") Long serviceId,
            @Size(max = 80, message = "That name is too long.") String userName,
            @Email(message = "That email address doesn't look right.") String userEmail,
            String priority) {
    }

    public record Feedback(
            @Min(value = 1, message = "Choose 1 to 5 stars.") @Max(value = 5, message = "Choose 1 to 5 stars.") int rating,
            @Size(max = 500, message = "Keep the comment under 500 characters.") String comment) {
    }

    public record SaveCounter(
            @NotBlank(message = "Enter a counter name.") @Size(max = 80, message = "That name is too long.") String name,
            @NotNull(message = "Choose the service this counter handles.") Long serviceId) {
    }

    public record SaveService(
            @NotBlank(message = "Enter a service name.") @Size(max = 80, message = "That name is too long.") String name,
            @Size(max = 250, message = "Keep the description under 250 characters.") String description,
            @NotNull(message = "Enter the usual handling time.")
            @Min(value = 1, message = "Handling time must be 1 to 120 minutes.")
            @Max(value = 120, message = "Handling time must be 1 to 120 minutes.") Integer averageServiceTime,
            @Size(max = 1000, message = "The document list is too long.") String requiredDocuments,
            Boolean active) {
    }
}
