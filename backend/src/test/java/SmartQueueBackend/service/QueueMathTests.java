package SmartQueueBackend.service;

import SmartQueueBackend.dto.Views;
import org.junit.jupiter.api.Test;

import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class QueueMathTests {

    @Test
    void estimateGrowsWithTheLineAndShrinksWithCounters() {
        assertEquals(1, WaitEstimator.estimate(0, 0, 1, 5));
        assertEquals(3, WaitEstimator.estimate(0, 1, 1, 5));
        assertEquals(20, WaitEstimator.estimate(4, 0, 1, 5));
        assertEquals(10, WaitEstimator.estimate(4, 0, 2, 5));
    }

    @Test
    void handlingTimeLearnsFromRealVisits() {
        assertEquals(5, WaitEstimator.blend(5, List.of()));
        assertEquals(9, WaitEstimator.blend(5, Collections.nCopies(20, 10.0)));
    }

    @Test
    void assistantMatchesWholeWords() {
        var bonafide = service(1L, "Bonafide Certificate");
        var idCard = service(2L, "ID Card Issuance");
        var fee = service(3L, "Fee Payment & Dues");
        var all = List.of(bonafide, idCard, fee);
        assertEquals(bonafide, AiService.match("What do I need for an education loan?", all));
        assertEquals(idCard, AiService.match("I lost my ID", all));
        assertEquals(fee, AiService.match("where do I pay exam fees", all));
        assertNull(AiService.match("Did you provide video guides?", all));
    }

    @Test
    void csvIsSafeToOpenInASpreadsheet() {
        assertEquals("'=1+1", AnalyticsService.csvCell("=1+1"));
        assertEquals("\"Rao, \"\"Sam\"\"\"", AnalyticsService.csvCell("Rao, \"Sam\""));
        assertEquals("", AnalyticsService.csvCell(null));
    }

    private static Views.ServiceLoad service(Long id, String name) {
        return new Views.ServiceLoad(id, name, "", 5, "", true, 0, 1, 1);
    }
}
