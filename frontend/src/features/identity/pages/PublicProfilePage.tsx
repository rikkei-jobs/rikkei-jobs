import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BrandMark } from '../../../shared/components/BrandMark';
import { Icon } from '../../../shared/components/Icon';
import { fetchPublicProfile } from '../../candidate/api/cvApi';
import type { PublicProfile } from '../../candidate/api/cvTypes';
import './publicProfile.css';

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'ready'; readonly profile: PublicProfile };

const levelLabel = (level: string): string => {
  switch (level) {
    case 'BASIC':
      return 'Cơ bản';
    case 'INTERMEDIATE':
      return 'Trung cấp';
    case 'ADVANCED':
      return 'Thành thạo';
    case 'EXPERT':
      return 'Chuyên gia';
    default:
      return level;
  }
};

/**
 * HS-04 public profile page reached by scanning the QR on an exported CV. It shows only verified
 * data (verified skill scores and synced IOC internships) and says the profile is not public when
 * the candidate has turned publication off.
 */
export const PublicProfilePage: React.FC = () => {
  const { publicToken } = useParams<{ publicToken: string }>();
  const [state, setState] = useState<LoadState>({ kind: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    const invalid = !publicToken;
    const run = async () => {
      if (invalid) {
        setState({ kind: 'error', message: 'Đường dẫn hồ sơ không hợp lệ.' });
        return;
      }
      try {
        const profile = await fetchPublicProfile(publicToken, controller.signal);
        if (!controller.signal.aborted) {
          setState({ kind: 'ready', profile });
        }
      } catch (err: unknown) {
        if (controller.signal.aborted) {
          return;
        }
        const status = (err as { status?: number }).status;
        setState({
          kind: 'error',
          message:
            status === 404
              ? 'Không tìm thấy hồ sơ công khai ứng với mã QR này.'
              : 'Không thể tải hồ sơ. Vui lòng thử lại sau.',
        });
      }
    };
    void run();
    return () => controller.abort();
  }, [publicToken]);

  return (
    <main className="hs04-public">
      <header className="hs04-public-brand">
        <BrandMark />
        <span className="hs04-public-brand-name">Rikkei Jobs</span>
      </header>

      {state.kind === 'loading' ? <p className="hs04-public-empty">Đang tải hồ sơ...</p> : null}

      {state.kind === 'error' ? (
        <section className="hs04-public-card">
          <Icon name="alert-circle" size={28} aria-hidden />
          <h1 className="hs04-public-title">Không mở được hồ sơ</h1>
          <p className="hs04-public-text">{state.message}</p>
        </section>
      ) : null}

      {state.kind === 'ready' && !state.profile.publicVisible ? (
        <section className="hs04-public-card" aria-live="polite">
          <Icon name="eye-off" size={28} aria-hidden />
          <h1 className="hs04-public-title">Hồ sơ không công khai</h1>
          <p className="hs04-public-text">
            Ứng viên hiện đã tắt chia sẻ hồ sơ năng lực. Nếu bạn cần xem thông tin, vui lòng liên hệ
            trực tiếp với ứng viên.
          </p>
        </section>
      ) : null}

      {state.kind === 'ready' && state.profile.publicVisible ? (
        <article className="hs04-public-card hs04-public-card-wide">
          <header className="hs04-public-head">
            <div>
              <h1 className="hs04-public-title">{state.profile.fullName}</h1>
              {state.profile.headline ? (
                <p className="hs04-public-headline">{state.profile.headline}</p>
              ) : null}
            </div>
            <span className="hs04-public-verified">
              <Icon name="shield-check" size={16} aria-hidden />
              Hồ sơ đã xác thực
            </span>
          </header>

          {state.profile.summary ? (
            <p className="hs04-public-text">{state.profile.summary}</p>
          ) : null}

          <section className="hs04-public-section" aria-labelledby="hs04-public-skills">
            <h2 id="hs04-public-skills" className="hs04-public-section-title">
              Kỹ năng đã xác thực
            </h2>
            {state.profile.verifiedSkills.length === 0 ? (
              <p className="hs04-public-text">Chưa có kỹ năng nào được xác thực.</p>
            ) : (
              <ul className="hs04-public-skills">
                {state.profile.verifiedSkills.map((skill) => (
                  <li key={skill.code} className="hs04-public-skill">
                    <span className="hs04-public-skill-name">{skill.name}</span>
                    <span className="hs04-public-skill-code">{skill.code}</span>
                    <span className="hs04-public-skill-score">
                      {skill.score} · {levelLabel(skill.level)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="hs04-public-section" aria-labelledby="hs04-public-internships">
            <h2 id="hs04-public-internships" className="hs04-public-section-title">
              Thực tập IOC đã xác thực
            </h2>
            {state.profile.internships.length === 0 ? (
              <p className="hs04-public-text">Chưa có đợt thực tập nào được xác thực.</p>
            ) : (
              <ul className="hs04-public-internships">
                {state.profile.internships.map((internship, index) => (
                  <li key={`${internship.batchName}-${index}`} className="hs04-public-internship">
                    <span className="hs04-public-internship-name">{internship.batchName}</span>
                    <span className="hs04-public-internship-meta">
                      {[internship.topicName, internship.groupName, internship.period]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </article>
      ) : null}

      <footer className="hs04-public-foot">
        Hồ sơ năng lực được xác thực bởi Rikkei Jobs · Thông tin hiển thị giới hạn ở dữ liệu đã
        kiểm chứng.
      </footer>
    </main>
  );
};

export default PublicProfilePage;
