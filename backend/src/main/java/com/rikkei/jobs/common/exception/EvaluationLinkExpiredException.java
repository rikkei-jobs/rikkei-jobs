package com.rikkei.jobs.common.exception;

import org.springframework.http.HttpStatus;

public class EvaluationLinkExpiredException extends ApiException {

    private static final long serialVersionUID = 1L;

    public EvaluationLinkExpiredException() {
        super(
                "EVALUATION_LINK_EXPIRED",
                "Link đánh giá đã hết hạn. Vui lòng liên hệ cán bộ phụ trách để được cấp link mới.",
                HttpStatus.GONE);
    }
}
