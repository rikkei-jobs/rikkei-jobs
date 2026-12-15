import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { Select } from '../../../shared/components/Select';
import { getAiConfig, saveAiConfig } from './api';
import type { AiConfig, AiProvider } from './types';
import './aiAdmin.css';

const MODELS: Record<AiProvider, readonly string[]> = {
  MOCK: ['mock'],
  OPENAI: ['gpt-4o-mini'],
  GEMINI: ['gemini-1.5-flash'],
  CLAUDE: ['claude-3-5-sonnet-20241022'],
};

const SAFE_MODEL_BASE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;
const SAFE_MODEL_WITH_COLON = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/;
const MODEL_ERROR_MESSAGE =
  'Tên mô hình không hợp lệ cho nhà cung cấp đã chọn (không chứa khoảng trắng, “..”, ký tự điều khiển hoặc /, \\, ?, #).';

function hasControlOrWhitespace(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f || /\s/.test(value[i])) {
      return true;
    }
  }
  return false;
}

function isValidModelForProvider(provider: AiProvider, model: string): boolean {
  if (!model || model.length > 120) {
    return false;
  }
  if (
    model.includes('..') ||
    model.includes('/') ||
    model.includes('\\') ||
    model.includes('?') ||
    model.includes('#') ||
    hasControlOrWhitespace(model)
  ) {
    return false;
  }
  const allowed =
    provider === 'OPENAI' || provider === 'CLAUDE' ? SAFE_MODEL_WITH_COLON : SAFE_MODEL_BASE;
  return allowed.test(model);
}

export function AiConfigPage() {
  const [config, setConfig] = useState<AiConfig | null>(null);
  const [saved, setSaved] = useState<AiConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [reload, setReload] = useState(0);
  const [activeSection, setActiveSection] = useState<'provider' | 'params' | 'guard'>('provider');

  useEffect(() => {
    const controller = new AbortController();
    getAiConfig(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setConfig(data);
          setSaved(data);
          setError('');
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted)
          setError(err instanceof Error ? err.message : 'Không tải được cấu hình AI.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reload]);

  const update = <K extends keyof AiConfig>(key: K, value: AiConfig[K]) => {
    if (config) setConfig({ ...config, [key]: value });
    setMessage('');
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!config || saving) return;
    if (!isValidModelForProvider(config.provider, config.model)) {
      setError(MODEL_ERROR_MESSAGE);
      setMessage('');
      return;
    }
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const { provider, model, temperature, maxTokens, dailyLimitPerUser, enabled, version } =
        config;
      const data = await saveAiConfig({
        provider,
        model,
        temperature,
        maxTokens,
        dailyLimitPerUser,
        enabled,
        version,
      });
      setConfig(data);
      setSaved(data);
      setMessage('Đã lưu cấu hình. Áp dụng từ lượt gọi AI tiếp theo.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không lưu được cấu hình AI.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ai-admin rj-stack-md">
      <header className="rj-cmd-header">
        <div className="rj-cmd-header-main">
          <div className="rj-cmd-kicker">
            <Icon name="sliders" size={14} />
            <span>Quản trị / Trợ lý nghề nghiệp</span>
          </div>
          <h1 className="rj-cmd-title">Cấu hình AI</h1>
          <p className="rj-cmd-sub">
            Chọn mô hình, kiểm soát chi phí và trạng thái phục vụ theo từng nhóm thiết lập.
          </p>
        </div>

        <div className="rj-cmd-actions">
          {config && (
            <span
              className={`rj-badge ai-config-status-badge ${
                config.enabled ? 'rj-badge-success' : 'rj-badge-warning'
              }`}
            >
              <Icon name={config.enabled ? 'check-circle' : 'alert-circle'} size={14} />
              <span>
                {config.enabled ? 'Đang bật' : 'Đang tạm tắt'} · {config.provider} (v
                {config.version})
              </span>
            </span>
          )}

          <Link className="rj-btn rj-btn-secondary" to="/admin/ai-logs">
            <Icon name="clock" size={16} />
            <span>Nhật ký AI</span>
          </Link>
        </div>
      </header>

      {error && (
        <ErrorState
          title={!config ? 'Không thể tải cấu hình AI' : 'Không thể lưu cấu hình AI'}
          message={error}
          onRetry={
            !config && !saving
              ? () => {
                  setLoading(true);
                  setReload((v) => v + 1);
                }
              : undefined
          }
          retryLabel="Tải lại cấu hình"
        />
      )}

      {message && (
        <div className="rj-alert rj-alert-success rj-mb-0" role="status">
          <Icon name="check-circle" size={18} />
          <span>{message}</span>
        </div>
      )}

      {loading ? (
        <ListSkeleton variant="card" count={2} label="Đang tải cấu hình AI..." />
      ) : (
        config && (
          <div className="rj-split-console rj-split-settings-nav ai-config-console">
            <aside
              className="rj-stack-md rj-sticky-pane ai-settings-rail"
              aria-label="Điều hướng mục cấu hình"
            >
              <nav className="ai-settings-nav" aria-label="Mục cấu hình AI">
                <a
                  href="#ai-sec-provider"
                  className={`ai-settings-nav-item${activeSection === 'provider' ? ' is-active' : ''}`}
                  onClick={() => setActiveSection('provider')}
                >
                  1. Nhà cung cấp &amp; Mô hình
                </a>
                <a
                  href="#ai-sec-params"
                  className={`ai-settings-nav-item${activeSection === 'params' ? ' is-active' : ''}`}
                  onClick={() => setActiveSection('params')}
                >
                  2. Tham số suy luận &amp; Hạn mức UTC
                </a>
                <a
                  href="#ai-sec-guard"
                  className={`ai-settings-nav-item${activeSection === 'guard' ? ' is-active' : ''}`}
                  onClick={() => setActiveSection('guard')}
                >
                  3. Công tắc vận hành &amp; Chính sách che PII
                </a>
              </nav>

              <section className="rj-docked-panel rj-docked-panel-body rj-stack-sm">
                <div className="rj-kpi-label">Trạng thái đang hiệu lực</div>
                <dl className="rj-spec-dl">
                  <div className="rj-spec-row">
                    <dt>Nhà cung cấp</dt>
                    <dd>{config.provider}</dd>
                  </div>
                  <div className="rj-spec-row">
                    <dt>Mô hình</dt>
                    <dd className="rj-mono ai-spec-break">{config.model}</dd>
                  </div>
                  <div className="rj-spec-row">
                    <dt>Phiên bản</dt>
                    <dd className="rj-tabular-nums">v{config.version}</dd>
                  </div>
                  <div className="rj-spec-row">
                    <dt>Che PII</dt>
                    <dd className="rj-mono ai-spec-break">[EMAIL] [PHONE] [ID]</dd>
                  </div>
                </dl>
              </section>

              <div className="rj-surface-card--inset rj-accent-left rj-stack-xs">
                <strong className="rj-cand-skill">Chính sách bảo vệ dữ liệu</strong>
                <p className="rj-role-card-desc">
                  Hạn mức tính theo ngày UTC (đặt lại 00:00 UTC). Lượt bị chặn không trừ hạn mức;
                  lỗi dịch vụ vẫn tính một lượt gọi.
                </p>
              </div>
            </aside>

            <form
              className="rj-stack-md ai-config-form"
              onSubmit={(event) => void submit(event)}
              aria-label="Cấu hình AI"
              noValidate
            >
              <fieldset disabled={saving} className="ai-form-fields">
                <legend className="rj-sr-only">Thông số AI</legend>

                <section
                  id="ai-sec-provider"
                  className="rj-docked-panel ai-config-section"
                  aria-labelledby="ai-sec-provider-title"
                >
                  <div className="rj-docked-panel-head">
                    <div>
                      <h2 id="ai-sec-provider-title" className="rj-docked-panel-title">
                        1. Nhà cung cấp &amp; Mô hình
                      </h2>
                      <p className="rj-cmd-sub">
                        Chọn nhà cung cấp dịch vụ AI và mã mô hình áp dụng cho toàn hệ thống.
                      </p>
                    </div>
                  </div>

                  <div className="rj-docked-panel-body ai-sec-grid-2">
                    <Select
                      label="Nhà cung cấp"
                      value={config.provider}
                      onChange={(e) => {
                        const provider = e.target.value as AiProvider;
                        setConfig({ ...config, provider, model: MODELS[provider][0] });
                        setMessage('');
                      }}
                    >
                      <option value="MOCK">Mô phỏng (không gọi dịch vụ ngoài)</option>
                      <option value="OPENAI">OpenAI</option>
                      <option value="GEMINI">Google Gemini</option>
                      <option value="CLAUDE">Anthropic Claude</option>
                    </Select>

                    <label className="ai-field">
                      <span className="rj-label">Mô hình</span>
                      <input
                        className="rj-input rj-tabular-nums"
                        required
                        maxLength={120}
                        pattern={
                          config.provider === 'OPENAI' || config.provider === 'CLAUDE'
                            ? '(?!.*\\.\\.)[A-Za-z0-9][A-Za-z0-9._:\\-]*'
                            : '(?!.*\\.\\.)[A-Za-z0-9][A-Za-z0-9._\\-]*'
                        }
                        list="ai-models"
                        value={config.model}
                        onChange={(e) => update('model', e.target.value)}
                        aria-label="Mô hình"
                        aria-describedby="ai-model-hint"
                      />
                      <datalist id="ai-models">
                        {MODELS[config.provider].map((model) => (
                          <option value={model} key={model} />
                        ))}
                      </datalist>
                      <small id="ai-model-hint">
                        Chọn gợi ý hoặc nhập mã mô hình được nhà cung cấp hỗ trợ.
                      </small>
                    </label>
                  </div>
                </section>

                <section
                  id="ai-sec-params"
                  className="rj-docked-panel ai-config-section"
                  aria-labelledby="ai-sec-params-title"
                >
                  <div className="rj-docked-panel-head">
                    <div>
                      <h2 id="ai-sec-params-title" className="rj-docked-panel-title">
                        2. Tham số suy luận &amp; Hạn mức UTC
                      </h2>
                      <p className="rj-cmd-sub">
                        Điều chỉnh độ sáng tạo đầu ra, giới hạn token và hạn mức sử dụng hằng ngày.
                      </p>
                    </div>
                  </div>

                  <div className="rj-docked-panel-body ai-sec-grid-3">
                    <label className="ai-field">
                      <span className="rj-label">Nhiệt độ</span>
                      <input
                        className="rj-input rj-tabular-nums"
                        required
                        type="number"
                        min="0"
                        max="1"
                        step="0.01"
                        value={config.temperature}
                        onChange={(e) => update('temperature', Number(e.target.value))}
                        aria-label="Nhiệt độ"
                        aria-describedby="ai-temperature-hint"
                      />
                      <small id="ai-temperature-hint">
                        Từ 0 đến 1. Giá trị thấp giúp câu trả lời nhất quán hơn.
                      </small>
                    </label>

                    <label className="ai-field">
                      <span className="rj-label">Token tối đa mỗi lượt</span>
                      <input
                        className="rj-input rj-tabular-nums"
                        required
                        type="number"
                        min="1"
                        max="8192"
                        value={config.maxTokens}
                        onChange={(e) => update('maxTokens', Number(e.target.value))}
                      />
                      <small>Giới hạn độ dài phản hồi (1 – 8.192 token).</small>
                    </label>

                    <label className="ai-field">
                      <span className="rj-label">Hạn mức mỗi tài khoản / ngày</span>
                      <input
                        className="rj-input rj-tabular-nums"
                        required
                        type="number"
                        min="0"
                        max="100000"
                        value={config.dailyLimitPerUser}
                        onChange={(e) => update('dailyLimitPerUser', Number(e.target.value))}
                        aria-label="Hạn mức mỗi tài khoản / ngày"
                        aria-describedby="ai-limit-hint"
                      />
                      <small id="ai-limit-hint">
                        Mỗi lần gọi mô hình tính một lượt. Đặt 0 để chặn tất cả lượt gọi.
                      </small>
                    </label>
                  </div>
                </section>

                <section
                  id="ai-sec-guard"
                  className="rj-docked-panel ai-config-section"
                  aria-labelledby="ai-sec-guard-title"
                >
                  <div className="rj-docked-panel-head">
                    <div>
                      <h2 id="ai-sec-guard-title" className="rj-docked-panel-title">
                        3. Công tắc vận hành &amp; Chính sách che PII
                      </h2>
                      <p className="rj-cmd-sub">
                        Kiểm soát trạng thái phục vụ trợ lý và quy tắc ẩn danh dữ liệu nhạy cảm.
                      </p>
                    </div>
                  </div>

                  <div className="rj-docked-panel-body rj-stack-md">
                    <label className="ai-toggle">
                      <input
                        type="checkbox"
                        checked={config.enabled}
                        onChange={(e) => update('enabled', e.target.checked)}
                      />
                      <span className="rj-label">Bật trợ lý AI</span>
                    </label>

                    <div className="rj-surface-card--inset rj-accent-left rj-stack-xs">
                      <strong className="rj-cand-skill">
                        {config.enabled ? 'AI đang bật sau khi lưu' : 'AI sẽ tạm tắt sau khi lưu'}
                      </strong>
                      <p className="rj-role-card-desc">
                        {config.enabled
                          ? 'Các lượt gọi tuân theo hạn mức của từng tài khoản.'
                          : 'Người dùng nhận thông báo “AI đang tạm tắt”.'}
                      </p>
                    </div>

                    <div className="rj-alert rj-alert-info rj-mb-0">
                      <Icon name="shield-check" size={18} />
                      <span>
                        Email, số điện thoại Việt Nam và số căn cước được thay bằng{' '}
                        <code>[EMAIL]</code>, <code>[PHONE]</code>, <code>[ID]</code> trước khi gửi
                        đi. Nhật ký chỉ lưu nội dung đã che; khóa truy cập dịch vụ được quản lý
                        riêng và không hiển thị tại đây.
                      </span>
                    </div>
                  </div>
                </section>
              </fieldset>

              <div className="rj-sticky-bar ai-sticky-bar">
                <div className="ai-sticky-meta">
                  {saved?.updatedBy != null ? (
                    <small className="rj-tabular-nums">
                      Lần lưu gần nhất: {new Date(saved.updatedAt).toLocaleString('vi-VN')} · Tài
                      khoản #{saved.updatedBy}
                    </small>
                  ) : (
                    <small>Thay đổi có hiệu lực ngay từ lượt gọi AI tiếp theo.</small>
                  )}
                </div>

                <div className="rj-row ai-sticky-actions">
                  <button
                    type="button"
                    className="rj-btn rj-btn-secondary"
                    disabled={saving}
                    onClick={() => {
                      setConfig(saved);
                      setError('');
                      setMessage('');
                    }}
                  >
                    Hủy thay đổi
                  </button>

                  <button type="submit" className="rj-btn rj-btn-primary" disabled={saving}>
                    <Icon name="check-circle" size={16} />
                    <span>{saving ? 'Đang lưu...' : 'Lưu cấu hình'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        )
      )}
    </div>
  );
}
