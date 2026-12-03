package com.rikkei.jobs.recruitment.service;

import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.CreateOfferRequest;
import com.rikkei.jobs.recruitment.dto.DeclineOfferRequest;
import com.rikkei.jobs.recruitment.dto.EmploymentRecordResponse;
import com.rikkei.jobs.recruitment.dto.OfferResponse;
import java.util.List;

/** Service contract for UT-07 Offer management, candidate response, expiry, and onboarding. */
public interface OfferService {

    OfferResponse sendOffer(
            Long applicationId, UserPrincipal principal, CreateOfferRequest request);

    List<OfferResponse> getMyOffers(Long candidateUserId);

    OfferResponse getMyOfferDetail(Long offerId, Long candidateUserId);

    OfferResponse acceptMyOffer(Long offerId, Long candidateUserId);

    OfferResponse declineMyOffer(Long offerId, Long candidateUserId, DeclineOfferRequest request);

    OfferResponse confirmOnboard(Long applicationId, UserPrincipal principal);

    List<EmploymentRecordResponse> getMyEmploymentRecords(Long candidateUserId);

    int expireOverdueOffers();
}
