package SmartQueueBackend;

import SmartQueueBackend.dto.Requests;
import SmartQueueBackend.dto.Views;
import SmartQueueBackend.entity.Counter;
import SmartQueueBackend.error.ApiException;
import SmartQueueBackend.repository.CounterRepository;
import SmartQueueBackend.service.AnalyticsService;
import SmartQueueBackend.service.CounterService;
import SmartQueueBackend.service.QueueServiceManager;
import SmartQueueBackend.service.QueueTicketService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.util.HashSet;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Runs the whole backend against a real PostgreSQL database. Set TEST_DB_URL to an empty
 * database to include these, e.g. jdbc:postgresql://localhost:5433/smart_queue_test
 */
@SpringBootTest(properties = "spring.datasource.url=${TEST_DB_URL}")
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "TEST_DB_URL", matches = ".+")
class BackendApplicationTests {

    @Autowired QueueTicketService tickets;
    @Autowired QueueServiceManager services;
    @Autowired CounterService counters;
    @Autowired CounterRepository counterRepository;
    @Autowired AnalyticsService analytics;
    @Autowired MockMvc mvc;

    private Long serviceId;
    private Long counterId;

    @BeforeEach
    void ownServiceAndCounter() {
        serviceId = newService("Test service");
        counterId = newCounter(serviceId);
    }

    @Test
    void callsNextWhenSeveralPeopleAreWaiting() {
        Views.Tracking first = join("NORMAL");
        join("NORMAL");
        join("NORMAL");
        assertEquals(first.ticket().tokenNumber(), tickets.callNext(counterId).tokenNumber());
        assertEquals("CALLED", tickets.track(first.trackingCode()).ticket().status());
    }

    @Test
    void priorityMovesPeopleAheadAndPositionAgrees() {
        Views.Tracking normal = join("NORMAL");
        Views.Tracking high = join("HIGH");
        Views.Tracking urgent = join("URGENT");
        assertEquals(2, tickets.track(normal.trackingCode()).positionAhead());
        assertEquals(1, tickets.track(high.trackingCode()).positionAhead());
        assertEquals(0, tickets.track(urgent.trackingCode()).positionAhead());
        assertEquals(urgent.ticket().id(), tickets.callNext(counterId).id());
    }

    @Test
    void countersCallingTogetherNeverShareATicket() throws Exception {
        int people = 8;
        List<Long> desks = IntStream.range(0, people).mapToObj(i -> newCounter(serviceId)).toList();
        inParallel(IntStream.range(0, people).<Callable<Object>>mapToObj(i -> () -> join("NORMAL")).toList());
        List<Object> called = inParallel(desks.stream()
                .<Callable<Object>>map(desk -> () -> tickets.callNext(desk).id()).toList());
        assertEquals(people, new HashSet<>(called).size());
    }

    @Test
    void peopleJoiningTogetherGetDifferentTokens() throws Exception {
        List<Object> tokens = inParallel(IntStream.range(0, 20)
                .<Callable<Object>>mapToObj(i -> () -> join("NORMAL").ticket().tokenNumber()).toList());
        assertEquals(20, new HashSet<>(tokens).size());
    }

    @Test
    void followsAVisitFromSkipToTransferToRating() {
        Views.Tracking visit = join("NORMAL");
        Long id = visit.ticket().id();
        tickets.callNext(counterId);
        assertThrows(ApiException.class, () -> tickets.callNext(counterId), "one ticket at a time");
        tickets.skip(id);
        assertThrows(ApiException.class, () -> tickets.complete(id));
        tickets.requeue(id);
        assertEquals(id, tickets.callNext(counterId).id());

        Long otherService = newService("Other service");
        Long otherCounter = newCounter(otherService);
        tickets.transfer(id, otherService);
        assertNull(tickets.desk(counterId).current());
        assertEquals("AVAILABLE", counterRepository.findById(counterId).map(Counter::getStatus).orElseThrow());
        assertEquals(id, tickets.callNext(otherCounter).id());

        var rating = new Requests.Feedback(5, "Quick");
        assertThrows(ApiException.class, () -> tickets.rate(visit.trackingCode(), rating));
        tickets.complete(id);
        assertEquals(5, tickets.rate(visit.trackingCode(), rating).ticket().rating());
        assertTrue(analytics.stats(false).ratingCount() >= 1);
    }

    @Test
    void refusesSecondOpenTokenAndClosedCounter() {
        var request = new Requests.Join(serviceId, "Asha", "asha" + serviceId + "@example.com", null);
        tickets.join(request, null);
        assertThrows(ApiException.class, () -> tickets.join(request, null));
        counters.setOpen(counterId, "OFFLINE");
        assertThrows(ApiException.class, () -> tickets.callNext(counterId));
    }

    @Test
    void protectsStaffAndAdminEndpoints() throws Exception {
        mvc.perform(get("/api/services")).andExpect(status().isOk());
        mvc.perform(get("/api/admin/stats")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/staff/next").param("counterId", "1")).andExpect(status().isUnauthorized());

        // Asking for the ADMIN role while signing up must not work.
        String email = "user" + System.nanoTime() + "@example.com";
        JsonNode session = post("/api/auth/register",
                "{\"name\":\"U\",\"email\":\"" + email + "\",\"password\":\"password1\",\"role\":\"ADMIN\"}");
        assertEquals("CUSTOMER", session.path("user").path("role").asText());
        String customer = "Bearer " + session.path("token").asText();
        mvc.perform(get("/api/admin/stats").header("Authorization", customer)).andExpect(status().isForbidden());

        String admin = "Bearer " + post("/api/auth/login",
                "{\"email\":\"admin@smartqueue.com\",\"password\":\"admin123\"}").path("token").asText();
        mvc.perform(get("/api/admin/stats").header("Authorization", admin)).andExpect(status().isOk());
        String team = mvc.perform(get("/api/admin/team").header("Authorization", admin))
                .andReturn().getResponse().getContentAsString();
        assertFalse(team.contains("password") || team.contains("$2"), "passwords must never be returned");
    }

    private JsonNode post(String path, String json) throws Exception {
        String body = mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content(json))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return new ObjectMapper().readTree(body);
    }

    private static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder post(String path) {
        return org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(path);
    }

    private Views.Tracking join(String priority) {
        return tickets.join(new Requests.Join(serviceId, "Visitor", null, priority), null);
    }

    private Long newService(String name) {
        return services.save(null, new Requests.SaveService(name, "", 5, "", true)).id();
    }

    private Long newCounter(Long service) {
        return counters.create(new Requests.SaveCounter("Test counter", service)).getId();
    }

    private static List<Object> inParallel(List<Callable<Object>> jobs) throws Exception {
        try (var pool = Executors.newFixedThreadPool(jobs.size())) {
            List<Object> results = new java.util.ArrayList<>();
            for (Future<Object> future : pool.invokeAll(jobs)) {
                results.add(future.get());
            }
            return results;
        }
    }
}
