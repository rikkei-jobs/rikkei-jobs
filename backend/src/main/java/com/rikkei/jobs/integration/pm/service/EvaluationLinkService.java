package com.rikkei.jobs.integration.pm.service;

import com.rikkei.jobs.integration.pm.dto.CreateEvaluationLinkRequest;
import com.rikkei.jobs.integration.pm.dto.CreateEvaluationLinkResponse;
import com.rikkei.jobs.integration.pm.dto.ResolveEvaluationLinkResponse;

public interface EvaluationLinkService {

    CreateEvaluationLinkResponse createLink(CreateEvaluationLinkRequest request);

    ResolveEvaluationLinkResponse resolveLink(String token);
}
