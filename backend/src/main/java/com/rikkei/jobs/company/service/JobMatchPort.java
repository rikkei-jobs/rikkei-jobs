package com.rikkei.jobs.company.service;

import com.rikkei.jobs.company.dto.JobMatchBreakdownDto;

/**
 * Match score of a candidate against a job (DN-06), owned by the recruitment module. The company
 * module declares the contract so that it does not depend on recruitment.
 */
public interface JobMatchPort {

    JobMatchBreakdownDto match(Long jobId, Long candidateId);
}
