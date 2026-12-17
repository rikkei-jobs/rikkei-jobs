package com.rikkei.jobs.recruitment.service;

import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.CandidateInvitationDto;
import java.util.List;

/** Candidate-side job invitation listing and decline service contract (DN-03). */
public interface CandidateInvitationService {

    List<CandidateInvitationDto> listMyInvitations(UserPrincipal principal);

    CandidateInvitationDto declineInvitation(UserPrincipal principal, Long invitationId);
}
