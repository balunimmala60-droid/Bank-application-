export interface BlueprintFile {
  id: string;
  filename: string;
  language: string;
  layer: string;
  description: string;
  content: string;
}

export const JAVA_SQL_BLUEPRINTS: BlueprintFile[] = [
  {
    id: 'schema-sql',
    filename: 'schema.sql',
    language: 'SQL (PostgreSQL)',
    layer: 'Database DDL',
    description:
      'Normalized relational schema mirroring the live PostgreSQL tables with BIGINT cent precision, foreign keys, uniqueness constraints, and indexing.',
    content: `-- Meridian Commercial Banking — PostgreSQL Schema DDL
-- Monetary amounts are stored as BIGINT cents to eliminate floating-point drift.

CREATE TABLE users (
    id            SERIAL PRIMARY KEY,
    uid           TEXT NOT NULL UNIQUE,
    email         TEXT NOT NULL,
    display_name  TEXT NOT NULL DEFAULT 'Treasury Officer',
    role          TEXT NOT NULL DEFAULT 'Treasury Admin',
    created_at    TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE bank_accounts (
    id                 SERIAL PRIMARY KEY,
    user_id            INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    account_number     TEXT NOT NULL UNIQUE,
    routing_number     TEXT NOT NULL DEFAULT '021000021',
    iban               TEXT NOT NULL,
    account_name       TEXT NOT NULL,
    account_type       TEXT NOT NULL CHECK (account_type IN ('Checking', 'Treasury Savings', 'Escrow', 'Payroll')),
    currency           TEXT NOT NULL DEFAULT 'USD' CHECK (currency IN ('USD', 'EUR', 'GBP')),
    balance_cents      BIGINT NOT NULL DEFAULT 0 CHECK (balance_cents >= 0),
    daily_limit_cents  BIGINT NOT NULL DEFAULT 25000000 CHECK (daily_limit_cents > 0),
    status             TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Frozen', 'Closed')),
    created_at         TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE transactions (
    id                   SERIAL PRIMARY KEY,
    reference_id         TEXT NOT NULL UNIQUE,
    account_id           INTEGER NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
    counterparty_name    TEXT NOT NULL,
    counterparty_account TEXT NOT NULL,
    tx_type              TEXT NOT NULL,
    direction            TEXT NOT NULL CHECK (direction IN ('IN', 'OUT')),
    amount_cents         BIGINT NOT NULL CHECK (amount_cents > 0),
    balance_after_cents  BIGINT NOT NULL,
    category             TEXT NOT NULL DEFAULT 'Operations',
    status               TEXT NOT NULL DEFAULT 'Settled' CHECK (status IN ('Settled', 'Pending', 'Failed')),
    description          TEXT NOT NULL,
    created_at           TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE beneficiaries (
    id              SERIAL PRIMARY KEY,
    user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name            TEXT NOT NULL,
    bank_name       TEXT NOT NULL,
    account_number  TEXT NOT NULL,
    routing_code    TEXT NOT NULL,
    country         TEXT NOT NULL DEFAULT 'United States',
    currency        TEXT NOT NULL DEFAULT 'USD',
    created_at      TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE corporate_cards (
    id                   SERIAL PRIMARY KEY,
    user_id              INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    account_id           INTEGER NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
    card_holder          TEXT NOT NULL,
    department           TEXT NOT NULL DEFAULT 'Corporate Treasury',
    last_four            TEXT NOT NULL,
    network              TEXT NOT NULL DEFAULT 'Visa Commercial',
    monthly_limit_cents  BIGINT NOT NULL DEFAULT 5000000,
    spent_cents          BIGINT NOT NULL DEFAULT 0,
    expiry               TEXT NOT NULL,
    status               TEXT NOT NULL DEFAULT 'Active',
    created_at           TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE loan_facilities (
    id                    SERIAL PRIMARY KEY,
    user_id               INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    facility_code         TEXT NOT NULL UNIQUE,
    facility_name         TEXT NOT NULL,
    principal_cents       BIGINT NOT NULL CHECK (principal_cents > 0),
    outstanding_cents     BIGINT NOT NULL CHECK (outstanding_cents >= 0),
    interest_rate_bps     INTEGER NOT NULL CHECK (interest_rate_bps >= 0),
    term_months           INTEGER NOT NULL CHECK (term_months > 0),
    monthly_payment_cents BIGINT NOT NULL,
    next_payment_date     TEXT NOT NULL,
    status                TEXT NOT NULL DEFAULT 'Active',
    created_at            TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE audit_logs (
    id          SERIAL PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action      TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id   TEXT NOT NULL,
    details     TEXT NOT NULL,
    created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_bank_accounts_user_id ON bank_accounts(user_id);
CREATE INDEX idx_transactions_account_created ON transactions(account_id, created_at DESC);
CREATE INDEX idx_audit_logs_user_created ON audit_logs(user_id, created_at DESC);`,
  },
  {
    id: 'bank-account-java',
    filename: 'BankAccount.java',
    language: 'Java 21',
    layer: 'JPA Entity',
    description:
      'Spring Data JPA entity mapping commercial bank accounts with exact long-cent storage and BigDecimal conversion helpers.',
    content: `package com.meridian.banking.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;

@Entity
@Table(name = "bank_accounts")
public class BankAccount {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "account_number", nullable = false, unique = true)
    private String accountNumber;

    @Column(name = "routing_number", nullable = false)
    private String routingNumber = "021000021";

    @Column(name = "iban", nullable = false)
    private String iban;

    @Column(name = "account_name", nullable = false)
    private String accountName;

    @Column(name = "account_type", nullable = false)
    private String accountType;

    @Column(name = "currency", nullable = false, length = 3)
    private String currency = "USD";

    @Column(name = "balance_cents", nullable = false)
    private long balanceCents;

    @Column(name = "daily_limit_cents", nullable = false)
    private long dailyLimitCents;

    @Column(name = "status", nullable = false)
    private String status = "Active";

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    public BigDecimal getBalanceDecimal() {
        return BigDecimal.valueOf(balanceCents).divide(BigDecimal.valueOf(100), 2, RoundingMode.UNNECESSARY);
    }

    public boolean isActive() {
        return "Active".equals(this.status);
    }

    public void debit(long amountCents) {
        if (!isActive()) {
            throw new IllegalStateException("Cannot debit a frozen or closed account.");
        }
        if (amountCents <= 0) {
            throw new IllegalArgumentException("Debit amount must be strictly positive.");
        }
        if (this.balanceCents < amountCents) {
            throw new IllegalStateException("Insufficient funds for debit.");
        }
        this.balanceCents -= amountCents;
    }

    public void credit(long amountCents) {
        if (!isActive()) {
            throw new IllegalStateException("Cannot credit a frozen or closed account.");
        }
        if (amountCents <= 0) {
            throw new IllegalArgumentException("Credit amount must be strictly positive.");
        }
        this.balanceCents += amountCents;
    }

    public Long getId() { return id; }
    public Long getUserId() { return userId; }
    public String getAccountNumber() { return accountNumber; }
    public String getRoutingNumber() { return routingNumber; }
    public String getIban() { return iban; }
    public String getAccountName() { return accountName; }
    public String getAccountType() { return accountType; }
    public String getCurrency() { return currency; }
    public long getBalanceCents() { return balanceCents; }
    public long getDailyLimitCents() { return dailyLimitCents; }
    public String getStatus() { return status; }
    public Instant getCreatedAt() { return createdAt; }
}`,
  },
  {
    id: 'jdbc-repo-java',
    filename: 'TransactionRepository.java',
    language: 'Java 21 · JDBC',
    layer: 'SQL Data Access',
    description:
      'Pure parameterized JDBC repository using PreparedStatement and explicit row locking (SELECT ... FOR UPDATE) to prevent SQL injection and double-spending.',
    content: `package com.meridian.banking.repository;

import org.springframework.stereotype.Repository;
import javax.sql.DataSource;
import java.sql.*;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Repository
public class TransactionRepository {

    private final DataSource dataSource;

    public TransactionRepository(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    public Optional<Long> lockAccountBalance(Connection conn, long accountId, long userId) throws SQLException {
        final String sql = """
            SELECT balance_cents
            FROM bank_accounts
            WHERE id = ? AND user_id = ? AND status = 'Active'
            FOR UPDATE
            """;

        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setLong(1, accountId);
            ps.setLong(2, userId);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next() ? Optional.of(rs.getLong("balance_cents")) : Optional.empty();
            }
        }
    }

    public int updateBalance(Connection conn, long accountId, long newBalanceCents) throws SQLException {
        final String sql = "UPDATE bank_accounts SET balance_cents = ? WHERE id = ?";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setLong(1, newBalanceCents);
            ps.setLong(2, accountId);
            return ps.executeUpdate();
        }
    }

    public void insertLedgerEntry(
            Connection conn,
            String referenceId,
            long accountId,
            String counterpartyName,
            String counterpartyAccount,
            String txType,
            String direction,
            long amountCents,
            long balanceAfterCents,
            String category,
            String description
    ) throws SQLException {
        final String sql = """
            INSERT INTO transactions (
                reference_id, account_id, counterparty_name, counterparty_account,
                tx_type, direction, amount_cents, balance_after_cents,
                category, status, description
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Settled', ?)
            """;

        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, referenceId);
            ps.setLong(2, accountId);
            ps.setString(3, counterpartyName);
            ps.setString(4, counterpartyAccount);
            ps.setString(5, txType);
            ps.setString(6, direction);
            ps.setLong(7, amountCents);
            ps.setLong(8, balanceAfterCents);
            ps.setString(9, category);
            ps.setString(10, description);
            ps.executeUpdate();
        }
    }

    public List<String> findRecentReferences(long accountId, int limit) throws SQLException {
        final String sql = """
            SELECT reference_id
            FROM transactions
            WHERE account_id = ?
            ORDER BY created_at DESC, id DESC
            LIMIT ?
            """;

        List<String> refs = new ArrayList<>();
        try (Connection conn = dataSource.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setLong(1, accountId);
            ps.setInt(2, Math.min(limit, 200));
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    refs.add(rs.getString("reference_id"));
                }
            }
        }
        return refs;
    }
}`,
  },
  {
    id: 'transfer-service-java',
    filename: 'TransferService.java',
    language: 'Java 21 · Spring',
    layer: 'Transactional Service',
    description:
      'Deadlock-free internal transfer engine ordering account locks deterministically inside an atomic JDBC transaction.',
    content: `package com.meridian.banking.service;

import com.meridian.banking.repository.TransactionRepository;
import org.springframework.stereotype.Service;
import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.UUID;

@Service
public class TransferService {

    private final DataSource dataSource;
    private final TransactionRepository txRepo;

    public TransferService(DataSource dataSource, TransactionRepository txRepo) {
        this.dataSource = dataSource;
        this.txRepo = txRepo;
    }

    public String executeInternalTransfer(
            long userId,
            long sourceAccountId,
            long destinationAccountId,
            long amountCents,
            String category,
            String description
    ) throws SQLException {
        if (sourceAccountId == destinationAccountId) {
            throw new IllegalArgumentException("Source and destination accounts must differ.");
        }
        if (amountCents <= 0) {
            throw new IllegalArgumentException("Transfer amount must be positive.");
        }

        // Acquire row locks in ascending ID order to eliminate circular deadlocks.
        long firstId = Math.min(sourceAccountId, destinationAccountId);
        long secondId = Math.max(sourceAccountId, destinationAccountId);

        try (Connection conn = dataSource.getConnection()) {
            conn.setAutoCommit(false);
            conn.setTransactionIsolation(Connection.TRANSACTION_READ_COMMITTED);

            try {
                long firstBalance = txRepo.lockAccountBalance(conn, firstId, userId)
                        .orElseThrow(() -> new IllegalStateException("Account unavailable: " + firstId));
                long secondBalance = txRepo.lockAccountBalance(conn, secondId, userId)
                        .orElseThrow(() -> new IllegalStateException("Account unavailable: " + secondId));

                long sourceBalance = (sourceAccountId == firstId) ? firstBalance : secondBalance;
                long destBalance = (destinationAccountId == firstId) ? firstBalance : secondBalance;

                if (sourceBalance < amountCents) {
                    throw new IllegalStateException("Insufficient available balance.");
                }

                long newSourceBal = sourceBalance - amountCents;
                long newDestBal = destBalance + amountCents;

                txRepo.updateBalance(conn, sourceAccountId, newSourceBal);
                txRepo.updateBalance(conn, destinationAccountId, newDestBal);

                String baseRef = "INT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();

                txRepo.insertLedgerEntry(conn, baseRef + "-DR", sourceAccountId,
                        "Internal Account #" + destinationAccountId, String.valueOf(destinationAccountId),
                        "Internal Transfer", "OUT", amountCents, newSourceBal, category, description);

                txRepo.insertLedgerEntry(conn, baseRef + "-CR", destinationAccountId,
                        "Internal Account #" + sourceAccountId, String.valueOf(sourceAccountId),
                        "Internal Transfer", "IN", amountCents, newDestBal, category, description);

                conn.commit();
                return baseRef;
            } catch (Exception ex) {
                conn.rollback();
                throw ex;
            } finally {
                conn.setAutoCommit(true);
            }
        }
    }
}`,
  },
  {
    id: 'controller-java',
    filename: 'BankController.java',
    language: 'Java 21 · Spring Web',
    layer: 'REST Controller',
    description:
      'Authenticated REST controller validating transfer payloads with Jakarta Validation and deriving caller identity strictly from the verified JWT.',
    content: `package com.meridian.banking.api;

import com.meridian.banking.service.TransferService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.sql.SQLException;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/transfers")
public class BankController {

    private final TransferService transferService;

    public BankController(TransferService transferService) {
        this.transferService = transferService;
    }

    public record InternalTransferRequest(
            @NotNull @Positive Long fromAccountId,
            @NotNull @Positive Long toAccountId,
            @NotNull @Min(100) @Max(50_000_000_000L) Long amountCents,
            @NotBlank @Size(max = 40) String category,
            @NotBlank @Size(max = 180) String description
    ) {}

    @PostMapping("/internal")
    public ResponseEntity<Map<String, String>> createInternalTransfer(
            @AuthenticationPrincipal Jwt principal,
            @Valid @RequestBody InternalTransferRequest req
    ) throws SQLException {
        Long userId = Long.valueOf(principal.getClaimAsString("internal_user_id"));

        String ref = transferService.executeInternalTransfer(
                userId,
                req.fromAccountId(),
                req.toAccountId(),
                req.amountCents(),
                req.category().trim(),
                req.description().trim()
        );

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "referenceId", ref,
                "status", "Settled"
        ));
    }
}`,
  },
  {
    id: 'pom-xml',
    filename: 'pom.xml',
    language: 'Maven XML',
    layer: 'Build Config',
    description:
      'Maven build descriptor pulling Spring Boot 3.4, HikariCP connection pooling, PostgreSQL JDBC Driver, and OAuth2 Resource Server JWT verification.',
    content: `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0
         https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>

    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>3.4.2</version>
    </parent>

    <groupId>com.meridian</groupId>
    <artifactId>meridian-core-banking</artifactId>
    <version>1.0.0</version>
    <name>Meridian Core Banking Service</name>

    <properties>
        <java.version>21</java.version>
    </properties>

    <dependencies>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-web</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-data-jpa</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-validation</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-oauth2-resource-server</artifactId>
        </dependency>
        <dependency>
            <groupId>org.postgresql</groupId>
            <artifactId>postgresql</artifactId>
            <scope>runtime</scope>
        </dependency>
        <dependency>
            <groupId>org.flywaydb</groupId>
            <artifactId>flyway-database-postgresql</artifactId>
        </dependency>
    </dependencies>
</project>`,
  },
];
