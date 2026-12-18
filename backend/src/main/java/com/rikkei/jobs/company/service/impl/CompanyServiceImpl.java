package com.rikkei.jobs.company.service.impl;

import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.common.security.OwnershipGuard;
import com.rikkei.jobs.company.dto.request.CreateCompanyRequest;
import com.rikkei.jobs.company.dto.request.CreateHrAccountRequest;
import com.rikkei.jobs.company.dto.request.UpdateCompanyRequest;
import com.rikkei.jobs.company.dto.response.CompanyPublicSummaryDto;
import com.rikkei.jobs.company.dto.response.CompanyResponse;
import com.rikkei.jobs.company.dto.response.HrAccountDetailResponse;
import com.rikkei.jobs.company.dto.response.HrAccountResponse;
import com.rikkei.jobs.company.dto.response.StaffCompanyDetailResponse;
import com.rikkei.jobs.company.mapper.CompanyMapper;
import com.rikkei.jobs.company.model.Company;
import com.rikkei.jobs.company.model.CompanyStatus;
import com.rikkei.jobs.company.repository.CompanyRepository;
import com.rikkei.jobs.company.repository.JobRepository;
import com.rikkei.jobs.company.service.CompanyLogoValidator;
import com.rikkei.jobs.company.service.CompanyLogoValidator.ValidatedLogo;
import com.rikkei.jobs.company.service.CompanyService;
import com.rikkei.jobs.company.service.LogoStorage;
import com.rikkei.jobs.company.service.LogoStorage.StoredLogo;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.dto.CreateHrUserCommand;
import com.rikkei.jobs.identity.dto.CreatedHrUserResult;
import com.rikkei.jobs.identity.dto.SendHrOnboardingEmailCommand;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

/**
 * Service implementation for company creation, HR provisioning, profile editing, and logo storage.
 */
@Service
public class CompanyServiceImpl implements CompanyService {

    private static final int MIN_PAGE = 1;
    private static final int MIN_PAGE_SIZE = 1;
    private static final int MAX_PAGE_SIZE = 100;
    private static final int MAX_SEARCH_LENGTH = 100;
    private static final Sort STAFF_COMPANY_SORT =
            Sort.by(Sort.Order.asc("name"), Sort.Order.asc("id"));

    private final CompanyRepository companyRepository;
    private final CompanyMapper companyMapper;
    private final IdentityPublicService identityPublicService;
    private final CompanyLogoValidator logoValidator;
    private final LogoStorage logoStorage;
    private final TransactionTemplate writeTxTemplate;
    private final Clock clock;
    private final JobRepository jobRepository;

    public CompanyServiceImpl(
            CompanyRepository companyRepository,
            CompanyMapper companyMapper,
            IdentityPublicService identityPublicService,
            CompanyLogoValidator logoValidator,
            LogoStorage logoStorage,
            PlatformTransactionManager transactionManager,
            Clock clock) {
        this(
                companyRepository,
                companyMapper,
                identityPublicService,
                logoValidator,
                logoStorage,
                transactionManager,
                clock,
                null);
    }

    @Autowired
    public CompanyServiceImpl(
            CompanyRepository companyRepository,
            CompanyMapper companyMapper,
            IdentityPublicService identityPublicService,
            CompanyLogoValidator logoValidator,
            LogoStorage logoStorage,
            PlatformTransactionManager transactionManager,
            Clock clock,
            JobRepository jobRepository) {
        this.companyRepository = companyRepository;
        this.companyMapper = companyMapper;
        this.identityPublicService = identityPublicService;
        this.logoValidator = logoValidator;
        this.logoStorage = logoStorage;
        this.writeTxTemplate = new TransactionTemplate(transactionManager);
        this.clock = clock;
        this.jobRepository = jobRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<CompanyResponse> listCompaniesForStaff(int page, int size) {
        return listCompaniesForStaff(null, null, page, size);
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<CompanyResponse> listCompaniesForStaff(
            String q, String status, int page, int size) {
        if (page < MIN_PAGE || size < MIN_PAGE_SIZE || size > MAX_PAGE_SIZE) {
            throw new ValidationException(
                    "Tham số phân trang không hợp lệ (page >= 1, 1 <= size <= 100)");
        }
        String normalizedQ = normalizeSearchQuery(q);
        CompanyStatus parsedStatus = parseCompanyStatusFilter(status);
        PageRequest pageable = PageRequest.of(page - 1, size, STAFF_COMPANY_SORT);

        Page<Company> companies;
        if (normalizedQ == null && parsedStatus == null) {
            companies = companyRepository.findAll(pageable);
        } else if (normalizedQ == null) {
            companies = companyRepository.findByStatus(parsedStatus, pageable);
        } else if (parsedStatus == null) {
            companies =
                    companyRepository.searchByNameOrTaxCode(toLikePattern(normalizedQ), pageable);
        } else {
            companies =
                    companyRepository.searchByNameOrTaxCodeAndStatus(
                            toLikePattern(normalizedQ), parsedStatus, pageable);
        }

        List<Company> content = companies.getContent();
        if (content.isEmpty()) {
            return new PageResponse<>(
                    List.of(), page, size, companies.getTotalElements(), companies.getTotalPages());
        }

        Set<Long> companyIds = content.stream().map(Company::getId).collect(Collectors.toSet());
        Map<Long, Long> hrCounts = identityPublicService.countHrAccountsByCompanyIds(companyIds);
        Map<Long, Long> jobCounts = countJobsByCompanyIds(companyIds);

        List<CompanyResponse> items =
                content.stream()
                        .map(
                                c ->
                                        companyMapper.toResponse(
                                                c,
                                                hrCounts.getOrDefault(c.getId(), 0L),
                                                jobCounts.getOrDefault(c.getId(), 0L)))
                        .toList();
        return new PageResponse<>(
                items, page, size, companies.getTotalElements(), companies.getTotalPages());
    }

    @Override
    @Transactional(readOnly = true)
    public Map<Long, CompanyPublicSummaryDto> findCompanySummariesByIds(Set<Long> companyIds) {
        if (companyIds == null || companyIds.isEmpty()) {
            return Map.of();
        }
        return companyRepository.findAllById(companyIds).stream()
                .collect(
                        Collectors.toMap(
                                Company::getId,
                                company ->
                                        new CompanyPublicSummaryDto(
                                                company.getId(),
                                                company.getName(),
                                                company.getCity()),
                                (first, second) -> first));
    }

    @Override
    @Transactional(readOnly = true)
    public StaffCompanyDetailResponse getCompanyDetailForStaff(Long companyId) {
        if (companyId == null || companyId <= 0) {
            throw new ValidationException("ID doanh nghiệp không hợp lệ");
        }
        Company company =
                companyRepository
                        .findById(companyId)
                        .orElseThrow(
                                () -> new ResourceNotFoundException("Không tìm thấy doanh nghiệp"));
        List<HrAccountDetailResponse> hrAccounts =
                identityPublicService.findHrAccountsByCompanyId(companyId).stream()
                        .map(companyMapper::toHrAccountDetailResponse)
                        .toList();
        long jobCount = jobRepository != null ? jobRepository.countByCompanyId(companyId) : 0L;
        long hrCount = hrAccounts.size();
        return new StaffCompanyDetailResponse(
                companyMapper.toResponse(company, hrCount, jobCount), hrAccounts);
    }

    @Override
    public HrAccountDetailResponse lockHrAccount(Long userId, String reason) {
        if (userId == null || userId <= 0) {
            throw new ValidationException("ID tài khoản HR không hợp lệ");
        }
        return companyMapper.toHrAccountDetailResponse(
                identityPublicService.lockHrAccount(userId, reason));
    }

    @Override
    public HrAccountDetailResponse unlockHrAccount(Long userId) {
        if (userId == null || userId <= 0) {
            throw new ValidationException("ID tài khoản HR không hợp lệ");
        }
        return companyMapper.toHrAccountDetailResponse(
                identityPublicService.unlockHrAccount(userId));
    }

    private Map<Long, Long> countJobsByCompanyIds(Set<Long> companyIds) {
        if (jobRepository == null || companyIds == null || companyIds.isEmpty()) {
            return Map.of();
        }
        return jobRepository.countJobsByCompanyIds(companyIds).stream()
                .filter(row -> row[0] != null && row[1] != null)
                .collect(
                        Collectors.toMap(
                                row -> ((Number) row[0]).longValue(),
                                row -> ((Number) row[1]).longValue(),
                                (first, second) -> first));
    }

    private static String normalizeSearchQuery(String q) {
        if (q == null) {
            return null;
        }
        for (int i = 0; i < q.length(); i++) {
            char ch = q.charAt(i);
            if (Character.isISOControl(ch)
                    || (Character.isWhitespace(ch) && ch != ' ')
                    || Character.getType(ch) == Character.FORMAT
                    || Character.getType(ch) == Character.LINE_SEPARATOR
                    || Character.getType(ch) == Character.PARAGRAPH_SEPARATOR) {
                throw new ValidationException(
                        "Từ khóa tìm kiếm chứa ký tự điều khiển không hợp lệ");
            }
        }
        String trimmed = q.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (trimmed.length() > MAX_SEARCH_LENGTH) {
            throw new ValidationException("Từ khóa tìm kiếm không được vượt quá 100 ký tự");
        }
        return trimmed;
    }

    private static CompanyStatus parseCompanyStatusFilter(String status) {
        if (status == null || status.isBlank()) {
            return null;
        }
        String normalized = status.trim().toUpperCase(Locale.ROOT);
        if ("ACTIVE".equals(normalized)) {
            return CompanyStatus.ACTIVE;
        }
        if ("LOCKED".equals(normalized)) {
            return CompanyStatus.LOCKED;
        }
        throw new ValidationException("Trạng thái doanh nghiệp không hợp lệ (ACTIVE hoặc LOCKED)");
    }

    private static String toLikePattern(String normalizedQ) {
        String escaped =
                normalizedQ
                        .toLowerCase(Locale.ROOT)
                        .replace("!", "!!")
                        .replace("%", "!%")
                        .replace("_", "!_");
        return "%" + escaped + "%";
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public CompanyResponse createCompany(CreateCompanyRequest request, Long staffUserId) {
        if (companyRepository.existsByTaxCode(request.taxCode())) {
            throw new ConflictException("Mã số thuế đã tồn tại trong hệ thống");
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        Company company = new Company();
        company.setName(request.name().trim());
        company.setTaxCode(request.taxCode());
        company.setIndustry(request.industry());
        company.setSize(request.size());
        company.setAddress(request.address());
        company.setCity(request.city());
        company.setWebsite(request.website());
        company.setDescription(request.description());
        company.setStatus(CompanyStatus.ACTIVE);
        company.setCreatedBy(staffUserId);
        company.setCreatedAt(now);
        company.setUpdatedAt(now);

        try {
            Company saved = companyRepository.saveAndFlush(company);
            return companyMapper.toResponse(saved);
        } catch (DataIntegrityViolationException ex) {
            if (isTaxCodeConstraintViolation(ex)) {
                throw new ConflictException("Mã số thuế đã tồn tại trong hệ thống");
            }
            throw new ConflictException("CONFLICT", "Xung đột dữ liệu hoặc vi phạm ràng buộc");
        }
    }

    private static boolean isTaxCodeConstraintViolation(DataIntegrityViolationException ex) {
        Throwable cursor = ex;
        while (cursor != null) {
            if (cursor instanceof ConstraintViolationException cve) {
                String constraintName = cve.getConstraintName();
                if (constraintName != null
                        && constraintName
                                .toLowerCase(Locale.ROOT)
                                .contains("uq_companies_tax_code")) {
                    return true;
                }
            }
            String message = cursor.getMessage();
            if (message != null
                    && message.toLowerCase(Locale.ROOT).contains("uq_companies_tax_code")) {
                return true;
            }
            cursor = cursor.getCause();
        }
        return false;
    }

    @Override
    // Intentionally NOT @Transactional: user creation commits independently before SMTP I/O runs.
    public HrAccountResponse createHrAccount(Long companyId, CreateHrAccountRequest request) {
        Company company =
                companyRepository
                        .findById(companyId)
                        .orElseThrow(
                                () -> new ResourceNotFoundException("Không tìm thấy doanh nghiệp"));

        CreatedHrUserResult created =
                identityPublicService.createHrAccount(
                        new CreateHrUserCommand(companyId, request.email(), request.fullName()));

        identityPublicService.sendHrOnboardingEmail(
                new SendHrOnboardingEmailCommand(
                        created.email(),
                        created.fullName(),
                        company.getName(),
                        created.rawTemporaryPassword()));

        return new HrAccountResponse(
                created.userId(),
                created.companyId(),
                created.email(),
                created.fullName(),
                "HR",
                "ACTIVE",
                true,
                created.createdAt());
    }

    @Override
    @Transactional(readOnly = true)
    public CompanyResponse getMyCompany(Long companyId) {
        return companyMapper.toResponse(loadCompanyById(companyId));
    }

    @Override
    @Transactional(readOnly = true)
    public CompanyResponse getCompanyById(Long companyId, UserPrincipal principal) {
        String notFoundMessage = "Không tìm thấy doanh nghiệp";
        OwnershipGuard.requireCompanyAccess(principal, companyId, notFoundMessage);
        Company company =
                companyRepository
                        .findById(companyId)
                        .orElseThrow(() -> new ResourceNotFoundException(notFoundMessage));
        return companyMapper.toResponse(company);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public CompanyResponse updateMyCompany(Long companyId, UpdateCompanyRequest request) {
        Company company = loadCompanyById(companyId);

        if (request.version() == null) {
            throw new ValidationException("Phiên bản dữ liệu không được để trống");
        }
        if (!Objects.equals(request.version(), company.getVersion())) {
            throw new ConflictException(
                    "Dữ liệu đã được cập nhật bởi một phiên thao tác khác, vui lòng tải lại trang");
        }

        companyMapper.updateEntity(company, request);
        company.setUpdatedAt(OffsetDateTime.now(clock));

        Company saved = companyRepository.saveAndFlush(company);
        return companyMapper.toResponse(saved);
    }

    @Override
    // Intentionally NOT @Transactional so DB connections are not held during validation or HTTP
    // upload.
    public CompanyResponse uploadMyLogo(Long companyId, MultipartFile file) {
        if (companyId == null) {
            throw new ResourceNotFoundException("Tài khoản chưa được gán doanh nghiệp");
        }
        if (!companyRepository.existsById(companyId)) {
            throw new ResourceNotFoundException("Không tìm thấy doanh nghiệp");
        }

        ValidatedLogo validated = logoValidator.validate(file);
        StoredLogo stored = logoStorage.store(companyId, validated);

        CompanyResponse response =
                writeTxTemplate.execute(
                        status -> {
                            Company company = loadCompanyById(companyId);
                            company.setLogoUrl(stored.secureUrl());
                            company.setLogoPublicId(stored.publicId());
                            company.setUpdatedAt(OffsetDateTime.now(clock));
                            Company saved = companyRepository.saveAndFlush(company);
                            return companyMapper.toResponse(saved);
                        });
        return Objects.requireNonNull(response);
    }

    private Company loadCompanyById(Long companyId) {
        if (companyId == null) {
            throw new ResourceNotFoundException("Tài khoản chưa được gán doanh nghiệp");
        }
        return companyRepository
                .findById(companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy doanh nghiệp"));
    }
}
