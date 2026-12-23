package com.rikkei.jobs.company.service;

import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.PublicJobDetailDto;
import com.rikkei.jobs.company.dto.PublicJobFilter;
import com.rikkei.jobs.company.dto.PublicJobSummaryDto;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/**
 * Job listing and detail as seen by one viewer (DN-04). Deliberately not transactional: computing a
 * match score writes its cache in its own transaction, which must not join a read-only one.
 */
@Service
public class JobListingService {

    private static final int MAX_SIZE = 50;

    private final PublicJobService publicJobService;
    private final JobMatchPort jobMatchPort;
    private final JobViewRecorder jobViewRecorder;

    public JobListingService(
            PublicJobService publicJobService,
            JobMatchPort jobMatchPort,
            JobViewRecorder jobViewRecorder) {
        this.publicJobService = publicJobService;
        this.jobMatchPort = jobMatchPort;
        this.jobViewRecorder = jobViewRecorder;
    }

    /** candidateId is null for guests and non-candidates, for whom "match" means "newest". */
    public PageResponse<PublicJobSummaryDto> search(
            PublicJobFilter filter, String sort, int page, int size, Long candidateId) {
        boolean byMatch =
                PublicJobSearchNormalizer.SORT_MATCH.equals(
                        PublicJobSearchNormalizer.normalizeSort(sort));
        if (byMatch && candidateId != null) {
            return searchByMatch(filter, page, size, candidateId);
        }
        PageResponse<PublicJobSummaryDto> result =
                publicJobService.searchJobs(
                        filter, byMatch ? PublicJobSearchNormalizer.SORT_NEWEST : sort, page, size);
        if (candidateId == null) {
            return result;
        }
        List<PublicJobSummaryDto> scored =
                result.items().stream()
                        .map(
                                item ->
                                        item.withMatchScore(
                                                jobMatchPort.match(item.id(), candidateId).score()))
                        .toList();
        return new PageResponse<>(
                scored, result.page(), result.size(), result.totalItems(), result.totalPages());
    }

    public PublicJobDetailDto detail(Long jobId, Long viewerUserId, Long candidateId) {
        PublicJobDetailDto detail = publicJobService.getJobDetail(jobId);
        jobViewRecorder.record(jobId, viewerUserId);
        return candidateId == null
                ? detail
                : detail.withMatch(jobMatchPort.match(jobId, candidateId));
    }

    private PageResponse<PublicJobSummaryDto> searchByMatch(
            PublicJobFilter filter, int page, int size, Long candidateId) {
        if (page < 1
                || size < 1
                || size > MAX_SIZE
                || (long) (page - 1) * size > Integer.MAX_VALUE) {
            throw new ValidationException("Tham số tìm kiếm hoặc phân trang không hợp lệ");
        }
        List<Long> newestFirst = publicJobService.findOpenJobIds(filter);
        Map<Long, Integer> scores =
                newestFirst.stream()
                        .collect(
                                Collectors.toMap(
                                        Function.identity(),
                                        id -> jobMatchPort.match(id, candidateId).score()));
        // A stable sort keeps newer jobs first among equal scores.
        Comparator<Long> byScore = Comparator.comparing(id -> scores.get(id));
        List<Long> pageIds =
                newestFirst.stream()
                        .sorted(byScore.reversed())
                        .skip((long) (page - 1) * size)
                        .limit(size)
                        .toList();
        List<PublicJobSummaryDto> items =
                publicJobService.findSummaries(pageIds).stream()
                        .map(item -> item.withMatchScore(scores.get(item.id())))
                        .toList();
        int totalPages = (newestFirst.size() + size - 1) / size;
        return new PageResponse<>(items, page, size, newestFirst.size(), totalPages);
    }
}
