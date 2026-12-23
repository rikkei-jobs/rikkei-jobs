package com.rikkei.jobs.identity.service;

import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.identity.dto.CandidateSyncSummaryDto;
import com.rikkei.jobs.identity.dto.CandidateSyncTargetDto;
import com.rikkei.jobs.identity.dto.CreateHrUserCommand;
import com.rikkei.jobs.identity.dto.CreatedHrUserResult;
import com.rikkei.jobs.identity.dto.HrAccountSummaryDto;
import com.rikkei.jobs.identity.dto.HrRecipientDto;
import com.rikkei.jobs.identity.dto.MentorLinkSessionDto;
import com.rikkei.jobs.identity.dto.SendHrOnboardingEmailCommand;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Public service interface for identity module, exposed to other modules according to Rule 14
 * boundaries.
 */
public interface IdentityPublicService {

    Map<Long, UserSummaryDto> getUsersByIds(Set<Long> userIds);

    UserSummaryDto getUserById(Long userId);

    boolean existsById(Long userId);

    Optional<String> findLmsUserIdByUserId(Long userId);

    boolean isCandidate(Long userId);

    boolean isMentor(Long userId);

    CreatedHrUserResult createHrAccount(CreateHrUserCommand command);

    void sendHrOnboardingEmail(SendHrOnboardingEmailCommand command);

    List<HrRecipientDto> findActiveHrRecipientsByCompanyId(Long companyId);

    Optional<CandidateSyncTargetDto> findCandidateSyncTargetByUserId(Long userId);

    PageResponse<CandidateSyncTargetDto> findActiveSyncCandidates(int page, int size);

    PageResponse<CandidateSyncSummaryDto> searchCandidatesForSync(String q, int page, int size);

    Optional<Long> findCandidateIdByLmsUserId(String lmsUserId);

    MentorLinkSessionDto createOrFindMentorSession(String email);

    Map<Long, Long> countHrAccountsByCompanyIds(Set<Long> companyIds);

    List<HrAccountSummaryDto> findHrAccountsByCompanyId(Long companyId);

    HrAccountSummaryDto lockHrAccount(Long userId, String reason);

    HrAccountSummaryDto unlockHrAccount(Long userId);

    Set<Long> getActiveCandidateIds(Collection<Long> userIds);

    Optional<UserSummaryDto> findActiveUserSummary(Long userId);
}
