package SmartQueueBackend;

import SmartQueueBackend.entity.Counter;
import SmartQueueBackend.entity.QueueService;
import SmartQueueBackend.entity.User;
import SmartQueueBackend.repository.CounterRepository;
import SmartQueueBackend.repository.QueueServiceRepository;
import SmartQueueBackend.repository.UserRepository;
import SmartQueueBackend.entity.Ticket;
import SmartQueueBackend.repository.TicketRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.Locale;
import java.util.UUID;

@Component
public class DataInitializer implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataInitializer.class);

    private final QueueServiceRepository serviceRepository;
    private final CounterRepository counterRepository;
    private final UserRepository userRepository;
    private final TicketRepository ticketRepository;
    private final PasswordEncoder passwordEncoder;
    private final DailyReset dailyReset;

    public DataInitializer(
            QueueServiceRepository serviceRepository,
            CounterRepository counterRepository,
            UserRepository userRepository,
            TicketRepository ticketRepository,
            PasswordEncoder passwordEncoder,
            DailyReset dailyReset) {
        this.serviceRepository = serviceRepository;
        this.counterRepository = counterRepository;
        this.userRepository = userRepository;
        this.ticketRepository = ticketRepository;
        this.passwordEncoder = passwordEncoder;
        this.dailyReset = dailyReset;
    }

    @Override
    public void run(String... args) {
        // Demo accounts, so that every screen can be opened. An existing admin or staff account is enough.
        if (!userRepository.existsByRole("ADMIN")) {
            addDemoUser("System Admin", "admin@smartqueue.com", "admin123", "ADMIN");
        }
        if (!userRepository.existsByRole("STAFF")) {
            addDemoUser("Counter Officer Sarah", "staff@smartqueue.com", "staff123", "STAFF");
        }
        if (userRepository.count() <= 2) {
            addDemoUser("Alex Johnson", "student@smartqueue.com", "student123", "CUSTOMER");
        }

        // Seed default services if none exist
        if (serviceRepository.count() == 0) {
            QueueService bonafide = new QueueService();
            bonafide.setName("Bonafide Certificate");
            bonafide.setDescription("Request bonafide certificate, study verification, or conduct letters.");
            bonafide.setAverageServiceTime(5);
            bonafide.setActive(true);
            serviceRepository.save(bonafide);

            QueueService idCard = new QueueService();
            idCard.setName("ID Card Issuance");
            idCard.setDescription("New student/employee ID card issuance, smart card renewals, and reprints.");
            idCard.setAverageServiceTime(8);
            idCard.setActive(true);
            serviceRepository.save(idCard);

            QueueService feePay = new QueueService();
            feePay.setName("Fee Payment & Dues");
            feePay.setDescription("Tuition fee deposits, clearance slips, duplicate receipts, and fine clearance.");
            feePay.setAverageServiceTime(4);
            feePay.setActive(true);
            serviceRepository.save(feePay);

            QueueService inquiry = new QueueService();
            inquiry.setName("Admissions & General Inquiry");
            inquiry.setDescription("Course admissions counseling, document submission, and general queries.");
            inquiry.setAverageServiceTime(10);
            inquiry.setActive(true);
            serviceRepository.save(inquiry);
        }

        // Seed default counters if none exist
        if (counterRepository.count() == 0) {
            var services = serviceRepository.findAll();
            QueueService s1 = services.size() > 0 ? services.get(0) : null;
            QueueService s2 = services.size() > 1 ? services.get(1) : null;
            QueueService s3 = services.size() > 2 ? services.get(2) : null;
            QueueService s4 = services.size() > 3 ? services.get(3) : null;

            Counter c1 = new Counter();
            c1.setName("Counter 01 - Certificates");
            c1.setService(s1);
            c1.setStatus("AVAILABLE");
            counterRepository.save(c1);

            Counter c2 = new Counter();
            c2.setName("Counter 02 - Identification");
            c2.setService(s2);
            c2.setStatus("AVAILABLE");
            counterRepository.save(c2);

            Counter c3 = new Counter();
            c3.setName("Counter 03 - Accounts & Fees");
            c3.setService(s3);
            c3.setStatus("AVAILABLE");
            counterRepository.save(c3);

            Counter c4 = new Counter();
            c4.setName("Counter 04 - Information Desk");
            c4.setService(s4);
            c4.setStatus("AVAILABLE");
            counterRepository.save(c4);
        }

        upgradeOlderData();
    }

    private void addDemoUser(String name, String email, String password, String role) {
        if (userRepository.findByEmailIgnoreCase(email).isPresent()) {
            log.warn("No {} account was added: {} already exists with another role", role, email);
            return;
        }
        User user = new User();
        user.setName(name);
        user.setEmail(email);
        user.setPassword(passwordEncoder.encode(password));
        user.setRole(role);
        userRepository.save(user);
        log.info("Added demo {} account {}. Change its password before real use.", role, email);
    }

    /** Brings a database from an earlier version up to date. Does nothing the second time. */
    private void upgradeOlderData() {
        for (User user : userRepository.findAll()) {
            String password = user.getPassword();
            if (password == null || !password.startsWith("$2")) {
                user.setPassword(passwordEncoder.encode(password == null ? UUID.randomUUID().toString() : password));
                userRepository.save(user);
            }
        }

        for (QueueService service : serviceRepository.findAll()) {
            if (service.getRequiredDocuments() == null) {
                service.setRequiredDocuments(defaultDocuments(service.getName()));
                serviceRepository.save(service);
            }
        }

        int closed = dailyReset.closeOldTickets();
        if (closed > 0) {
            log.info("Closed {} ticket(s) left open from an earlier day", closed);
        }

        for (Ticket ticket : ticketRepository.findAll()) {
            if (ticket.getTrackingCode() == null) {
                ticket.setTrackingCode(UUID.randomUUID().toString().replace("-", "").toUpperCase(Locale.ROOT));
                ticket.setEffectiveAt(ticket.getCreatedAt());
                ticketRepository.save(ticket);
            }
        }
    }

    private static String defaultDocuments(String serviceName) {
        String name = serviceName.toLowerCase(Locale.ROOT);
        if (name.contains("bonafide") || name.contains("certificate")) {
            return "Student ID card\nFee receipt for the current term\nReason for the certificate (loan, passport, bus pass)";
        }
        if (name.contains("id card")) {
            return "Admission or appointment letter\nTwo passport-size photographs\nGovernment photo ID";
        }
        if (name.contains("fee")) {
            return "Student roll number\nFee challan or invoice\nUPI, card or demand draft";
        }
        if (name.contains("admission")) {
            return "10th and 12th marksheets (original and copy)\nTransfer certificate\nEntrance scorecard, if you have one";
        }
        return "";
    }
}
