package com.rikkei.jobs.identity.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.identity.dto.*;
import com.rikkei.jobs.identity.model.Role;
import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.model.UserStatus;
import com.rikkei.jobs.identity.repository.RoleRepository;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import com.rikkei.jobs.identity.service.impl.IdentityPublicServiceImpl;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;

@ExtendWith(MockitoExtension.class)
@DisplayName("IdentityPublicServiceImpl Unit Tests (HR Provisioning, Password Policy & Masking)")
class IdentityPublicServiceImplTest {

    private static final Pattern PASSWORD_POLICY_PATTERN =
            Pattern.compile("^(?=.*[A-Za-z])(?=.*\\d)\\S{8,128}$");

    @Mock private UserRepository userRepository;
    @Mock private RoleRepository roleRepository;
    @Mock private MailService mailService;
    @Mock private PlatformTransactionManager transactionManager;
    @Mock private JwtService jwtService;

    private PasswordEncoder passwordEncoder;
    private Clock fixedClock;
    private IdentityPublicServiceImpl service;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder(4);
        fixedClock = Clock.fixed(Instant.parse("2026-11-17T08:00:00Z"), ZoneOffset.UTC);
        service =
                new IdentityPublicServiceImpl(
                        userRepository,
                        roleRepository,
                        passwordEncoder,
                        mailService,
                        transactionManager,
                        fixedClock,
                        jwtService);
    }

    private void stubTransactionManager() {
        TransactionStatus status = new SimpleTransactionStatus();
        when(transactionManager.getTransaction(any(TransactionDefinition.class)))
                .thenReturn(status);
    }

    @Test
    @DisplayName(
            "createHrAccount trims email, checks case-insensitive uniqueness, and throws 409 on duplicate")
    void shouldRejectTrimmedCaseInsensitiveDuplicateEmail() {
        stubTransactionManager();
        when(userRepository.existsByEmailIgnoreCase("hr1@rikkeijobs.test")).thenReturn(true);

        assertThrows(
                ConflictException.class,
                () ->
                        service.createHrAccount(
                                new CreateHrUserCommand(
                                        1L, "  HR1@RIKKEIJOBS.TEST  ", "Nguyễn Văn A")));
    }

    @Test
    @DisplayName(
            "createHrAccount rejects ISO control, NBSP/ZWS/format chars, homoglyph emails, and length > 100 BEFORE opening REQUIRES_NEW TX")
    void shouldRejectControlCharactersBeforeTrimming() {
        String[] badEmails = {
            "hr@rikkeijobs.test\r\n",
            "orphan\u00A0x@rikkeijobs.test",
            "zws\u200Bx@rikkeijobs.test",
            "zwj\u200Dx@rikkeijobs.test",
            "bom\uFEFFx@rikkeijobs.test",
            "del\u007Fx@rikkeijobs.test",
            "\u0430dmin@rikkeijobs.test",
            "inner space@rikkeijobs.test",
            "a".repeat(86) + "@rikkeijobs.vn" + "x".repeat(2) // 102 chars
        };
        for (String badEmail : badEmails) {
            assertThrows(
                    ValidationException.class,
                    () ->
                            service.createHrAccount(
                                    new CreateHrUserCommand(1L, badEmail, "Nguyễn Văn A")),
                    "Expected ValidationException for email: " + badEmail);
        }

        String[] badNames = {
            "Nguyễn\nVăn A", "Bad\u007FName", "Zws\u200BName", "Nbsp\u00A0Name", "A".repeat(101)
        };
        for (String badName : badNames) {
            assertThrows(
                    ValidationException.class,
                    () ->
                            service.createHrAccount(
                                    new CreateHrUserCommand(1L, "hr@rikkeijobs.test", badName)),
                    "Expected ValidationException for fullName");
        }

        verify(transactionManager, never()).getTransaction(any(TransactionDefinition.class));
        verify(userRepository, never()).saveAndFlush(any(User.class));
    }

    @Test
    @DisplayName(
            "createHrAccount maps DataIntegrityViolationException from concurrent insert to ConflictException")
    void shouldMapDataIntegrityViolationToConflict() {
        stubTransactionManager();
        Role hrRole = new Role(Role.HR, "HR role");
        hrRole.setId(2);
        when(userRepository.existsByEmailIgnoreCase("race@rikkeijobs.test")).thenReturn(false);
        when(roleRepository.findByName(Role.HR)).thenReturn(Optional.of(hrRole));
        when(userRepository.saveAndFlush(any(User.class)))
                .thenThrow(new DataIntegrityViolationException("uq_users_email"));

        assertThrows(
                ConflictException.class,
                () ->
                        service.createHrAccount(
                                new CreateHrUserCommand(
                                        1L, "race@rikkeijobs.test", "Nguyễn Văn Race")));
    }

    @Test
    @DisplayName(
            "createHrAccount generates unique SecureRandom policy-compliant temp passwords and BCrypt hashes")
    void shouldGenerateUniqueSecureRandomPasswordsAndPersistBcryptHash() {
        stubTransactionManager();
        Role hrRole = new Role(Role.HR, "HR role");
        hrRole.setId(2);
        when(userRepository.existsByEmailIgnoreCase(any())).thenReturn(false);
        when(roleRepository.findByName(Role.HR)).thenReturn(Optional.of(hrRole));
        when(userRepository.saveAndFlush(any(User.class)))
                .thenAnswer(
                        inv -> {
                            User u = inv.getArgument(0);
                            u.setId(50L);
                            return u;
                        });

        CreatedHrUserResult first =
                service.createHrAccount(
                        new CreateHrUserCommand(
                                12L, "  First.HR@Company.VN  ", "  Trần Thị Lan  "));
        CreatedHrUserResult second =
                service.createHrAccount(
                        new CreateHrUserCommand(12L, "second.hr@company.vn", "Lê Văn Bình"));

        assertEquals("first.hr@company.vn", first.email());
        assertEquals("Trần Thị Lan", first.fullName());
        assertEquals(12L, first.companyId());
        assertTrue(PASSWORD_POLICY_PATTERN.matcher(first.rawTemporaryPassword()).matches());
        assertTrue(PASSWORD_POLICY_PATTERN.matcher(second.rawTemporaryPassword()).matches());
        assertNotEquals(first.rawTemporaryPassword(), second.rawTemporaryPassword());

        ArgumentCaptor<User> userCaptor = ArgumentCaptor.forClass(User.class);
        verify(userRepository, org.mockito.Mockito.times(2)).saveAndFlush(userCaptor.capture());
        User savedFirst = userCaptor.getAllValues().get(0);
        assertTrue(savedFirst.isMustChangePassword());
        assertEquals(12L, savedFirst.getCompanyId());
        assertEquals(Role.HR, savedFirst.getRole().getName());
        assertNotEquals(first.rawTemporaryPassword(), savedFirst.getPasswordHash());
        assertTrue(
                passwordEncoder.matches(
                        first.rawTemporaryPassword(), savedFirst.getPasswordHash()));
    }

    @Test
    @DisplayName(
            "Command and Result DTO toString() implementations mask email, fullName, and temp password")
    void shouldMaskSensitiveFieldsInToString() {
        CreateHrUserCommand cmd =
                new CreateHrUserCommand(1L, "secret@rikkeijobs.test", "Nhân Sự Bí Mật");
        assertFalse(cmd.toString().contains("secret@rikkeijobs.test"));
        assertFalse(cmd.toString().contains("Nhân Sự Bí Mật"));
        assertTrue(cmd.toString().contains("***"));

        CreatedHrUserResult res =
                new CreatedHrUserResult(
                        10L,
                        1L,
                        "secret@rikkeijobs.test",
                        "Nhân Sự Bí Mật",
                        "SampleTemp99AA",
                        OffsetDateTime.now(fixedClock));
        assertFalse(res.toString().contains("secret@rikkeijobs.test"));
        assertFalse(res.toString().contains("Nhân Sự Bí Mật"));
        assertFalse(res.toString().contains("SampleTemp99AA"));
        assertTrue(res.toString().contains("***"));

        SendHrOnboardingEmailCommand mailCmd =
                new SendHrOnboardingEmailCommand(
                        "secret@rikkeijobs.test",
                        "Nhân Sự Bí Mật",
                        "Công ty ABC",
                        "SampleTemp99AA");
        assertFalse(mailCmd.toString().contains("secret@rikkeijobs.test"));
        assertFalse(mailCmd.toString().contains("Nhân Sự Bí Mật"));
        assertFalse(mailCmd.toString().contains("SampleTemp99AA"));
        assertTrue(mailCmd.toString().contains("***"));
    }

    @Test
    @DisplayName(
            "findActiveHrRecipientsByCompanyId returns empty for invalid ID and maps active HRs with masked toString")
    void shouldFindActiveHrRecipientsByCompanyIdAndMaskToString() {
        assertTrue(service.findActiveHrRecipientsByCompanyId(null).isEmpty());
        assertTrue(service.findActiveHrRecipientsByCompanyId(0L).isEmpty());
        verify(userRepository, never()).findByCompanyIdAndRoleNameAndStatus(any(), any(), any());

        Role hrRole = new Role(Role.HR, "HR role");
        User hr = new User("hr2@rikkeijobs.test", "hash", "Nguyễn HR", null, hrRole, 2L);
        hr.setId(5L);
        hr.setStatus(UserStatus.ACTIVE);
        when(userRepository.findByCompanyIdAndRoleNameAndStatus(2L, Role.HR, UserStatus.ACTIVE))
                .thenReturn(List.of(hr));

        List<HrRecipientDto> recipients = service.findActiveHrRecipientsByCompanyId(2L);
        assertEquals(1, recipients.size());
        HrRecipientDto dto = recipients.get(0);
        assertEquals(5L, dto.userId());
        assertEquals("hr2@rikkeijobs.test", dto.email());
        assertEquals("Nguyễn HR", dto.fullName());
        assertFalse(dto.toString().contains("hr2@rikkeijobs.test"));
        assertFalse(dto.toString().contains("Nguyễn HR"));
        assertTrue(dto.toString().contains("***"));
    }

    @Test
    @DisplayName("findCandidateIdByLmsUserId returns candidate user id only for CANDIDATE role")
    void shouldFindCandidateIdByLmsUserId() {
        assertTrue(service.findCandidateIdByLmsUserId(null).isEmpty());
        assertTrue(service.findCandidateIdByLmsUserId("   ").isEmpty());

        Role candidateRole = new Role(Role.CANDIDATE, "Candidate role");
        User candidate =
                new User("cand@rikkeijobs.test", "hash", "Ứng viên", null, candidateRole, null);
        candidate.setId(42L);
        when(userRepository.findByLmsUserId("lms-42")).thenReturn(Optional.of(candidate));
        assertEquals(Optional.of(42L), service.findCandidateIdByLmsUserId("  lms-42  "));

        Role hrRole = new Role(Role.HR, "HR role");
        User hr = new User("hr@rikkeijobs.test", "hash", "HR", null, hrRole, 1L);
        hr.setId(43L);
        when(userRepository.findByLmsUserId("lms-hr")).thenReturn(Optional.of(hr));
        assertTrue(service.findCandidateIdByLmsUserId("lms-hr").isEmpty());
    }

    @Test
    @DisplayName(
            "createOrFindMentorSession rejects null, blank, control chars, non-ASCII, and length > 100 emails")
    void shouldRejectInvalidMentorEmailsBeforeTx() {
        String[] badEmails = {
            null,
            "   ",
            "mentor@rikkei.edu.vn\n",
            "mentor\u200B@rikkei.edu.vn",
            "mentor\u00A0@rikkei.edu.vn",
            "\u0430dmin@rikkei.edu.vn",
            "a".repeat(88) + "@rikkei.edu.vn"
        };
        for (String bad : badEmails) {
            assertThrows(
                    ValidationException.class,
                    () -> service.createOrFindMentorSession(bad),
                    "Expected ValidationException for email: " + bad);
        }
        verify(transactionManager, never()).getTransaction(any(TransactionDefinition.class));
        verify(userRepository, never()).saveAndFlush(any(User.class));
    }

    @Test
    @DisplayName(
            "createOrFindMentorSession provisions new MENTOR user in REQUIRES_NEW TX and issues JWT")
    void shouldProvisionNewMentorAndIssueJwt() {
        stubTransactionManager();
        Role mentorRole = new Role(Role.MENTOR, "Mentor role");
        mentorRole.setId(5);
        when(userRepository.findByEmailIgnoreCaseWithRole("new.mentor_1@rikkei.edu.vn"))
                .thenReturn(Optional.empty());
        when(roleRepository.findByName(Role.MENTOR)).thenReturn(Optional.of(mentorRole));
        when(userRepository.saveAndFlush(any(User.class)))
                .thenAnswer(
                        inv -> {
                            User u = inv.getArgument(0);
                            u.setId(99L);
                            return u;
                        });
        when(jwtService.generateToken(any(User.class))).thenReturn("jwt-mentor-99");

        MentorLinkSessionDto session =
                service.createOrFindMentorSession("  New.Mentor_1@Rikkei.Edu.VN ");

        assertEquals("jwt-mentor-99", session.accessToken());
        assertEquals(99L, session.userId());
        assertEquals("new.mentor_1@rikkei.edu.vn", session.email());
        assertEquals("new mentor 1", session.fullName());
        assertEquals(Role.MENTOR, session.role());
        assertEquals("ACTIVE", session.status());
        assertFalse(session.mustChangePassword());
    }

    @Test
    @DisplayName(
            "createOrFindMentorSession throws ConflictException (409) if email belongs to non-MENTOR")
    void shouldThrowConflictWhenExistingUserIsNotMentor() {
        Role candidateRole = new Role(Role.CANDIDATE, "Candidate role");
        User candidate = new User("cand@rikkei.edu.vn", "hash", "Cand", null, candidateRole, null);
        candidate.setId(10L);
        candidate.setStatus(UserStatus.ACTIVE);
        when(userRepository.findByEmailIgnoreCaseWithRole("cand@rikkei.edu.vn"))
                .thenReturn(Optional.of(candidate));

        assertThrows(
                ConflictException.class,
                () -> service.createOrFindMentorSession("cand@rikkei.edu.vn"));
        verify(jwtService, never()).generateToken(any());
    }

    @Test
    @DisplayName(
            "createOrFindMentorSession throws AccessDeniedException (403) if mentor is locked or inactive")
    void shouldThrowAccessDeniedWhenMentorLockedOrInactive() {
        Role mentorRole = new Role(Role.MENTOR, "Mentor role");
        User lockedMentor =
                new User("locked@rikkei.edu.vn", "hash", "Locked Mentor", null, mentorRole, null);
        lockedMentor.setId(11L);
        lockedMentor.setStatus(UserStatus.LOCKED);
        when(userRepository.findByEmailIgnoreCaseWithRole("locked@rikkei.edu.vn"))
                .thenReturn(Optional.of(lockedMentor));

        assertThrows(
                AccessDeniedException.class,
                () -> service.createOrFindMentorSession("locked@rikkei.edu.vn"));

        User timedLockedMentor =
                new User(
                        "timed-locked@rikkei.edu.vn",
                        "hash",
                        "Timed Locked Mentor",
                        null,
                        mentorRole,
                        null);
        timedLockedMentor.setId(12L);
        timedLockedMentor.setStatus(UserStatus.LOCKED);
        timedLockedMentor.setLockedUntil(OffsetDateTime.now(fixedClock).plusMinutes(15));
        when(userRepository.findByEmailIgnoreCaseWithRole("timed-locked@rikkei.edu.vn"))
                .thenReturn(Optional.of(timedLockedMentor));

        assertThrows(
                AccessDeniedException.class,
                () -> service.createOrFindMentorSession("timed-locked@rikkei.edu.vn"));
    }

    @Test
    @DisplayName(
            "createOrFindMentorSession recovers from concurrent insert via DataIntegrityViolationException lookup")
    void shouldRecoverFromConcurrentMentorInsert() {
        stubTransactionManager();
        Role mentorRole = new Role(Role.MENTOR, "Mentor role");
        User winningMentor =
                new User(
                        "race.mentor@rikkei.edu.vn", "hash", "Race Mentor", null, mentorRole, null);
        winningMentor.setId(77L);
        winningMentor.setStatus(UserStatus.ACTIVE);

        when(userRepository.findByEmailIgnoreCaseWithRole("race.mentor@rikkei.edu.vn"))
                .thenReturn(Optional.empty())
                .thenReturn(Optional.empty())
                .thenReturn(Optional.of(winningMentor));
        when(roleRepository.findByName(Role.MENTOR)).thenReturn(Optional.of(mentorRole));
        when(userRepository.saveAndFlush(any(User.class)))
                .thenThrow(new DataIntegrityViolationException("uq_users_email"));
        when(jwtService.generateToken(winningMentor)).thenReturn("jwt-race-77");

        MentorLinkSessionDto session =
                service.createOrFindMentorSession("race.mentor@rikkei.edu.vn");

        assertEquals("jwt-race-77", session.accessToken());
        assertEquals(77L, session.userId());
        assertEquals(Role.MENTOR, session.role());
    }

    @Test
    @DisplayName("countHrAccountsByCompanyIds and findHrAccountsByCompanyId batch query safely")
    void shouldCountAndListHrAccountsSafely() {
        assertEquals(Map.of(), service.countHrAccountsByCompanyIds(Set.of()));
        assertEquals(List.of(), service.findHrAccountsByCompanyId(0L));

        when(userRepository.countHrAccountsByCompanyIds(Set.of(1L, 2L)))
                .thenReturn(List.of(new Object[] {1L, 2L}, new Object[] {2L, 1L}));
        Map<Long, Long> counts = service.countHrAccountsByCompanyIds(Set.of(1L, 2L));
        assertEquals(2L, counts.get(1L));
        assertEquals(1L, counts.get(2L));

        Role hrRole = new Role(Role.HR, "HR role");
        User hr = new User("hr@test.vn", "hash", "HR A", null, hrRole, 2L);
        hr.setId(5L);
        hr.setStatus(UserStatus.LOCKED);
        hr.lockByAdmin("Nghỉ việc", OffsetDateTime.now(fixedClock));
        when(userRepository.findHrAccountsByCompanyIdOrderByCreatedAtDescIdDesc(2L))
                .thenReturn(List.of(hr));

        List<HrAccountSummaryDto> list = service.findHrAccountsByCompanyId(2L);
        assertEquals(1, list.size());
        assertEquals(5L, list.get(0).id());
        assertEquals("LOCKED", list.get(0).status());
        assertEquals("Nghỉ việc", list.get(0).lockedReason());
    }

    @Test
    @DisplayName(
            "lockHrAccount validates reason, enforces 404 on non-HR/missing, 409 on double lock, and sets audit fields")
    void shouldLockHrAccountWithValidationRoleAndConflictChecks() {
        assertThrows(ValidationException.class, () -> service.lockHrAccount(0L, "Valid"));
        assertThrows(ValidationException.class, () -> service.lockHrAccount(5L, "   "));
        assertThrows(ValidationException.class, () -> service.lockHrAccount(5L, "bad\u0000text"));
        assertThrows(ValidationException.class, () -> service.lockHrAccount(5L, "a".repeat(501)));

        Role adminRole = new Role(Role.ADMIN, "Admin");
        User admin = new User("admin@test.vn", "hash", "Admin", null, adminRole, null);
        admin.setId(9L);
        when(userRepository.findByIdForUpdate(9L)).thenReturn(Optional.of(admin));
        assertThrows(ResourceNotFoundException.class, () -> service.lockHrAccount(9L, "Lý do"));

        Role hrRole = new Role(Role.HR, "HR");
        User hr = new User("hr@test.vn", "hash", "HR", null, hrRole, 2L);
        hr.setId(5L);
        hr.setStatus(UserStatus.ACTIVE);
        when(userRepository.findByIdForUpdate(5L)).thenReturn(Optional.of(hr));
        when(userRepository.saveAndFlush(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        HrAccountSummaryDto locked = service.lockHrAccount(5L, "  Dòng 1\nDòng 2  ");
        assertEquals("LOCKED", locked.status());
        assertEquals("Dòng 1\nDòng 2", locked.lockedReason());
        assertEquals(OffsetDateTime.now(fixedClock), locked.lockedAt());
        assertEquals(null, hr.getLockedUntil());

        assertThrows(ConflictException.class, () -> service.lockHrAccount(5L, "Lần 2"));
    }

    @Test
    @DisplayName(
            "unlockHrAccount enforces 404 on non-HR/missing, 409 on ACTIVE, and clears audit fields")
    void shouldUnlockHrAccountAndClearAuditFields() {
        assertThrows(ValidationException.class, () -> service.unlockHrAccount(0L));

        Role candidateRole = new Role(Role.CANDIDATE, "Candidate");
        User candidate = new User("cand@test.vn", "hash", "Cand", null, candidateRole, null);
        candidate.setId(1L);
        when(userRepository.findByIdForUpdate(1L)).thenReturn(Optional.of(candidate));
        assertThrows(ResourceNotFoundException.class, () -> service.unlockHrAccount(1L));

        Role hrRole = new Role(Role.HR, "HR");
        User hr = new User("hr@test.vn", "hash", "HR", null, hrRole, 2L);
        hr.setId(5L);
        hr.lockByAdmin("Ngừng hợp tác", OffsetDateTime.now(fixedClock));
        hr.setFailedLoginCount(3);
        when(userRepository.findByIdForUpdate(5L)).thenReturn(Optional.of(hr));
        when(userRepository.saveAndFlush(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        HrAccountSummaryDto unlocked = service.unlockHrAccount(5L);
        assertEquals("ACTIVE", unlocked.status());
        assertEquals(null, unlocked.lockedReason());
        assertEquals(null, unlocked.lockedAt());
        assertEquals(0, hr.getFailedLoginCount());

        assertThrows(ConflictException.class, () -> service.unlockHrAccount(5L));
    }
}
