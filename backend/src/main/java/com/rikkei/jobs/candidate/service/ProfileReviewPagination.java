package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.common.exception.ValidationException;
import org.springframework.data.core.TypedPropertyPath;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

/** Bounded, deterministic 1-based pagination for HS-05 lists. */
final class ProfileReviewPagination {

    private ProfileReviewPagination() {}

    static <T> PageRequest request(
            int page,
            int size,
            String sort,
            String field,
            TypedPropertyPath<T, ?> primary,
            TypedPropertyPath<T, ?> tieBreaker) {
        if (page < 1 || size < 1 || size > 100) {
            throw new ValidationException(
                    "Tham số phân trang không hợp lệ (page >= 1, 1 <= size <= 100)");
        }
        String[] parts = sort == null ? new String[0] : sort.split(",", -1);
        if (parts.length != 2
                || !field.equals(parts[0])
                || !("asc".equalsIgnoreCase(parts[1]) || "desc".equalsIgnoreCase(parts[1]))) {
            throw new ValidationException("Tham số sắp xếp không hợp lệ");
        }
        Sort.Direction direction = Sort.Direction.fromString(parts[1]);
        return PageRequest.of(page - 1, size, Sort.by(direction, primary, tieBreaker));
    }
}
