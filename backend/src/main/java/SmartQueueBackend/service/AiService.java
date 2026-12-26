package SmartQueueBackend.service;

import SmartQueueBackend.dto.AiChatRequest;
import SmartQueueBackend.dto.AiChatResponse;
import SmartQueueBackend.dto.Views;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/** Answers visitor questions with Google Gemini if a key is set, otherwise from the live service catalogue. */
@Service
public class AiService {

    private static final Logger log = LoggerFactory.getLogger(AiService.class);
    private static final int MAX_QUESTION = 1000;

    /** Everyday words, mapped to a word found in the matching service. */
    private static final Map<String, String> SYNONYMS = Map.ofEntries(
            Map.entry("loan", "bonafide"), Map.entry("passport", "bonafide"), Map.entry("bus", "bonafide"),
            Map.entry("scholarship", "bonafide"), Map.entry("letter", "bonafide"), Map.entry("visa", "bonafide"),
            Map.entry("lost", "id"), Map.entry("badge", "id"), Map.entry("identity", "id"), Map.entry("reprint", "id"),
            Map.entry("pay", "fee"), Map.entry("challan", "fee"), Map.entry("receipt", "fee"), Map.entry("fine", "fee"),
            Map.entry("due", "fee"), Map.entry("tuition", "fee"), Map.entry("clearance", "fee"),
            Map.entry("apply", "admission"), Map.entry("course", "admission"), Map.entry("counselling", "admission"),
            Map.entry("counseling", "admission"), Map.entry("enquiry", "inquiry"));
    private static final Set<String> COMMON = Set.of("and", "the", "for", "new", "general", "with", "a", "of", "to",
            "service", "services", "card", "get", "need", "want", "how", "what", "do", "i", "my", "is", "in");
    private static final Set<String> WAIT_WORDS = Set.of("wait", "waiting", "time", "crowd", "crowded", "queue",
            "queues", "busy", "fastest", "shortest", "long", "line", "status");

    private final QueueServiceManager serviceManager;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final HttpClient httpClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final String configuredKey;
    private final String model;

    public AiService(QueueServiceManager serviceManager,
                     @Value("${gemini.api.key:}") String configuredKey,
                     @Value("${gemini.model:gemini-2.5-flash}") String model) {
        this.serviceManager = serviceManager;
        this.configuredKey = configuredKey;
        this.model = model;
    }

    public AiChatResponse processQuery(AiChatRequest request) {
        String question = request.getMessage() == null ? "" : request.getMessage().trim();
        if (question.length() > MAX_QUESTION) {
            question = question.substring(0, MAX_QUESTION);
        }
        List<Views.ServiceLoad> services = serviceManager.getServices().stream()
                .filter(Views.ServiceLoad::active).toList();
        Views.ServiceLoad match = match(question, services);

        String key = request.getApiKey() != null && !request.getApiKey().isBlank()
                ? request.getApiKey().trim() : configuredKey.trim();
        if (!key.isEmpty()) {
            String reply = askGemini(question, key, services);
            if (reply != null) {
                return response(reply, match, "GEMINI_AI");
            }
        }
        return response(answerFromCatalogue(question, match, services), match, "SMART_KNOWLEDGE_BASE");
    }

    private static AiChatResponse response(String reply, Views.ServiceLoad match, String source) {
        return new AiChatResponse(reply,
                match == null ? null : match.id(),
                match == null ? null : match.name(),
                match == null ? "INFO_ONLY" : "JOIN_QUEUE",
                source,
                match == null ? 0 : match.estimatedWaitMinutes());
    }

    private String askGemini(String question, String key, List<Views.ServiceLoad> services) {
        try {
            String catalogue = services.stream().map(s -> "- " + s.name() + ": " + s.description()
                    + " Bring: " + String.join("; ", documents(s))
                    + ". Waiting now: " + s.waiting() + ". Estimated wait: " + s.estimatedWaitMinutes()
                    + " min. Open counters: " + s.openCounters()).collect(Collectors.joining("\n"));
            String instructions = "You are the assistant of SmartQueue, a queue system at a college office. "
                    + "Answer briefly and kindly in the language of the question, using only the facts below. "
                    + "If the facts don't cover something, say so and suggest asking at the counter. "
                    + "Use short markdown lists where they help.\n\nServices right now:\n" + catalogue;
            String body = objectMapper.writeValueAsString(Map.of(
                    "system_instruction", Map.of("parts", List.of(Map.of("text", instructions))),
                    "contents", List.of(Map.of("role", "user", "parts", List.of(Map.of("text", question))))));

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent"))
                    .header("Content-Type", "application/json")
                    .header("x-goog-api-key", key)
                    .timeout(Duration.ofSeconds(20))
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                log.warn("Gemini answered with status {}; using the service catalogue instead", response.statusCode());
                return null;
            }
            JsonNode text = objectMapper.readTree(response.body())
                    .path("candidates").path(0).path("content").path("parts").path(0).path("text");
            return text.asText().isBlank() ? null : text.asText();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return null;
        } catch (Exception ex) {
            log.warn("Gemini could not be reached ({}); using the service catalogue instead", ex.getClass().getSimpleName());
            return null;
        }
    }

    private static String answerFromCatalogue(String question, Views.ServiceLoad match, List<Views.ServiceLoad> services) {
        if (match != null) {
            List<String> documents = documents(match);
            String bring = documents.isEmpty() ? ""
                    : "\n\n**Bring with you**\n" + documents.stream().map(d -> "- " + d).collect(Collectors.joining("\n"));
            return "### " + match.name() + "\n" + match.description() + bring + "\n\n" + load(match);
        }
        Set<String> words = words(question);
        if (words.stream().anyMatch(WAIT_WORDS::contains) && !services.isEmpty()) {
            String lines = services.stream()
                    .sorted(Comparator.comparingInt(Views.ServiceLoad::estimatedWaitMinutes))
                    .map(s -> "- **" + s.name() + "**: " + (s.openCounters() == 0 ? "no counter open"
                            : "about " + s.estimatedWaitMinutes() + " min, " + s.waiting() + " waiting"))
                    .collect(Collectors.joining("\n"));
            return "### Waiting times right now\n" + lines;
        }
        return "I can tell you which documents to bring, how long the wait is, and get you a token. "
                + "These services are open:\n"
                + services.stream().map(s -> "- **" + s.name() + "**").collect(Collectors.joining("\n"))
                + "\n\nWhat do you need today?";
    }

    private static String load(Views.ServiceLoad s) {
        if (s.openCounters() == 0) {
            return "No counter is open for this service right now.";
        }
        String people = s.waiting() == 0 ? "Nobody is waiting" : s.waiting() == 1 ? "1 person is waiting"
                : s.waiting() + " people are waiting";
        return people + ". The wait is about **" + s.estimatedWaitMinutes() + " min**.";
    }

    private static List<String> documents(Views.ServiceLoad s) {
        return s.requiredDocuments() == null ? List.of()
                : s.requiredDocuments().lines().map(String::trim).filter(line -> !line.isEmpty()).toList();
    }

    /** The service whose name (3 points) and description (1 point) share the most whole words with the question. */
    static Views.ServiceLoad match(String question, List<Views.ServiceLoad> services) {
        Set<String> asked = words(question);
        asked.addAll(asked.stream().map(SYNONYMS::get).filter(w -> w != null).toList());
        asked.removeAll(COMMON);
        Views.ServiceLoad best = null;
        int bestScore = 0;
        for (Views.ServiceLoad s : services) {
            Set<String> name = words(s.name());
            Set<String> description = words(s.description());
            int score = asked.stream().mapToInt(w -> name.contains(w) ? 3 : description.contains(w) ? 1 : 0).sum();
            if (score > bestScore) {
                best = s;
                bestScore = score;
            }
        }
        return best;
    }

    private static Set<String> words(String text) {
        return Arrays.stream((text == null ? "" : text).toLowerCase(Locale.ROOT).split("[^\\p{L}\\p{N}]+"))
                .filter(word -> !word.isEmpty())
                .map(word -> word.length() > 3 && word.endsWith("s") && !word.endsWith("ss")
                        ? word.substring(0, word.length() - 1) : word)
                .collect(Collectors.toCollection(HashSet::new));
    }
}
