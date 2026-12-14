import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  isInDesktopScaleQuery,
  normalizeCssWhitespace,
  parseCssLeafRules,
  readFrontendSrcFile,
  selectorParts,
} from '../../../shared/styles/__tests__/cssRuleParser';
import { AiConfigPage } from './AiConfigPage';
import { AiLogsPage } from './AiLogsPage';
import { UsageChart } from './UsageChart';
import { getAiConfig, getAiLogs, getAiUsage, saveAiConfig } from './api';
import type { AiConfig, AiLog, AiUsageSummary } from './types';
import { isPathAllowedForRole } from '../../identity/config/routePolicies';

vi.mock('./api', () => ({
  getAiConfig: vi.fn(),
  saveAiConfig: vi.fn(),
  getAiLogs: vi.fn(),
  getAiUsage: vi.fn(),
}));
const config: AiConfig = {
  id: 1,
  provider: 'MOCK',
  model: 'mock',
  temperature: 0.3,
  maxTokens: 150,
  dailyLimitPerUser: 100,
  enabled: true,
  version: 0,
  updatedBy: null,
  updatedAt: '2026-11-22T00:00:00Z',
};
const log: AiLog = {
  id: 7,
  userId: 1,
  feature: 'CHAT',
  provider: 'MOCK',
  model: 'mock',
  promptMasked: '[EMAIL], [PHONE]',
  response: 'Phản hồi an toàn',
  tokensIn: 0,
  tokensOut: 0,
  latencyMs: 3,
  status: 'OK',
  createdAt: '2026-11-22T00:00:00Z',
};
const summary: AiUsageSummary = {
  timezone: 'UTC',
  from: '2026-11-21',
  to: '2026-11-22',
  daily: [
    {
      date: '2026-11-22',
      feature: null,
      calls: 2,
      ok: 2,
      errors: 0,
      blocked: 1,
      tokensIn: 12,
      tokensOut: 6,
      unknownTokenCalls: 0,
    },
  ],
  byFeature: [
    {
      date: null,
      feature: 'CHAT',
      calls: 2,
      ok: 2,
      errors: 0,
      blocked: 1,
      tokensIn: 12,
      tokensOut: 6,
      unknownTokenCalls: 0,
    },
  ],
};

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});
beforeEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.mocked(getAiConfig).mockResolvedValue(config);
  vi.mocked(saveAiConfig).mockResolvedValue({
    ...config,
    version: 1,
    dailyLimitPerUser: 2,
    enabled: false,
  });
  vi.mocked(getAiLogs).mockResolvedValue({ items: [log], total: 21, page: 0, size: 20 });
  vi.mocked(getAiUsage).mockResolvedValue(summary);
});

const wrap = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('AI administrator settings', () => {
  it('loads settings and submits the limit, disable switch and optimistic version', async () => {
    wrap(<AiConfigPage />);
    const limit = await screen.findByRole('spinbutton', { name: 'Hạn mức mỗi tài khoản / ngày' });
    fireEvent.change(limit, { target: { value: '2' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Bật trợ lý AI' }));
    fireEvent.submit(screen.getByRole('form', { name: 'Cấu hình AI' }));
    await waitFor(() =>
      expect(saveAiConfig).toHaveBeenCalledWith({
        provider: 'MOCK',
        model: 'mock',
        temperature: 0.3,
        maxTokens: 150,
        dailyLimitPerUser: 2,
        enabled: false,
        version: 0,
      }),
    );
    expect(
      await screen.findByText('Đã lưu cấu hình. Áp dụng từ lượt gọi AI tiếp theo.'),
    ).toBeVisible();
  });
  it('displays a conflict and preserves edits for the administrator', async () => {
    vi.mocked(saveAiConfig).mockRejectedValue(
      new Error('Cấu hình đã thay đổi. Vui lòng tải lại trước khi lưu.'),
    );
    wrap(<AiConfigPage />);
    fireEvent.change(
      await screen.findByRole('spinbutton', { name: 'Hạn mức mỗi tài khoản / ngày' }),
      { target: { value: '2' } },
    );
    fireEvent.submit(screen.getByRole('form', { name: 'Cấu hình AI' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Cấu hình đã thay đổi');
    expect(screen.getByRole('spinbutton', { name: 'Hạn mức mỗi tài khoản / ngày' })).toHaveValue(2);
  });
  it('handles load failures and supports retry', async () => {
    vi.mocked(getAiConfig).mockRejectedValueOnce(new Error('Không tải được cấu hình AI.'));
    wrap(<AiConfigPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được cấu hình AI.');
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại cấu hình' }));
    expect(await screen.findByRole('spinbutton', { name: 'Nhiệt độ' })).toHaveValue(0.3);
  });
  it('shows backend 400 missing API key error in alert and preserves form inputs (A6)', async () => {
    vi.mocked(saveAiConfig).mockRejectedValue(
      new Error('Chưa cấu hình khóa API cho nhà cung cấp này'),
    );
    wrap(<AiConfigPage />);
    fireEvent.click(await screen.findByRole('combobox', { name: 'Nhà cung cấp' }));
    fireEvent.click(screen.getByRole('option', { name: 'OpenAI' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Hạn mức mỗi tài khoản / ngày' }), {
      target: { value: '15' },
    });
    fireEvent.submit(screen.getByRole('form', { name: 'Cấu hình AI' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa cấu hình khóa API cho nhà cung cấp này',
    );
    expect(screen.getByRole('combobox', { name: 'Nhà cung cấp' })).toHaveTextContent('OpenAI');
    expect(screen.getByRole('combobox', { name: 'Mô hình' })).toHaveValue('gpt-4o-mini');
    expect(screen.getByRole('spinbutton', { name: 'Hạn mức mỗi tài khoản / ngày' })).toHaveValue(
      15,
    );
  });
  it('rejects model names with "..", path chars, whitespace, or ":" on GEMINI/MOCK (A6)', async () => {
    wrap(<AiConfigPage />);
    const modelInput = await screen.findByRole('combobox', { name: 'Mô hình' });
    fireEvent.change(modelInput, { target: { value: 'mock:1' } });
    fireEvent.submit(screen.getByRole('form', { name: 'Cấu hình AI' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Tên mô hình không hợp lệ');

    fireEvent.click(screen.getByRole('combobox', { name: 'Nhà cung cấp' }));
    fireEvent.click(screen.getByRole('option', { name: 'Google Gemini' }));
    for (const invalid of [
      'gemini..flash',
      'gemini/flash',
      'gemini\\flash',
      'gemini?x=1',
      'gemini#frag',
      'gemini flash',
      'gemini\u0000flash',
      'gemini:flash',
    ]) {
      fireEvent.change(modelInput, { target: { value: invalid } });
      fireEvent.submit(screen.getByRole('form', { name: 'Cấu hình AI' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Tên mô hình không hợp lệ');
    }
    expect(saveAiConfig).not.toHaveBeenCalled();
  });
  it('clears error banner when clicking "Hủy thay đổi" (A6 UX)', async () => {
    vi.mocked(saveAiConfig).mockRejectedValue(
      new Error('Chưa cấu hình khóa API cho nhà cung cấp này'),
    );
    wrap(<AiConfigPage />);
    fireEvent.click(await screen.findByRole('combobox', { name: 'Nhà cung cấp' }));
    fireEvent.click(screen.getByRole('option', { name: 'OpenAI' }));
    fireEvent.submit(screen.getByRole('form', { name: 'Cấu hình AI' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa cấu hình khóa API cho nhà cung cấp này',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Hủy thay đổi' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Nhà cung cấp' })).toHaveTextContent('Mô phỏng');
  });
  it('uses v-flag-compatible model pattern and noValidate form validation (A6)', async () => {
    wrap(<AiConfigPage />);
    const form = await screen.findByRole('form', { name: 'Cấu hình AI' });
    expect(form).toHaveAttribute('novalidate');

    const modelInput = screen.getByRole('combobox', { name: 'Mô hình' });
    const mockPattern = modelInput.getAttribute('pattern');
    expect(mockPattern).toBeTruthy();
    expect(() => new RegExp(`^(?:${mockPattern ?? ''})$`, 'v')).not.toThrow();
    expect(new RegExp(`^(?:${mockPattern ?? ''})$`, 'v').test('gemini-1.5-flash')).toBe(true);

    fireEvent.click(screen.getByRole('combobox', { name: 'Nhà cung cấp' }));
    fireEvent.click(screen.getByRole('option', { name: 'OpenAI' }));
    const openaiPattern = modelInput.getAttribute('pattern');
    expect(openaiPattern).toBeTruthy();
    expect(() => new RegExp(`^(?:${openaiPattern ?? ''})$`, 'v')).not.toThrow();
    expect(new RegExp(`^(?:${openaiPattern ?? ''})$`, 'v').test('gpt-4o-mini')).toBe(true);
  });
});

describe('AI audit UI', () => {
  it('opens masked prompt and response in an accessible detail dialog', async () => {
    wrap(<AiLogsPage />);
    const trigger = await screen.findByRole('button', { name: 'Xem chi tiết lượt gọi #7' });
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Chi tiết lượt gọi #7' })).toBeVisible();
    expect(screen.getByText('[EMAIL], [PHONE]')).toBeVisible();
    expect(screen.getByText('Phản hồi an toàn')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Đóng chi tiết nhật ký' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
  it('applies account filters and resets pagination', async () => {
    wrap(<AiLogsPage />);
    await screen.findByRole('button', { name: 'Xem chi tiết lượt gọi #7' });
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    await waitFor(() =>
      expect(getAiLogs).toHaveBeenLastCalledWith(expect.anything(), 1, expect.any(AbortSignal)),
    );
    await screen.findByRole('button', { name: 'Xem chi tiết lượt gọi #7' });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Mã tài khoản' }), {
      target: { value: '42' },
    });
    fireEvent.submit(screen.getByRole('form', { name: 'Bộ lọc nhật ký' }));
    await waitFor(() =>
      expect(getAiLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({ userId: '42' }),
        0,
        expect.any(AbortSignal),
      ),
    );
    await screen.findByRole('button', { name: 'Xem chi tiết lượt gọi #7' });
  });
  it('rejects reversed dates before sending a query', async () => {
    wrap(<AiLogsPage />);
    await screen.findByRole('button', { name: 'Xem chi tiết lượt gọi #7' });
    fireEvent.change(screen.getByLabelText('Từ ngày (UTC)'), { target: { value: '2026-11-23' } });
    fireEvent.change(screen.getByLabelText('Đến ngày (UTC)'), { target: { value: '2026-11-22' } });
    fireEvent.submit(screen.getByRole('form', { name: 'Bộ lọc nhật ký' }));
    expect(screen.getByRole('alert')).toHaveTextContent('tối đa 366 ngày');
    expect(getAiLogs).toHaveBeenCalledTimes(1);
  });
  it('shows a useful empty state', async () => {
    vi.mocked(getAiLogs).mockResolvedValue({ items: [], total: 0, page: 0, size: 20 });
    wrap(<AiLogsPage />);
    expect(
      await screen.findByText('Không có nhật ký khớp bộ lọc. Thử đổi ngày hoặc trạng thái.'),
    ).toBeVisible();
  });
  it('displays capped count indicator when totalCapped is true (A7)', async () => {
    vi.mocked(getAiLogs).mockResolvedValue({
      items: [log],
      total: 10000,
      page: 0,
      size: 20,
      totalCapped: true,
    });
    wrap(<AiLogsPage />);
    expect(await screen.findByText('10.000+ bản ghi phù hợp.')).toBeVisible();
    expect(screen.getByText('Trang 1 / 500+')).toBeVisible();
  });
  it('includes a zero-use day in the chart data table', () => {
    wrap(<UsageChart summary={summary} />);
    expect(screen.getByRole('img')).toHaveAttribute(
      'aria-label',
      expect.stringContaining('2 lượt'),
    );
    expect(screen.getByRole('rowheader', { name: '2026-11-21', hidden: true })).toBeInTheDocument();
    expect(screen.getByText('18 token', { exact: false })).toBeInTheDocument();
  });
  it('allows only ADMIN to open both pages', () => {
    for (const path of ['/admin/ai-config', '/admin/ai-logs']) {
      expect(isPathAllowedForRole(path, 'ADMIN')).toBe(true);
      for (const role of ['CANDIDATE', 'HR', 'MENTOR', 'STAFF'])
        expect(isPathAllowedForRole(path, role)).toBe(false);
    }
  });

  it('F2 regression: wraps UsageChart svg in .ai-usage-chart-wrap and scopes @container font-size steps strictly inside desktop query', () => {
    const { container } = wrap(<UsageChart summary={summary} />);
    const chartWrap = container.querySelector('.ai-usage-chart-wrap');
    expect(chartWrap).toBeInTheDocument();
    const svg = chartWrap?.querySelector('svg.ai-usage-chart');
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute('viewBox', '0 0 760 220');

    const rules = parseCssLeafRules(readFrontendSrcFile('features/ai/admin/aiAdmin.css'));
    const outsideChartRules = rules.filter(
      (rule) =>
        !isInDesktopScaleQuery(rule) &&
        selectorParts(rule.selector).some((s) => s.includes('.ai-usage-chart')),
    );
    expect(outsideChartRules).toHaveLength(3);
    expect(outsideChartRules.some((r) => /container-type/i.test(r.declarations))).toBe(false);
    expect(
      outsideChartRules.some(
        (r) =>
          r.atContext.length === 0 &&
          selectorParts(r.selector).includes('.ai-usage-chart') &&
          /display\s*:\s*block/i.test(r.declarations),
      ),
    ).toBe(true);
    expect(
      outsideChartRules.some(
        (r) =>
          r.atContext.length === 0 &&
          selectorParts(r.selector).includes('.ai-usage-chart text') &&
          /font-size\s*:\s*12px/i.test(r.declarations),
      ),
    ).toBe(true);
    expect(
      outsideChartRules.some(
        (r) =>
          r.atContext.some((c) => normalizeCssWhitespace(c) === '@media (max-width: 600px)') &&
          selectorParts(r.selector).includes('.ai-usage-chart text') &&
          /font-size\s*:\s*28px/i.test(r.declarations),
      ),
    ).toBe(true);

    const desktopChartRules = rules.filter(
      (rule) =>
        isInDesktopScaleQuery(rule) &&
        selectorParts(rule.selector).some((s) => s.includes('.ai-usage-chart')),
    );
    expect(
      desktopChartRules.some(
        (r) =>
          selectorParts(r.selector).includes('.ai-usage-chart-wrap') &&
          /container-type\s*:\s*inline-size/i.test(r.declarations) &&
          /width\s*:\s*100%/i.test(r.declarations),
      ),
    ).toBe(true);
    expect(
      desktopChartRules.some(
        (r) =>
          r.atContext.length === 1 &&
          selectorParts(r.selector).includes('.ai-usage-chart text') &&
          /font-size\s*:\s*14px/i.test(r.declarations),
      ),
    ).toBe(true);
    expect(
      desktopChartRules.some(
        (r) =>
          r.atContext.length === 1 &&
          selectorParts(r.selector).includes('.ai-usage-chart text') &&
          /font-size\s*:\s*14px/i.test(r.declarations),
      ),
    ).toBe(true);
    // D6: SVG text on desktop must stay >= 12px (no @container downscaling to 11px/9px)
    const sub12DesktopTextRules = desktopChartRules.filter((r) => {
      if (!selectorParts(r.selector).includes('.ai-usage-chart text')) {
        return false;
      }
      const match = r.declarations.match(/font-size\s*:\s*(\d+(?:\.\d+)?)px/i);
      return match ? Number(match[1]) < 12 : false;
    });
    expect(sub12DesktopTextRules).toEqual([]);
  });

  it('F3 regression: keeps .ai-admin small/code rules out of mobile scope, preserves develop font-family, and keeps .ai-admin table small at 12px', () => {
    const rules = parseCssLeafRules(readFrontendSrcFile('features/ai/admin/aiAdmin.css'));
    const outsideSmallOrCode = rules.filter(
      (rule) =>
        !isInDesktopScaleQuery(rule) &&
        selectorParts(rule.selector).some(
          (s) =>
            s === '.ai-admin small' || s === '.ai-admin .ai-field small' || s === '.ai-admin code',
        ),
    );
    expect(outsideSmallOrCode).toEqual([]);

    const outsideTableSmall = rules.filter(
      (rule) =>
        !isInDesktopScaleQuery(rule) &&
        selectorParts(rule.selector).includes('.ai-admin table small'),
    );
    expect(outsideTableSmall).toHaveLength(1);
    expect(outsideTableSmall[0]?.declarations).toMatch(/font-size\s*:\s*var\(--rj-text-xs\)/);

    const anyCodeFontFamily = rules.filter(
      (rule) =>
        selectorParts(rule.selector).some((s) => s.includes('code')) &&
        /font-family\s*:/i.test(rule.declarations),
    );
    expect(anyCodeFontFamily).toEqual([]);

    const desktopFloorRule = rules.find(
      (rule) =>
        isInDesktopScaleQuery(rule) &&
        selectorParts(rule.selector).includes('.ai-admin small') &&
        selectorParts(rule.selector).includes('.ai-admin .ai-field small') &&
        selectorParts(rule.selector).includes('.ai-admin code'),
    );
    expect(desktopFloorRule).toBeDefined();
    expect(desktopFloorRule?.declarations).toMatch(/font-size\s*:\s*var\(--rj-text-xs\)/);
  });

  it('Slice 3e: renders ErrorState with "Lỗi:" prefix, dense .rj-data-table, ListSkeleton, EmptyState, and portaled .rj-dialog AiLogDetail with scroll-lock', async () => {
    vi.mocked(getAiConfig).mockRejectedValueOnce(new Error('Mất kết nối cấu hình.'));
    const { unmount } = wrap(<AiConfigPage />);
    expect(screen.getByRole('status', { name: /Đang tải cấu hình AI/i })).toBeInTheDocument();
    const configAlert = await screen.findByRole('alert');
    expect(configAlert).toHaveTextContent(/Lỗi:\s*Mất kết nối cấu hình\./);
    unmount();

    const { container } = wrap(<AiLogsPage />);
    expect(screen.getByRole('status', { name: /Đang tải nhật ký AI/i })).toBeInTheDocument();

    const trigger = await screen.findByRole('button', { name: 'Xem chi tiết lượt gọi #7' });
    expect(container.querySelector('.rj-table-wrap > table.rj-data-table')).toBeInTheDocument();
    expect(container.querySelector('.ai-logs-summary-bar')).toBeInTheDocument();

    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Chi tiết lượt gọi #7' });
    expect(dialog).toHaveClass('rj-dialog', 'ai-log-dialog');
    expect(dialog.parentElement).toHaveClass('rj-dialog-backdrop');
    expect(container.contains(dialog)).toBe(false);
    expect(document.body.contains(dialog)).toBe(true);
    expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.documentElement.hasAttribute('data-scroll-locked')).toBe(false);
  });

  it('exposes aria-expanded on UsageChart data table toggle and sizes .ai-toggle checkbox >= 44px on mobile/coarse pointer', () => {
    const { container } = wrap(<UsageChart summary={summary} />);
    const toggleBtn = screen.getByRole('button', { name: 'Xem bảng dữ liệu sử dụng' });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    const controlsId = toggleBtn.getAttribute('aria-controls');
    expect(controlsId).toBeTruthy();
    const tableWrap = container.querySelector(`#${CSS.escape(controlsId!)}`);
    expect(tableWrap).toHaveAttribute('hidden');

    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    expect(tableWrap).not.toHaveAttribute('hidden');

    const rules = parseCssLeafRules(readFrontendSrcFile('features/ai/admin/aiAdmin.css'));
    const mobileToggleInput = rules.find(
      (rule) =>
        rule.atContext.some((c) => /max-width\s*:\s*1023px/.test(normalizeCssWhitespace(c))) &&
        selectorParts(rule.selector).includes('.ai-toggle input'),
    );
    expect(mobileToggleInput).toBeDefined();
    expect(mobileToggleInput?.declarations).toMatch(/width\s*:\s*2\.75rem/);
    expect(mobileToggleInput?.declarations).toMatch(/height\s*:\s*2\.75rem/);
  });

  it('Wave 2B Option A: renders AiConfigPage as anchored two-column settings console with 3 sections, live spec summary, and sticky save bar', async () => {
    vi.mocked(getAiConfig).mockResolvedValue({
      ...config,
      provider: 'GEMINI',
      model: 'gemini-1.5-flash',
      version: 4,
      updatedBy: 99,
    });
    const { container } = wrap(<AiConfigPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'Cấu hình AI' })).toBeVisible();
    expect(container.querySelector('.rj-cmd-header')).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 2, name: /1\. Nhà cung cấp & Mô hình/i }),
    ).toBeVisible();
    expect(container.querySelector('.ai-config-console')).toBeInTheDocument();

    const subNav = screen.getByRole('navigation', { name: 'Mục cấu hình AI' });
    expect(subNav.querySelectorAll('a')).toHaveLength(3);
    expect(
      screen.getByRole('heading', { level: 2, name: /2\. Tham số suy luận & Hạn mức UTC/i }),
    ).toBeVisible();
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: /3\. Công tắc vận hành & Chính sách che PII/i,
      }),
    ).toBeVisible();
    expect(screen.getByText(/Tài khoản #99/)).toBeVisible();
    expect(container.querySelector('.rj-sticky-bar')).toBeInTheDocument();

    const rules = parseCssLeafRules(readFrontendSrcFile('features/ai/admin/aiAdmin.css'));
    const configFormRule = rules.find(
      (rule) =>
        rule.atContext.length === 0 && selectorParts(rule.selector).includes('.ai-config-form'),
    );
    expect(configFormRule?.declarations).toMatch(/padding-bottom\s*:\s*5\.5rem/);

    const configSectionRule = rules.find(
      (rule) =>
        rule.atContext.length === 0 && selectorParts(rule.selector).includes('.ai-config-section'),
    );
    expect(configSectionRule?.declarations).toMatch(/scroll-padding-bottom\s*:\s*5\.5rem/);
    expect(configSectionRule?.declarations).toMatch(/scroll-margin-bottom\s*:\s*5\.5rem/);
  });

  it('Wave 2B Telemetry Viewer: renders AiLogsPage with Command Header, 3-KPI Telemetry Strip, collapsible UsageChart toggle, and docked filter toolbar', async () => {
    const { container } = wrap(<AiLogsPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Nhật ký AI' })).toBeVisible();
    expect(container.querySelector('.rj-cmd-header')).toBeInTheDocument();
    const kpiRibbon = container.querySelector('.rj-kpi-ribbon.ai-logs-summary-bar');
    expect(kpiRibbon).toBeInTheDocument();
    expect(kpiRibbon?.querySelectorAll('.rj-kpi-cell')).toHaveLength(3);
    expect(screen.getByText('Thành công / Lỗi / Chặn')).toBeVisible();
    expect(await screen.findByText('2 / 0 / 1')).toBeVisible();

    const chartToggle = screen.getByRole('button', { name: /Thu gọn biểu đồ/i });
    expect(chartToggle).toHaveAttribute('aria-expanded', 'true');
    const chartPanelId = chartToggle.getAttribute('aria-controls');
    expect(chartPanelId).toBeTruthy();
    const chartPanel = container.querySelector(`#${CSS.escape(chartPanelId!)}`);
    expect(chartPanel).not.toHaveAttribute('hidden');

    fireEvent.click(chartToggle);
    expect(chartToggle).toHaveAttribute('aria-expanded', 'false');
    expect(chartPanel).toHaveAttribute('hidden');
  });
});
