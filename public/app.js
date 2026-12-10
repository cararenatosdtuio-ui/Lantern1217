'use strict';

const state = { user: null, csrf: '', robloxConfigured: false, minLiveFollowers: 100, placeId: null, isAdmin: false, maxLiveViewers: 3, maxUploadBytes: 1024 * 1024 * 1024, maxVideoDurationSeconds: 1800, robloxRedirectUri: '', persistentStorageConfigured: false, page: 'home', lives: [], videos: [], creators: [] };
let liveChatSource = null;
let currentLiveHls = null;
let momentFeedObserver = null;
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
const profileLink = id => `https://www.roblox.com/users/${encodeURIComponent(id)}/profile`;
const avatar = (url, sizeClass = '') => `<img class="avatar ${sizeClass}" src="${esc(url || '')}" alt="" onerror="this.style.visibility='hidden'">`;

async function api(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body && !(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes((options.method || 'GET').toUpperCase())) headers['x-csrf-token'] = state.csrf;
  const response = await fetch(url, { credentials: 'same-origin', ...options, headers });
  const type = response.headers.get('content-type') || '';
  const data = type.includes('application/json') ? await response.json() : await response.text();
  if (!response.ok) throw new Error(data?.error || (typeof data === 'string' ? data : `요청 실패 (${response.status})`));
  return data;
}
function toast(message, kind = 'ok') {
  const node = document.createElement('div');
  node.className = `toast ${kind === 'error' ? 'error' : ''}`;
  node.textContent = message;
  $('#toastRegion').append(node);
  setTimeout(() => node.remove(), 3800);
}
function setPage(page) {
  state.page = page;
  $$('.page').forEach(el => el.classList.toggle('active', el.id === `page-${page}`));
  $$('[data-page]').forEach(el => el.classList.toggle('active', el.dataset.page === page && (el.classList.contains('nav-link') || el.classList.contains('side-link'))));
  if (page !== 'moments') {
    if (momentFeedObserver) { momentFeedObserver.disconnect(); momentFeedObserver = null; }
    $$('.moment-feed-video').forEach(video => video.pause());
  }
  if (page === 'live') loadLives();
  if (page === 'moments') loadVideos('momentGrid');
  if (page === 'creators') loadCreators();
  if (page === 'effects') loadSpawnEffects();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function stopModalResources() {
  if (window.__lanternUploadCleanup) { window.__lanternUploadCleanup(); window.__lanternUploadCleanup = null; }
  if (window.__lanternLiveCleanup) { const cleanup = window.__lanternLiveCleanup; window.__lanternLiveCleanup = null; cleanup(); }
  if (liveChatSource) { liveChatSource.close(); liveChatSource = null; }
  if (currentLiveHls) { currentLiveHls.destroy(); currentLiveHls = null; }
}
function showModal(html) {
  stopModalResources();
  $$('.moment-feed-video').forEach(video => video.pause());
  $('#modalContent').innerHTML = html;
  $('#modalBackdrop').classList.remove('hidden');
}
function closeModal() {
  stopModalResources();
  $('#modalBackdrop').classList.add('hidden');
  $('#modalContent').innerHTML = '';
  resumeMomentFeed();
}
function showRobloxSetup() {
  const redirectUri = state.robloxRedirectUri || `${location.origin}/auth/roblox/callback`;
  showModal(`<div class="eyebrow">ONE-TIME ROBLOX SETUP</div><h2>Roblox 연결 준비</h2>
    <p class="modal-sub">이 부분은 LANTERN 코드 오류가 아니에요. Roblox가 앱마다 Client ID를 발급하므로, 앱 소유자가 Creator Hub에서 한 번 등록해야 해요. 제가 사용자 계정에 대신 로그인하거나 ID를 발급받을 수는 없습니다.</p>
    <ol class="setup-steps"><li>Roblox Creator Hub에서 <strong>OAuth 2.0 Apps</strong>를 열고 <strong>Create App</strong>을 누르세요.</li><li>계정 연결 목적의 앱으로 등록하고 <strong>openid</strong>, <strong>profile</strong> 권한을 선택하세요.</li><li>아래 Redirect URL을 그대로 등록하세요.</li><li>발급된 <strong>Client ID</strong>만 호스팅 환경 변수 <code>ROBLOX_CLIENT_ID</code>에 넣으면 됩니다. 이 앱은 PKCE를 사용하므로 공개 클라이언트에서는 Client Secret이 필수가 아닙니다.</li></ol>
    <div class="setup-redirect"><code id="oauthRedirectValue">${esc(redirectUri)}</code><button class="btn btn-outline" id="copyOauthRedirect">URL 복사</button></div>
    <p class="modal-sub">Client Secret을 발급받았더라도 공개 채팅이나 GitHub에 올리지 마세요. 서버 환경 변수에만 저장하세요.</p>
    <div class="modal-actions"><a class="btn btn-primary" href="https://create.roblox.com/dashboard/credentials?activeTab=OAuthTab" target="_blank" rel="noreferrer">Creator Hub 열기 ↗</a><button class="btn btn-outline" id="modalCancel">닫기</button></div>`);
  $('#copyOauthRedirect')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(redirectUri); toast('Redirect URL을 복사했어요.'); }
    catch { toast('URL 복사에 실패했어요. 주소를 직접 선택해 복사해 주세요.', 'error'); }
  });
  $('#modalCancel')?.addEventListener('click', closeModal);
}
function requireLogin(message = '이 기능을 사용하려면 Roblox 계정으로 로그인하세요.') {
  if (state.user) return true;
  showModal(`<div class="eyebrow">ROBLOX ACCOUNT</div><h2>Roblox 계정 연결</h2><p class="modal-sub">${esc(message)}</p><p class="modal-sub">로그인은 Roblox OAuth 공식 인증 화면에서 진행되며, 비밀번호나 보안 쿠키를 LANTERN에 입력하지 않습니다.</p><div class="modal-actions"><button class="btn btn-primary" id="modalLogin">Roblox 로그인 ↗</button><button class="btn btn-outline" id="modalCancel">닫기</button></div>`);
  $('#modalLogin').addEventListener('click', () => { if (!state.robloxConfigured) showRobloxSetup(); else window.location.href = '/auth/roblox'; });
  $('#modalCancel').addEventListener('click', closeModal);
  return false;
}
function updateHeader() {
  $('#loginBtn').classList.toggle('hidden', Boolean(state.user));
  $('#userMenu').classList.toggle('hidden', !state.user);
  $('#adminLink').classList.toggle('hidden', !state.isAdmin);
  if (state.user) {
    $('#userDisplayName').textContent = state.user.displayName;
    if (state.user.avatarUrl) $('#userAvatar').src = state.user.avatarUrl;
    else $('#userAvatar').removeAttribute('src');
  }
}

function liveCard(item) {
  const creatorName = item.creator.displayName || item.creator.username || 'Roblox Creator';
  const initials = esc((creatorName.trim()[0] || 'L').toUpperCase());
  const modeLabel = item.transport === 'rtmp' ? 'OBS 라이브' : '사이트 화면 방송';
  const effectTag = item.spawnEffect ? `<span class="live-reward-chip">✧ ${esc(item.spawnEffect.name)}</span>` : '';
  const viewerLabel = `${Number(item.viewerCount || 0).toLocaleString()}명 시청 중`;
  return `<article class="video-card live-video-card" data-open-live="${esc(item.id)}" tabindex="0" role="button" aria-label="${esc(item.title)} 라이브 시청">
    <div class="video-thumb live-thumb">
      <div class="thumb-backdrop live-backdrop"><div class="thumb-orb"></div><div class="thumb-avatar">${item.creator.avatarUrl ? avatar(item.creator.avatarUrl) : `<span>${initials}</span>`}</div><div class="thumb-caption"><span class="thumb-kicker">LANTERN LIVE</span><strong>${esc(creatorName)}</strong><small>${esc(modeLabel)}</small>${effectTag}</div></div>
      <span class="video-badge live-badge"><i></i> LIVE</span><span class="video-duration">${esc(viewerLabel)}</span>
    </div>
    <div class="video-card-info">${item.creator.avatarUrl ? avatar(item.creator.avatarUrl, 'video-channel-avatar') : `<span class="avatar video-channel-avatar initials-avatar">${initials}</span>`}<div class="video-card-copy"><h3>${esc(item.title)}</h3><p class="video-channel-name">${esc(creatorName)}</p><p class="video-card-meta">${esc(modeLabel)} · ${esc(viewerLabel)}</p></div></div>
  </article>`;
}
function momentCard(item) {
  const sourceLabel = item.source === 'roblox_capture' ? 'ROBLOX' : 'VIDEO';
  const creatorName = item.creator.displayName || item.creator.username || 'LANTERN Creator';
  const initials = esc((creatorName.trim()[0] || 'L').toUpperCase());
  const media = item.mediaUrl ? `<video class="moment-media" src="${esc(item.mediaUrl)}" muted playsinline preload="metadata"></video>` : '';
  return `<article class="video-card moment-card" data-open-video="${esc(item.id)}" tabindex="0" role="button" aria-label="${esc(item.title)} 영상 보기">
    <div class="video-thumb moment-thumb">${media}<div class="thumb-fallback"><span class="thumb-fallback-mark">▶</span><span>${esc(sourceLabel)}</span></div><span class="video-duration">MOMENTS</span><span class="play-hover">▶</span><span class="moment-source">${sourceLabel}</span></div>
    <div class="video-card-info">${item.creator.avatarUrl ? avatar(item.creator.avatarUrl, 'video-channel-avatar') : `<span class="avatar video-channel-avatar initials-avatar">${initials}</span>`}<div class="video-card-copy"><h3>${esc(item.title)}</h3><p class="video-channel-name">${esc(creatorName)}</p><p class="video-card-meta">좋아요 ${Number(item.likes || 0).toLocaleString()}개</p></div></div>
  </article>`;
}
function momentFeedCard(item) {
  const creatorName = item.creator.displayName || item.creator.username || 'Roblox 사용자';
  const username = item.creator.username || 'roblox';
  const ownVideo = state.user && String(state.user.userId) === String(item.creator.userId);
  const description = item.description || item.title || '';
  return `<article class="moment-feed-slide" data-moment-slide data-moment-id="${esc(item.id)}">
    <video class="moment-feed-video" src="${esc(item.mediaUrl)}" playsinline muted loop preload="metadata" aria-label="${esc(item.title)}"></video>
    <div class="moment-feed-shade"></div>
    <div class="moment-feed-copy"><span class="moment-feed-tag">LANTERN MOMENTS</span><strong>${esc(item.title)}</strong><p>${esc(description)}</p><button class="moment-feed-creator" data-profile="${esc(item.creator.userId)}">${esc(creatorName)} <span>@${esc(username)}</span></button></div>
    <div class="moment-feed-rail">
      <button type="button" class="moment-feed-action ${item.liked ? 'active' : ''}" data-moment-action="like" data-moment-id="${esc(item.id)}" aria-label="좋아요"><span class="moment-action-icon">${item.liked ? '♥' : '♡'}</span><small data-moment-likes="${esc(item.id)}">${Number(item.likes || 0).toLocaleString()}</small></button>
      <button type="button" class="moment-feed-action" data-moment-action="comments" data-moment-id="${esc(item.id)}" aria-label="댓글"><span class="moment-action-icon">▤</span><small data-moment-comments="${esc(item.id)}">${Number(item.comments || 0).toLocaleString()}</small></button>
      ${ownVideo ? '' : `<button type="button" class="moment-feed-action ${item.isFollowingCreator ? 'active' : ''}" data-moment-action="follow" data-moment-id="${esc(item.id)}" aria-label="크리에이터 팔로우"><span class="moment-action-icon">${item.isFollowingCreator ? '✓' : '＋'}</span><small data-moment-follow="${esc(item.id)}">${item.isFollowingCreator ? '팔로잉' : '팔로우'}</small></button>`}
      <button type="button" class="moment-feed-action" data-moment-action="share" data-moment-id="${esc(item.id)}" aria-label="공유"><span class="moment-action-icon">↗</span><small>공유</small></button>
      <button type="button" class="moment-feed-action" data-moment-action="volume" data-moment-id="${esc(item.id)}" aria-label="소리 켜기"><span class="moment-action-icon" data-moment-volume="${esc(item.id)}">◖</span><small>소리</small></button>
      <button type="button" class="moment-feed-action" data-moment-action="report" data-moment-id="${esc(item.id)}" aria-label="신고"><span class="moment-action-icon">⋯</span><small>신고</small></button>
    </div>
    <span class="moment-feed-tap-hint">화면을 눌러 재생 / 일시정지</span>
  </article>`;
}
function observeMomentFeed() {
  const feed = $('#momentGrid');
  if (!feed) return;
  if (momentFeedObserver) momentFeedObserver.disconnect();
  const videos = $$('.moment-feed-video', feed);
  videos.forEach(video => { video.pause(); video.muted = true; });
  if (!('IntersectionObserver' in window)) {
    videos[0]?.play().catch(() => {});
    return;
  }
  momentFeedObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const video = entry.target;
      if (entry.isIntersecting && entry.intersectionRatio >= 0.6 && state.page === 'moments' && $('#modalBackdrop').classList.contains('hidden')) {
        video.play().catch(() => {});
      } else video.pause();
    }
  }, { root: feed, threshold: [0, 0.6, 0.85] });
  videos.forEach(video => momentFeedObserver.observe(video));
}
function resumeMomentFeed() {
  if (state.page !== 'moments' || !$('#modalBackdrop').classList.contains('hidden')) return;
  const feed = $('#momentGrid');
  if (!feed) return;
  const active = $$('.moment-feed-slide', feed).find(slide => {
    const rect = slide.getBoundingClientRect();
    return rect.top < window.innerHeight && rect.bottom > 0;
  });
  const video = active?.querySelector('video');
  if (video) video.play().catch(() => {});
}

async function loadLives() {
  try {
    const data = await api('/api/live'); state.lives = data.items || [];
    $('#liveGrid').innerHTML = state.lives.length ? state.lives.map(liveCard).join('') : '<div class="empty-state">아직 진행 중인 방송이 없어요. 첫 방송을 시작해 보세요.</div>';
    $('#homeLiveGrid').innerHTML = state.lives.slice(0, 3).length ? state.lives.slice(0, 3).map(liveCard).join('') : '<div class="empty-state">현재 라이브가 없습니다. 가장 먼저 방송을 시작해 보세요.</div>';
    $('#statLive').textContent = String(state.lives.length).padStart(2, '0');
    if ($('#liveCountLabel')) $('#liveCountLabel').textContent = `${state.lives.length.toLocaleString()}개 방송`; 
  } catch (err) { toast(err.message, 'error'); }
}
async function loadVideos(target = 'homeMomentGrid') {
  try {
    const data = await api('/api/videos', { cache: 'no-store' }); state.videos = data.items || [];
    const html = state.videos.length ? state.videos.map(momentCard).join('') : '<div class="empty-state">아직 공개된 Moments가 없어요. 첫 영상을 업로드해 보세요.</div>';
    const feedHtml = state.videos.length ? state.videos.map(momentFeedCard).join('') : '<div class="empty-state">아직 공개된 Moments가 없어요. 첫 영상을 업로드해 보세요.</div>';
    $('#homeMomentGrid').innerHTML = html;
    if ($('#momentGrid')) {
      $('#momentGrid').innerHTML = feedHtml;
      observeMomentFeed();
      const hashPrefix = '#moments-';
      if (state.page === 'moments' && location.hash.startsWith(hashPrefix)) {
        const sharedId = decodeURIComponent(location.hash.slice(hashPrefix.length));
        const target = $('#momentGrid').querySelector(`[data-moment-id="${CSS.escape(sharedId)}"]`);
        if (target) {
          target.scrollIntoView({ block: 'start' });
          target.querySelector('video')?.play().catch(() => {});
        }
      }
    }
    $('#statVideos').textContent = String(state.videos.length).padStart(2, '0');
  } catch (err) { toast(err.message, 'error'); }
}
async function toggleCreatorFollow(creatorId) {
  if (!requireLogin('크리에이터를 팔로우하려면 Roblox 로그인하세요.')) return null;
  return api(`/api/creators/${encodeURIComponent(creatorId)}/follow`, { method: 'POST', body: '{}' });
}
function bindCreatorFollowButtons(root = document) {
  $$('[data-follow-creator]', root).forEach(button => {
    if (button.dataset.bound === '1') return;
    button.dataset.bound = '1';
    button.addEventListener('click', async event => {
      event.preventDefault(); event.stopPropagation();
      if (button.disabled) return;
      button.disabled = true;
      try {
        const result = await toggleCreatorFollow(button.dataset.followCreator);
        if (!result) return;
        button.dataset.following = result.following ? '1' : '0';
        button.textContent = result.following ? '팔로잉' : '팔로우';
        const count = button.closest('.creator-card')?.querySelector('[data-lantern-followers]');
        if (count) count.textContent = Number(result.followersCount).toLocaleString();
      } catch (err) { toast(err.message, 'error'); }
      finally { button.disabled = false; }
    });
  });
}

async function loadCreators(query = '') {
  try {
    const data = await api(`/api/creators${query ? `?q=${encodeURIComponent(query)}` : ''}`);
    state.creators = data.items || [];
    $('#creatorGrid').innerHTML = state.creators.length ? state.creators.map(c => `<article class="creator-card">
      <div class="creator-top">${avatar(c.avatarUrl)}<div><div class="creator-name">${esc(c.displayName)}</div><div class="creator-handle">@${esc(c.username)}</div></div></div>
      <div class="creator-stats"><span><strong>${c.followersCount == null ? '—' : Number(c.followersCount).toLocaleString()}</strong> Roblox followers</span><span><strong data-lantern-followers>${Number(c.lanternFollowersCount || 0).toLocaleString()}</strong> LANTERN followers</span></div>
      <button class="btn btn-outline" data-profile="${esc(c.userId)}">채널 보기</button>
      ${state.user && String(state.user.userId) !== String(c.userId) ? `<button class="btn btn-primary" data-follow-creator="${esc(c.userId)}" data-following="${c.isFollowing ? '1' : '0'}">${c.isFollowing ? '팔로잉' : '팔로우'}</button>` : ''}
      <a class="text-btn" href="${profileLink(c.userId)}" target="_blank" rel="noreferrer">Roblox 프로필 ↗</a>
    </article>`).join('') : '<div class="empty-state">등록된 크리에이터가 없습니다. Roblox 계정으로 로그인하면 채널이 생성됩니다.</div>';
    bindCreatorFollowButtons($('#creatorGrid'));
  } catch (err) { toast(err.message, 'error'); }
}
const rewardArtClass = art => `spawn-art-${String(art || 'gold').replace(/[^a-z0-9-]/gi, '')}`;
function rewardArt(effect, extraClass = '') {
  if (!effect) return '';
  return `<span class="spawn-art ${rewardArtClass(effect.art)} ${extraClass}"><span class="spawn-art-ring"></span><strong>${esc(effect.symbol || '✧')}</strong><i>✦</i><i>✧</i><i>·</i></span>`;
}

async function loadSpawnEffects() {
  if (!requireLogin('스폰 이펙트 보상과 내 해금 상태를 확인하려면 Roblox 계정으로 로그인하세요.')) return;
  const target = $('#spawnEffectsContent');
  if (!target) return;
  target.innerHTML = '<div class="empty-state">보상 컬렉션을 불러오는 중...</div>';
  try {
    const data = await api('/api/me/spawn-effects');
    const count = Number(data.followersCount || 0);
    const next = data.nextReward;
    const progress = next ? Math.min(100, Math.max(0, count / next.threshold * 100)) : 100;
    target.innerHTML = `
      <div class="reward-overview">
        <div class="reward-overview-main"><span class="eyebrow">CREATOR MILESTONES</span><strong>${count.toLocaleString()} <small>LANTERN 팔로워</small></strong><p>${Number(data.unlockedCount || 0)} / 15개 무료 이펙트 해금</p>
          ${next ? `<div class="reward-progress"><span style="width:${progress}%"></span></div><small>다음 보상 <b>${esc(next.name)}</b> · ${Number(next.threshold).toLocaleString()}명까지 ${(Math.max(0,next.threshold-count)).toLocaleString()}명</small>` : '<small class="reward-all-unlocked">15개 전체 해금 완료! 이후 팔로워 수에도 제한이 없습니다.</small>'}
        </div>
        <div class="reward-current">${data.selectedEffect ? rewardArt(data.selectedEffect, 'reward-art-current') : '<div class="reward-current-empty">✧</div>'}<span>LIVE 적용 중</span><strong>${esc(data.selectedEffect?.name || '선택 없음')}</strong><button class="btn btn-outline" type="button" data-select-effect="none">효과 끄기</button></div>
      </div>
      <div class="reward-grid">${data.effects.map((effect, index) => `
        <article class="reward-card ${effect.unlocked ? 'is-unlocked' : 'is-locked'} ${data.selectedEffectId === effect.id ? 'is-selected' : ''}">
          <div class="reward-card-top"><span class="reward-number">${String(index+1).padStart(2,'0')}</span><span class="reward-free">FREE</span>${effect.unlocked ? '<span class="reward-status unlocked">해금됨</span>' : '<span class="reward-status locked">잠김</span>'}</div>
          <div class="reward-card-art">${rewardArt(effect)}</div>
          <h3>${esc(effect.name)}</h3><p>${esc(effect.description)}</p>
          <div class="reward-threshold">팔로워 ${Number(effect.threshold).toLocaleString()}명</div>
          <div class="reward-card-actions"><button class="btn btn-outline" type="button" data-preview-effect="${esc(effect.id)}">미리보기</button>${effect.unlocked ? `<button class="btn btn-primary" type="button" data-select-effect="${esc(effect.id)}">${data.selectedEffectId === effect.id ? '사용 중' : 'LIVE 적용'}</button>` : '<button class="btn btn-locked" type="button" disabled>목표 달성 후 해금</button>'}</div>
        </article>`).join('')}</div>`;
    $$('[data-select-effect]', target).forEach(button => button.addEventListener('click', async () => {
      const effectId = button.dataset.selectEffect;
      button.disabled = true;
      try {
        await api('/api/me/spawn-effects/select', { method: 'POST', body: JSON.stringify({ effectId }) });
        toast(effectId === 'none' ? '현재 방송과 다음 방송의 이펙트를 껐습니다.' : '선택한 이펙트를 현재 방송과 다음 방송에 적용합니다.');
        await loadSpawnEffects();
      } catch (err) { toast(err.message, 'error'); button.disabled = false; }
    }));
    $$('[data-preview-effect]', target).forEach(button => button.addEventListener('click', () => {
      const effect = data.effects.find(item => item.id === button.dataset.previewEffect);
      if (!effect) return;
      showModal(`<div class="eyebrow">SPAWN EFFECT PREVIEW · FREE</div><h2>${esc(effect.name)}</h2><div class="reward-preview-stage">${rewardArt(effect, 'reward-art-preview')}<strong>${esc(effect.name)}</strong><span>${esc(effect.description)}</span></div><p class="moderation-note">팔로워 ${Number(effect.threshold).toLocaleString()}명 달성 보상 · ${effect.unlocked ? '해금 완료' : '아직 잠겨 있어요'} · LANTERN LIVE 화면용 효과 미리보기</p><div class="modal-actions"><button class="btn btn-outline" id="closeRewardPreview">닫기</button>${effect.unlocked ? `<button class="btn btn-primary" id="applyRewardPreview" data-effect-id="${esc(effect.id)}">LIVE 적용</button>` : ''}</div>`);
      $('#closeRewardPreview')?.addEventListener('click', closeModal);
      $('#applyRewardPreview')?.addEventListener('click', async event => {
        const id = event.currentTarget.dataset.effectId;
        try {
          await api('/api/me/spawn-effects/select', { method: 'POST', body: JSON.stringify({ effectId: id }) });
          closeModal(); toast('선택한 이펙트를 현재 방송과 다음 방송에 적용합니다.'); await loadSpawnEffects();
        } catch (err) { toast(err.message, 'error'); }
      });
    }));
  } catch (err) { target.innerHTML = `<div class="empty-state">${esc(err.message)}</div>`; }
}

async function openProfile(id) {
  try {
    const data = await api(`/api/creators/${encodeURIComponent(id)}`);
    const c = data.creator;
    const announcements = Array.isArray(data.announcements) ? data.announcements : [];
    const isOwnChannel = Boolean(state.user && String(state.user.userId) === String(c.userId));
    setPage('profile');
    $('#profileContent').innerHTML = `<div class="profile-cover"></div>
      <div class="profile-head">${avatar(c.avatarUrl)}<div class="profile-info"><h1>${esc(c.displayName)}</h1><p>@${esc(c.username)} · Roblox User ID ${esc(c.userId)}</p></div>
        <div class="profile-actions">${!isOwnChannel && state.user ? `<button class="btn btn-primary" id="followProfileCreator">${c.isFollowing ? '팔로잉' : '팔로우'}</button>` : ''}<a class="btn btn-outline" href="${profileLink(c.userId)}" target="_blank" rel="noreferrer">Roblox 프로필 ↗</a>${state.placeId ? `<a class="btn btn-outline" href="https://www.roblox.com/games/${encodeURIComponent(state.placeId)}" target="_blank" rel="noreferrer">Robux 후원 ↗</a>` : ''}</div></div>
      <div class="profile-stats"><span><strong>${Number(c.lanternFollowersCount || 0).toLocaleString()}</strong> LANTERN followers</span><span><strong>${c.followersCount == null ? '—' : Number(c.followersCount).toLocaleString()}</strong> Roblox followers</span><span><strong>${data.videos.length}</strong> Moments</span><span><strong>${data.lives.length}</strong> Live</span></div>
      ${data.spawnEffects?.selectedEffect ? `<section class="profile-spawn-reward"><div class="section-heading"><div><div class="eyebrow">CREATOR REWARD</div><h2>대표 스폰 이펙트</h2></div><span class="reward-developer">Cararenato_Studio10 · FREE</span></div><div class="profile-spawn-reward-card">${rewardArt(data.spawnEffects.selectedEffect)}<div><strong>${esc(data.spawnEffects.selectedEffect.name)}</strong><p>LANTERN 팔로워 달성 보상 · ${Number(data.spawnEffects.unlockedCount || 0)}개 해금</p><small>LANTERN LIVE 영상 화면에서 표시되는 효과</small></div></div></section>` : ''}
      <section class="channel-announcements"><div class="section-heading"><div><div class="eyebrow">CREATOR UPDATES</div><h2>채널 공지</h2></div>${isOwnChannel ? '<button class="btn btn-outline" id="writeChannelAnnouncement">＋ 공지 작성</button>' : ''}</div>
        <div class="channel-announcement-list">${announcements.length ? announcements.map(a => `<article class="channel-announcement-card"><div class="channel-announcement-head"><h3>${esc(a.title)}</h3><time class="channel-announcement-meta">${esc(a.created_at)}</time></div><p class="channel-announcement-body">${esc(a.body)}</p>${isOwnChannel ? `<div class="channel-announcement-actions"><button type="button" data-delete-announcement="${esc(a.id)}">공지 삭제</button></div>` : ''}</article>`).join('') : '<div class="empty-state">아직 등록된 채널 공지가 없습니다.</div>'}</div></section>
      <div class="section-heading"><div><div class="eyebrow">CHANNEL CONTENT</div><h2>Moments</h2></div></div>
      <div class="moment-grid">${data.videos.length ? data.videos.map(v => momentCard({ ...v, mediaUrl: `/media/${encodeURIComponent(v.id)}`, creator: c, likes: Number(v.likes || 0), liked: Boolean(v.viewer_liked), isFollowingCreator: Boolean(c.isFollowing) })).join('') : '<div class="empty-state">아직 공개된 영상이 없습니다.</div>'}</div>
      <p class="moderation-note">LANTERN 팔로우는 이 사이트 안에서 적용됩니다. Roblox 팔로우는 Roblox 프로필에서 별도로 진행할 수 있어요.</p>`;
    $('#followProfileCreator')?.addEventListener('click', async event => {
      const button = event.currentTarget; button.disabled = true;
      try { await toggleCreatorFollow(c.userId); await openProfile(c.userId); }
      catch (err) { toast(err.message, 'error'); button.disabled = false; }
    });
    $('#writeChannelAnnouncement')?.addEventListener('click', showAnnouncementComposer);
    $$('[data-delete-announcement]').forEach(button => button.addEventListener('click', async () => {
      if (!confirm('이 채널 공지를 삭제할까요?')) return;
      try { await api(`/api/channel-announcements/${encodeURIComponent(button.dataset.deleteAnnouncement)}`, { method: 'DELETE' }); toast('채널 공지를 삭제했습니다.'); await openProfile(c.userId); }
      catch (err) { toast(err.message, 'error'); }
    }));
  } catch (err) { toast(err.message, 'error'); setPage('creators'); }
}

function showCreateMenu() {
  showModal(`<div class="eyebrow">LANTERN CREATOR STUDIO</div><h2>무엇을 만들까요?</h2><p class="modal-sub">게시할 콘텐츠나 방송 작업을 선택하세요.</p>
    <div class="create-menu-options">
      <button type="button" class="create-menu-option" id="chooseCreateUpload"><span class="create-menu-icon">⇧</span><span class="create-menu-copy"><strong>영상 업로드</strong><small>기기에 저장된 MP4 · M4V · WebM · MOV 영상을 선택해 게시</small></span><span class="create-menu-arrow">›</span></button>
      <button type="button" class="create-menu-option" id="chooseCreateAnnouncement"><span class="create-menu-icon">▤</span><span class="create-menu-copy"><strong>채널 공지</strong><small>내 채널에 새 소식과 안내 글 게시</small></span><span class="create-menu-arrow">›</span></button>
      <button type="button" class="create-menu-option" id="chooseCreateLive"><span class="create-menu-icon">●</span><span class="create-menu-copy"><strong>라이브 설정 및 시작</strong><small>방송 제목과 송출 방식 설정 · Roblox 팔로워 100명 이상</small></span><span class="create-menu-arrow">›</span></button>
    </div>`);
  $('#chooseCreateUpload').addEventListener('click', () => { closeModal(); showUpload(); });
  $('#chooseCreateAnnouncement').addEventListener('click', () => { closeModal(); showAnnouncementComposer(); });
  $('#chooseCreateLive').addEventListener('click', () => { closeModal(); showStudio(); });
}

function showAnnouncementComposer() {
  if (!requireLogin('채널 공지를 작성하려면 Roblox 로그인하세요.')) return;
  showModal(`<div class="eyebrow">CHANNEL ANNOUNCEMENT</div><h2>채널 공지 작성</h2><p class="modal-sub">공지 내용은 내 채널을 방문하는 모든 사람에게 공개됩니다. 개인정보나 다른 사람의 비밀번호 등 민감한 정보를 올리지 마세요.</p>
    <form id="channelAnnouncementForm"><label class="form-label" for="announcementTitle">공지 제목</label><input class="field" id="announcementTitle" name="title" maxlength="80" required placeholder="예: 이번 주 방송 일정 안내">
      <label class="form-label" for="announcementBody">공지 내용</label><textarea class="field" id="announcementBody" name="body" maxlength="1200" rows="6" required placeholder="시청자에게 전할 소식을 작성하세요."></textarea>
      <p class="moderation-note"><span id="announcementCharCount">0</span> / 1,200자 · 게시 후 내 채널에 바로 표시됩니다.</p>
      <div class="modal-actions"><button class="btn btn-primary" type="submit">공지 게시</button><button class="btn btn-outline" type="button" id="cancelAnnouncement">취소</button></div></form>`);
  $('#announcementBody').addEventListener('input', event => { $('#announcementCharCount').textContent = String(event.target.value.length); });
  $('#cancelAnnouncement').addEventListener('click', closeModal);
  $('#channelAnnouncementForm').addEventListener('submit', async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const submit = event.currentTarget.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      await api('/api/channel-announcements', { method: 'POST', body: JSON.stringify(data) });
      closeModal(); toast('채널 공지를 게시했습니다.'); await openProfile(state.user.userId);
    } catch (err) { toast(err.message, 'error'); submit.disabled = false; }
  });
}

function openLive(item) {
  if (item.transport === 'webrtc' && !state.user) return requireLogin('사이트에서 진행하는 라이브를 시청하려면 Roblox 로그인하세요.');
  if (state.user && String(item.creator.userId) === String(state.user.userId)) return showStudio();
  const isSiteLive = item.transport === 'webrtc';
  showModal(`<div class="eyebrow">LIVE BROADCAST</div><h2>${esc(item.title)}</h2><p class="modal-sub">${esc(item.creator.displayName || item.creator.username)} · Roblox User ID ${esc(item.creator.userId)}</p>
    <div class="live-video-stage"><video id="livePlayer" class="video-player" controls autoplay playsinline></video><div id="liveChatOverlay" class="live-chat-overlay" aria-live="polite" aria-atomic="false"></div>${item.spawnEffect ? `<div class="live-spawn-effect-overlay">${rewardArt(item.spawnEffect, 'live-reward-art')}<strong>${esc(item.spawnEffect.name)}</strong><small>CREATOR MILESTONE REWARD</small></div>` : ''}</div>
    ${isSiteLive ? '<div id="siteViewerStatus" class="live-status">방송자와 직접 연결하는 중...</div>' : (item.hlsUrl ? '<div id="hlsViewerStatus" class="live-status">OBS 영상 연결 중...</div>' : '<div id="hlsViewerStatus" class="live-status">OBS 영상 서버가 아직 연결되지 않았습니다. 방송자가 미디어 서버를 실행 중인지 확인해 주세요.</div>')}
    <div class="modal-actions">${state.user && String(state.user.userId) !== String(item.creator.userId) ? `<button class="btn btn-primary" id="followLiveCreator">${item.creator.isFollowing ? '팔로잉' : '채널 팔로우'}</button>` : ''}<a class="btn btn-outline" href="${profileLink(item.creator.userId)}" target="_blank" rel="noreferrer">Roblox 프로필</a><button class="btn btn-outline" id="reportLive">방송 신고</button></div>
    <div class="live-chat-box"><div class="chat-heading">LIVE CHAT <span>COMMUNITY</span></div><div id="liveChatMessages" class="chat-messages">채팅을 불러오는 중...</div><form id="liveChatForm" class="chat-form"><input class="field" name="body" maxlength="300" placeholder="채팅에 참여하려면 로그인하세요..." required><button class="btn btn-primary" type="submit">전송</button></form></div>
    <p class="moderation-note">${isSiteLive ? '브라우저 화면 공유로 전달되는 라이브입니다.' : 'OBS Studio에서 송출한 영상이 HLS로 재생됩니다. 채팅은 LANTERN 플레이어의 게임 영상 위에 실시간 말풍선으로 표시됩니다.'} ${item.spawnEffect ? `선택된 ${esc(item.spawnEffect.name)} 보상 효과도 LANTERN 시청 화면에 표시됩니다.` : ''}</p>`);
  const video = $('#livePlayer');
  if (isSiteLive) {
    openSiteLiveViewer(item).catch(err => { const status = $('#siteViewerStatus'); if (status) status.textContent = err.message; });
  } else if (item.hlsUrl) {
    const status = $('#hlsViewerStatus');
    if (window.Hls && window.Hls.isSupported()) {
      currentLiveHls = new window.Hls({ enableWorker: true, lowLatencyMode: true, backBufferLength: 30 });
      currentLiveHls.loadSource(item.hlsUrl);
      currentLiveHls.attachMedia(video);
      currentLiveHls.on(window.Hls.Events.MANIFEST_PARSED, () => {
        if (status) status.textContent = 'OBS 실시간 영상 재생 중';
        video.play().catch(() => { if (status) status.textContent = '재생 버튼을 눌러 방송을 시청하세요.'; });
      });
      currentLiveHls.on(window.Hls.Events.ERROR, (_event, data) => {
        if (data?.fatal && status) status.textContent = `영상 연결 오류: ${data.details || data.type || 'HLS 오류'}`;
      });
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = item.hlsUrl;
      video.addEventListener('loadedmetadata', () => { if (status) status.textContent = 'OBS 실시간 영상 재생 중'; video.play().catch(() => {}); }, { once: true });
      video.addEventListener('error', () => { if (status) status.textContent = 'HLS 영상을 불러오지 못했습니다. MediaMTX 주소와 HTTPS 터널을 확인하세요.'; }, { once: true });
    } else if (status) status.textContent = '이 브라우저는 HLS 재생을 지원하지 않습니다.';
  }
  $('#reportLive').addEventListener('click', () => reportTarget('live', item.id));
  $('#followLiveCreator')?.addEventListener('click', async event => {
    const button = event.currentTarget; button.disabled = true;
    try { const result = await toggleCreatorFollow(item.creator.userId); if (result) { button.textContent = result.following ? '팔로잉' : '채널 팔로우'; item.creator.isFollowing = result.following; } }
    catch (err) { toast(err.message, 'error'); }
    finally { button.disabled = false; }
  });
  loadLiveMessages(item.id);
  liveChatSource = new EventSource(`/api/live/${encodeURIComponent(item.id)}/events`);
  liveChatSource.addEventListener('message', event => { try { appendLiveChatMessage(JSON.parse(event.data)); } catch { /* Ignore malformed chat events. */ } });
  $('#liveChatForm').addEventListener('submit', async event => {
    event.preventDefault(); if (!requireLogin('실시간 채팅을 사용하려면 로그인하세요.')) return;
    const body = new FormData(event.currentTarget).get('body');
    try { await api(`/api/live/${encodeURIComponent(item.id)}/messages`, { method: 'POST', body: JSON.stringify({ body }) }); event.currentTarget.reset(); }
    catch (err) { toast(err.message, 'error'); }
  });
}

async function openSiteLiveViewer(item) {
  const liveId = item.id;
  const status = $('#siteViewerStatus');
  let peer = null;
  let pollTimer = null;
  let heartbeatTimer = null;
  let signalCursor = 0;
  let leaving = false;
  let offerSent = false;
  const pendingLocalCandidates = [];
  const pendingRemoteCandidates = [];
  const setStatus = text => { if (status) status.textContent = text; };
  const signal = payload => api(`/api/live/${encodeURIComponent(liveId)}/signals`, { method: 'POST', body: JSON.stringify({ targetUserId: item.creator.userId, payload }) });
  const flushLocalCandidates = async () => {
    while (pendingLocalCandidates.length) await signal({ type: 'candidate', candidate: pendingLocalCandidates.shift() });
  };
  const cleanup = () => {
    if (leaving) return;
    leaving = true;
    if (pollTimer) clearInterval(pollTimer);
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    if (peer) peer.close();
    void api(`/api/live/${encodeURIComponent(liveId)}/leave`, { method: 'POST', body: '{}' }).catch(() => {});
  };
  window.__lanternLiveCleanup = cleanup;

  const joined = await api(`/api/live/${encodeURIComponent(liveId)}/join`, { method: 'POST', body: '{}' });
  if (leaving) { await api(`/api/live/${encodeURIComponent(liveId)}/leave`, { method: 'POST', body: '{}' }).catch(() => {}); return; }
  peer = new RTCPeerConnection({ iceServers: joined.iceServers, iceCandidatePoolSize: 2 });
  peer.addTransceiver('video', { direction: 'recvonly' });
  peer.addTransceiver('audio', { direction: 'recvonly' });
  peer.ontrack = event => {
    const player = $('#livePlayer');
    if (!player) return;
    if (event.streams && event.streams[0]) player.srcObject = event.streams[0];
    else {
      if (!player.srcObject) player.srcObject = new MediaStream();
      player.srcObject.addTrack(event.track);
    }
    player.play().then(() => setStatus('방송에 연결됐어요.')).catch(() => setStatus('연결됐어요. 영상의 재생 버튼을 눌러주세요.'));
  };
  peer.onicecandidate = event => {
    if (!event.candidate || leaving) return;
    const candidate = event.candidate.toJSON ? event.candidate.toJSON() : event.candidate;
    if (!offerSent) pendingLocalCandidates.push(candidate);
    else void signal({ type: 'candidate', candidate }).catch(() => {});
  };
  peer.onconnectionstatechange = () => {
    if (peer.connectionState === 'connected') setStatus(`방송 연결 완료 · 시청자 ${joined.viewerCount}명`);
    else if (peer.connectionState === 'failed') setStatus(joined.turnAvailable
      ? '네트워크 연결에 실패했어요. 방송자와 시청자가 다른 네트워크인지 확인하고 다시 접속해 주세요.'
      : '네트워크 직접 연결에 실패했어요. 현재 사이트에 TURN 중계 서버가 연결되지 않았습니다.');
    else if (peer.connectionState === 'disconnected') setStatus('네트워크 재연결을 시도하고 있어요...');
  };
  peer.onicecandidateerror = event => {
    setStatus(`네트워크 후보 확인 실패 (${event.errorCode || 'ICE'}). 연결을 계속 시도합니다.`);
  };
  const offer = await peer.createOffer();
  await peer.setLocalDescription(offer);
  await signal({ type: 'offer', sdp: peer.localDescription.sdp });
  offerSent = true;
  await flushLocalCandidates();

  let pollBusy = false;
  const poll = async () => {
    if (pollBusy || leaving) return;
    pollBusy = true;
    try {
      const data = await api(`/api/live/${encodeURIComponent(liveId)}/signals?after=${signalCursor}`);
      for (const item of data.items || []) {
        signalCursor = Math.max(signalCursor, Number(item.id) || 0);
        const message = item.payload;
        if (message.type === 'answer' && !peer.currentRemoteDescription) {
          await peer.setRemoteDescription(message);
          while (pendingRemoteCandidates.length) await peer.addIceCandidate(pendingRemoteCandidates.shift());
        } else if (message.type === 'candidate') {
          if (peer.remoteDescription) await peer.addIceCandidate(message.candidate);
          else pendingRemoteCandidates.push(message.candidate);
        }
      }
    } catch (err) {
      if (!leaving && status) setStatus(err.message || '방송 신호를 기다리고 있어요...');
    } finally { pollBusy = false; }
  };
  pollTimer = setInterval(poll, 1000);
  heartbeatTimer = setInterval(() => api(`/api/live/${encodeURIComponent(liveId)}/heartbeat`, { method: 'POST', body: '{}' }).catch(() => {}), 12_000);
  await poll();
}

function openSiteBroadcastStudio(live) {
  showModal(`<div class="eyebrow">LANTERN BROWSER LIVE</div><h2>사이트에서 바로 방송</h2>
    <p class="modal-sub">Roblox 게임 창을 선택하면 이 사이트가 화면을 직접 방송합니다. 외부 방송 프로그램이나 스트림 키는 필요하지 않습니다.</p>
    <div class="live-video-stage"><video id="siteHostPreview" class="video-player" autoplay muted playsinline></video><div id="siteHostChatOverlay" class="live-chat-overlay" aria-live="polite" aria-atomic="false"></div></div>
    <div id="siteHostStatus" class="live-status">방송 방이 만들어졌어요. 아래 버튼을 눌러 Roblox 게임 창을 선택하세요.</div>
    <div class="stream-details"><strong>방송 정보</strong><p class="moderation-note">${esc(live.title)} · 최대 동시 시청 ${Number(live.maxViewers || state.maxLiveViewers)}명</p><p class="moderation-note">시청자 채팅은 방송 영상 위에 실시간 말풍선으로 표시됩니다.</p><p class="moderation-note">화면 선택 창에서 <strong>Roblox 게임 창</strong>을 고르세요. 게임 소리 공유 옵션이 보이면 함께 켜 주세요. 마이크 권한을 허용하지 않아도 화면 방송은 시작할 수 있습니다.</p></div>
    <div class="site-live-controls"><button class="btn btn-primary" id="startScreenLive">Roblox 게임 화면 공유로 방송 시작</button></div>
    <div class="modal-actions"><button class="btn btn-outline" id="endSiteLive">방송 종료</button></div>
    <p class="moderation-note">Roblox 게임 창을 선택해 주세요. 채팅 오버레이는 LANTERN 시청 화면의 게임 영상 위에 표시됩니다. Roblox 게임 클라이언트 자체 화면에 직접 삽입되는 것은 아닙니다. HTTPS 환경이 필요하고, 브라우저 탭을 닫거나 화면 공유를 중지하면 방송이 종료됩니다.</p>`);

  const peers = new Map();
  const pendingRemoteByViewer = new Map();
  let localStream = null;
  let screenStream = null;
  let micStream = null;
  let audioContext = null;
  let pollTimer = null;
  let heartbeatTimer = null;
  let signalCursor = 0;
  let pollBusy = false;
  let closed = false;
  let started = false;
  let iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
  let turnAvailable = false;
  const maxViewers = Number(live.maxViewers || state.maxLiveViewers || 3);
  const setStatus = text => { const node = $('#siteHostStatus'); if (node) node.textContent = text; };
  liveChatSource = new EventSource(`/api/live/${encodeURIComponent(live.id)}/events`);
  liveChatSource.addEventListener('message', event => {
    try { appendLiveFloatingMessage('siteHostChatOverlay', JSON.parse(event.data)); }
    catch { /* Ignore malformed chat frames. */ }
  });
  const sendSignal = (targetUserId, payload) => api(`/api/live/${encodeURIComponent(live.id)}/signals`, { method: 'POST', body: JSON.stringify({ targetUserId, payload }) });
  const stopMedia = () => {
    if (localStream) localStream.getTracks().forEach(track => track.stop());
    if (screenStream) screenStream.getTracks().forEach(track => track.stop());
    if (micStream) micStream.getTracks().forEach(track => track.stop());
    if (audioContext) { void audioContext.close().catch(() => {}); audioContext = null; }
    localStream = null; screenStream = null; micStream = null;
    const preview = $('#siteHostPreview');
    if (preview) preview.srcObject = null;
  };
  const stopPeers = () => {
    for (const entry of peers.values()) entry.pc.close();
    peers.clear(); pendingRemoteByViewer.clear();
  };
  const stopResources = () => {
    if (pollTimer) clearInterval(pollTimer);
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    stopPeers(); stopMedia();
  };
  const stopServerSession = async () => {
    if (closed) return;
    closed = true; stopResources();
    if (liveChatSource) { liveChatSource.close(); liveChatSource = null; }
  if (currentLiveHls) { currentLiveHls.destroy(); currentLiveHls = null; }
    try { await api(`/api/live/${encodeURIComponent(live.id)}/end`, { method: 'POST', body: '{}' }); } catch {}
    await loadLives();
  };
  window.__lanternLiveCleanup = () => { void stopServerSession(); };

  async function sendLocalIce(viewerId, entry) {
    while (entry.pendingLocal.length && !closed) {
      const candidate = entry.pendingLocal.shift();
      await sendSignal(viewerId, { type: 'candidate', candidate });
    }
  }
  async function receiveOffer(fromUserId, message) {
    if (!localStream || closed) return;
    const old = peers.get(fromUserId);
    if (old) { old.pc.onconnectionstatechange = null; old.pc.close(); peers.delete(fromUserId); }
    const pc = new RTCPeerConnection({ iceServers, iceCandidatePoolSize: 2 });
    const entry = { pc, pendingLocal: [], pendingRemote: [], answerSent: false };
    peers.set(fromUserId, entry);
    localStream.getTracks().forEach(track => pc.addTrack(track, localStream));
    pc.onicecandidate = event => {
      if (!event.candidate || closed) return;
      const candidate = event.candidate.toJSON ? event.candidate.toJSON() : event.candidate;
      if (!entry.answerSent) entry.pendingLocal.push(candidate);
      else void sendSignal(fromUserId, { type: 'candidate', candidate }).catch(() => {});
    };
    pc.onconnectionstatechange = () => {
      const connected = [...peers.values()].filter(value => value.pc.connectionState === 'connected').length;
      if (pc.connectionState === 'failed') {
        setStatus(turnAvailable
          ? `시청자 ${fromUserId} 연결 실패 · 다른 네트워크에서 다시 접속해 주세요.`
          : '시청자 연결 실패 · TURN 중계 서버가 설정되지 않아 일부 네트워크에서 연결이 막힐 수 있습니다.');
      } else {
        setStatus(`사이트 방송 송출 중 · 연결된 시청자 ${connected}/${maxViewers}명`);
      }
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') peers.delete(fromUserId);
    };
    pc.onicecandidateerror = event => {
      setStatus(`시청자 네트워크 후보 확인 실패 (${event.errorCode || 'ICE'}).`);
    };
    await pc.setRemoteDescription(message);
    const pendingRemote = pendingRemoteByViewer.get(fromUserId) || [];
    for (const candidate of pendingRemote) await pc.addIceCandidate(candidate);
    pendingRemoteByViewer.delete(fromUserId);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await sendSignal(fromUserId, { type: 'answer', sdp: pc.localDescription.sdp });
    entry.answerSent = true;
    await sendLocalIce(fromUserId, entry);
  }
  async function pollSignals() {
    if (pollBusy || closed || !started) return;
    pollBusy = true;
    try {
      const data = await api(`/api/live/${encodeURIComponent(live.id)}/signals?after=${signalCursor}`);
      for (const item of data.items || []) {
        signalCursor = Math.max(signalCursor, Number(item.id) || 0);
        if (item.payload.type === 'offer') {
          await receiveOffer(String(item.fromUserId), item.payload);
        } else if (item.payload.type === 'candidate') {
          const viewerId = String(item.fromUserId);
          const entry = peers.get(viewerId);
          if (entry && entry.pc.remoteDescription) await entry.pc.addIceCandidate(item.payload.candidate);
          else {
            const pending = pendingRemoteByViewer.get(viewerId) || [];
            pending.push(item.payload.candidate); pendingRemoteByViewer.set(viewerId, pending);
          }
        }
      }
      const connected = [...peers.values()].filter(value => value.pc.connectionState === 'connected').length;
      setStatus(`사이트 방송 송출 중 · 연결된 시청자 ${connected}/${maxViewers}명`);
    } catch (err) { if (!closed) setStatus(`연결 신호 확인 중: ${err.message}`); }
    finally { pollBusy = false; }
  }
  async function beginCapture() {
    if (started || closed) return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getDisplayMedia) return toast('화면 방송은 HTTPS 웹사이트에서만 사용할 수 있어요.', 'error');
    const screenButton = $('#startScreenLive');
    if (screenButton) screenButton.disabled = true;
    try {
      screenStream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 30, max: 30 } }, audio: true, preferCurrentTab: false, selfBrowserSurface: 'exclude', systemAudio: 'include' });
      try { micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false }); }
      catch { micStream = new MediaStream(); toast('마이크 권한이 없어 게임 화면만 방송합니다.'); }
      const capturedAudio = [...screenStream.getAudioTracks(), ...micStream.getAudioTracks()];
      let outgoingAudio = capturedAudio;
      if (capturedAudio.length > 1) {
        audioContext = new AudioContext();
        const destination = audioContext.createMediaStreamDestination();
        for (const track of capturedAudio) {
          const source = audioContext.createMediaStreamSource(new MediaStream([track]));
          source.connect(destination);
        }
        await audioContext.resume();
        outgoingAudio = destination.stream.getAudioTracks();
      }
      localStream = new MediaStream([...screenStream.getVideoTracks(), ...outgoingAudio]);
      const screenTrack = screenStream.getVideoTracks()[0];
      screenTrack.addEventListener('ended', () => { if (!closed) { toast('화면 공유가 중지되어 방송을 종료합니다.'); void stopServerSession(); } }, { once: true });
      const preview = $('#siteHostPreview');
      if (preview) preview.srcObject = localStream;
      const startedLive = await api(`/api/live/${encodeURIComponent(live.id)}/start`, { method: 'POST', body: '{}' });
      iceServers = startedLive.iceServers || iceServers;
      turnAvailable = Boolean(startedLive.turnAvailable);
      started = true;
      await api(`/api/live/${encodeURIComponent(live.id)}/heartbeat`, { method: 'POST', body: '{}' });
      pollTimer = setInterval(pollSignals, 1000);
      heartbeatTimer = setInterval(() => api(`/api/live/${encodeURIComponent(live.id)}/heartbeat`, { method: 'POST', body: '{}' }).catch(() => {}), 12_000);
      setStatus(turnAvailable
        ? '사이트 방송 송출 중 · 안정적인 중계 연결 준비 완료 · 시청자 대기 중'
        : '사이트 방송 송출 중 · 직접 연결 대기 중 (TURN 중계 미설정)');
      await pollSignals();
      toast('LANTERN LIVE에서 방송을 시작했어요.');
      await loadLives();
    } catch (err) {
      stopMedia();
      if (screenButton) screenButton.disabled = false;
      setStatus(`방송 시작 실패: ${err.message || '브라우저 권한 또는 서버 연결을 확인하세요.'}`);
      toast(err.message || '카메라 또는 마이크를 사용할 수 없습니다.', 'error');
    }
  }
  $('#startScreenLive').addEventListener('click', () => beginCapture());
  $('#endSiteLive').addEventListener('click', async () => {
    await stopServerSession();
    window.__lanternLiveCleanup = null;
    closeModal();
    toast('사이트 방송을 종료했습니다.');
  });
}

function appendLiveFloatingMessage(containerId, message) {
  const overlay = $(`#${containerId}`);
  if (!overlay || !message || message.id == null) return;
  const id = String(message.id);
  if (Array.from(overlay.children).some(child => child.dataset.messageId === id)) return;

  const item = document.createElement('div');
  item.className = 'live-floating-message';
  item.dataset.messageId = id;
  const name = document.createElement('strong');
  name.textContent = String(message.display_name || message.displayName || message.username || 'Roblox 사용자').slice(0, 36);
  const body = document.createElement('span');
  body.textContent = String(message.body || '').slice(0, 300);
  item.append(name, body);
  overlay.append(item);
  while (overlay.children.length > 5) overlay.firstElementChild.remove();
  window.setTimeout(() => item.remove(), 8200);
}

function appendLiveChatMessage(message) {
  appendLiveFloatingMessage('liveChatOverlay', message);
  const box = $('#liveChatMessages');
  if (!box || !message?.id || box.querySelector(`[data-message-id="${String(message.id)}"]`)) return;
  const atBottom = box.scrollTop + box.clientHeight >= box.scrollHeight - 24;
  box.querySelector('.moderation-note')?.remove();
  const row = document.createElement('div');
  row.className = 'chat-message'; row.dataset.messageId = String(message.id);
  row.innerHTML = `<strong>${esc(message.display_name || message.displayName || message.username || 'Roblox 사용자')}</strong><span>${esc(message.body)}</span>`;
  box.append(row);
  while (box.children.length > 100) box.firstElementChild.remove();
  if (atBottom) box.scrollTop = box.scrollHeight;
}
async function loadLiveMessages(liveId) {
  try {
    const data = await api(`/api/live/${encodeURIComponent(liveId)}/messages`);
    const box = $('#liveChatMessages'); if (!box) return;
    box.innerHTML = data.items.length ? data.items.map(m => `<div class="chat-message" data-message-id="${esc(m.id)}"><strong>${esc(m.display_name)}</strong><span>${esc(m.body)}</span></div>`).join('') : '<p class="moderation-note">첫 메시지를 남겨보세요.</p>';
    box.scrollTop = box.scrollHeight;
  } catch (err) { const box = $('#liveChatMessages'); if (box) box.textContent = err.message; }
}
async function openVideo(item) {
  showModal(`<div class="eyebrow">MOMENTS</div><h2>${esc(item.title)}</h2><p class="modal-sub">${esc(item.creator.displayName || item.creator.username)}</p>
    <video class="video-player" controls playsinline src="${esc(item.mediaUrl)}"></video>
    <p class="modal-sub">${esc(item.description || '')}</p>
    <div class="modal-actions"><button class="btn btn-primary" id="likeVideo">${item.liked ? '♥' : '♡'} 좋아요 · ${Number(item.likes || 0)}</button>${state.user && String(state.user.userId) !== String(item.creator.userId) ? `<button class="btn btn-outline" id="followVideoCreator">${item.isFollowingCreator ? '팔로잉' : '채널 팔로우'}</button>` : ''}<button class="btn btn-outline" id="openCreator">크리에이터</button><button class="btn btn-outline" id="reportVideo">신고</button></div>
    <div style="margin-top:20px"><label class="form-label">댓글</label><div id="commentList" class="comment-list">불러오는 중...</div>
    <form id="commentForm"><input class="field" name="body" maxlength="500" placeholder="응원 댓글 남기기..." required><div style="margin-top:8px;text-align:right"><button class="btn btn-outline" type="submit">댓글 등록</button></div></form></div>`);
  $('.modal')?.classList.add('video-watch-modal');
  $('#likeVideo').addEventListener('click', async () => {
    if (!requireLogin('좋아요를 누르려면 Roblox 로그인하세요.')) return;
    try { const result = await api(`/api/videos/${encodeURIComponent(item.id)}/like`, { method: 'POST', body: '{}' }); $('#likeVideo').textContent = `${result.liked ? '♥' : '♡'} 좋아요 · ${result.likes}`; item.liked = result.liked; item.likes = result.likes; }
    catch (err) { toast(err.message, 'error'); }
  });
  $('#followVideoCreator')?.addEventListener('click', async event => {
    const button = event.currentTarget; button.disabled = true;
    try { const result = await toggleCreatorFollow(item.creator.userId); if (result) { button.textContent = result.following ? '팔로잉' : '채널 팔로우'; item.isFollowingCreator = result.following; } }
    catch (err) { toast(err.message, 'error'); }
    finally { button.disabled = false; }
  });
  $('#openCreator').addEventListener('click', () => { closeModal(); openProfile(item.creator.userId); });
  $('#reportVideo').addEventListener('click', () => reportTarget('video', item.id));
  $('#commentForm').addEventListener('submit', async event => {
    event.preventDefault(); if (!requireLogin('댓글을 작성하려면 Roblox 로그인하세요.')) return;
    const body = new FormData(event.currentTarget).get('body');
    const submit = event.currentTarget.querySelector('button[type="submit"]');
    if (submit) submit.disabled = true;
    try {
      await api(`/api/videos/${encodeURIComponent(item.id)}/comments`, { method: 'POST', body: JSON.stringify({ body }) });
      event.currentTarget.reset();
      item.comments = Number(item.comments || 0) + 1;
      await loadComments(item.id);
      const feedCount = $(`[data-moment-comments="${CSS.escape(item.id)}"]`);
      if (feedCount) feedCount.textContent = Number(item.comments).toLocaleString();
      toast('댓글이 등록되어 바로 표시되었습니다.');
    } catch (err) { toast(err.message, 'error'); }
    finally { if (submit) submit.disabled = false; }
  });
  loadComments(item.id);
}
async function loadComments(id) {
  try {
    const data = await api(`/api/videos/${encodeURIComponent(id)}/comments`);
    const list = $('#commentList'); if (!list) return;
    list.innerHTML = data.items.length ? data.items.map(c => `<article class="moment-comment" data-comment-id="${esc(c.id)}"><div class="moment-comment-author">${avatar(c.avatar_url, 'comment-avatar')}<strong>${esc(c.display_name || c.username)}</strong><span>@${esc(c.username)}</span></div><p>${esc(c.body)}</p><div class="comment-reactions"><button type="button" class="reaction-button ${c.myReaction === 'like' ? 'active' : ''}" data-comment-reaction="like" data-comment-id="${esc(c.id)}">👍 ${Number(c.likes || 0)}</button><button type="button" class="reaction-button ${c.myReaction === 'dislike' ? 'active' : ''}" data-comment-reaction="dislike" data-comment-id="${esc(c.id)}">👎 ${Number(c.dislikes || 0)}</button></div></article>`).join('') : '<p class="moderation-note">첫 댓글을 남겨보세요.</p>';
    $$('[data-comment-reaction]', list).forEach(button => button.addEventListener('click', async () => {
      if (!requireLogin('댓글에 반응하려면 Roblox 로그인하세요.')) return;
      button.disabled = true;
      try { await api(`/api/comments/${encodeURIComponent(button.dataset.commentId)}/reaction`, { method: 'POST', body: JSON.stringify({ reaction: button.dataset.commentReaction }) }); await loadComments(id); }
      catch (err) { toast(err.message, 'error'); button.disabled = false; }
    }));
  } catch (err) { const list = $('#commentList'); if (list) list.textContent = err.message; }
}
async function openMomentComments(item) {
  showModal(`<div class="eyebrow">MOMENTS COMMUNITY</div><h2>댓글 <span class="moment-comment-total">${Number(item.comments || 0).toLocaleString()}</span></h2><p class="modal-sub">${esc(item.title)} · Roblox 계정 닉네임으로 표시됩니다.</p><div id="momentCommentList" class="comment-list moment-comment-sheet-list">댓글을 불러오는 중...</div><form id="momentCommentForm" class="moment-comment-form"><input class="field" name="body" maxlength="500" placeholder="댓글을 남겨보세요..." required><button class="btn btn-primary" type="submit">등록</button></form>`);
  $('.modal')?.classList.add('moment-comments-modal');
  const render = async () => {
    const list = $('#momentCommentList');
    if (!list) return;
    try {
      const data = await api(`/api/videos/${encodeURIComponent(item.id)}/comments`, { cache: 'no-store' });
      item.comments = data.items.length;
      const total = $('.moment-comment-total'); if (total) total.textContent = String(item.comments);
      const count = $(`[data-moment-comments="${CSS.escape(item.id)}"]`); if (count) count.textContent = item.comments.toLocaleString();
      list.innerHTML = data.items.length ? data.items.map(c => `<article class="moment-comment" data-comment-id="${esc(c.id)}"><div class="moment-comment-author">${avatar(c.avatar_url, 'comment-avatar')}<strong>${esc(c.display_name || c.username || 'Roblox 사용자')}</strong><span>@${esc(c.username || '')}</span></div><p>${esc(c.body)}</p><div class="comment-reactions"><button type="button" class="reaction-button ${c.myReaction === 'like' ? 'active' : ''}" data-comment-reaction="like" data-comment-id="${esc(c.id)}">👍 ${Number(c.likes || 0)}</button><button type="button" class="reaction-button ${c.myReaction === 'dislike' ? 'active' : ''}" data-comment-reaction="dislike" data-comment-id="${esc(c.id)}">👎 ${Number(c.dislikes || 0)}</button></div></article>`).join('') : '<p class="moderation-note">첫 댓글을 남겨보세요.</p>';
      $$('[data-comment-reaction]', list).forEach(button => button.addEventListener('click', async () => {
        if (!requireLogin('댓글 반응은 Roblox 로그인 후 사용할 수 있습니다.')) return;
        button.disabled = true;
        try { await api(`/api/comments/${encodeURIComponent(button.dataset.commentId)}/reaction`, { method: 'POST', body: JSON.stringify({ reaction: button.dataset.commentReaction }) }); await render(); }
        catch (err) { toast(err.message, 'error'); button.disabled = false; }
      }));
    } catch (err) { list.textContent = `댓글을 불러오지 못했습니다: ${err.message}`; }
  };
  $('#momentCommentForm').addEventListener('submit', async event => {
    event.preventDefault();
    if (!requireLogin('댓글을 작성하려면 Roblox 로그인하세요.')) return;
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    const body = new FormData(form).get('body');
    if (button) { button.disabled = true; button.textContent = '등록 중...'; }
    try {
      await api(`/api/videos/${encodeURIComponent(item.id)}/comments`, { method: 'POST', body: JSON.stringify({ body }) });
      form.reset();
      await render();
      toast('댓글이 등록되었습니다.');
    } catch (err) { toast(err.message, 'error'); }
    finally { if (button) { button.disabled = false; button.textContent = '등록'; } }
  });
  await render();
}
async function handleMomentAction(button) {
  const item = state.videos.find(video => String(video.id) === String(button.dataset.momentId));
  if (!item) return;
  const action = button.dataset.momentAction;
  if (action === 'like') {
    if (!requireLogin('좋아요를 누르려면 Roblox 로그인하세요.')) return;
    button.disabled = true;
    try {
      const result = await api(`/api/videos/${encodeURIComponent(item.id)}/like`, { method: 'POST', body: '{}' });
      item.liked = Boolean(result.liked); item.likes = Number(result.likes || 0);
      button.classList.toggle('active', item.liked);
      button.querySelector('.moment-action-icon').textContent = item.liked ? '♥' : '♡';
      const count = button.querySelector('small'); if (count) count.textContent = item.likes.toLocaleString();
    } catch (err) { toast(err.message, 'error'); }
    finally { button.disabled = false; }
  } else if (action === 'comments') {
    await openMomentComments(item);
  } else if (action === 'follow') {
    button.disabled = true;
    try {
      const result = await toggleCreatorFollow(item.creator.userId);
      if (result) {
        item.isFollowingCreator = Boolean(result.following);
        button.classList.toggle('active', item.isFollowingCreator);
        button.querySelector('.moment-action-icon').textContent = item.isFollowingCreator ? '✓' : '＋';
        const label = button.querySelector('small'); if (label) label.textContent = item.isFollowingCreator ? '팔로잉' : '팔로우';
      }
    } catch (err) { toast(err.message, 'error'); }
    finally { button.disabled = false; }
  } else if (action === 'share') {
    const shareUrl = `${location.origin}/#moments-${encodeURIComponent(item.id)}`;
    try {
      if (navigator.share) await navigator.share({ title: item.title, text: `${item.creator.displayName || item.creator.username}의 LANTERN Moments`, url: shareUrl });
      else { await navigator.clipboard.writeText(shareUrl); toast('영상 링크를 복사했습니다.'); }
    } catch (err) { if (err.name !== 'AbortError') toast('공유 링크를 복사하지 못했습니다.', 'error'); }
  } else if (action === 'volume') {
    const slide = button.closest('[data-moment-slide]');
    const video = slide?.querySelector('video');
    if (video) {
      video.muted = !video.muted;
      const icon = button.querySelector('[data-moment-volume]'); if (icon) icon.textContent = video.muted ? '◖' : '◗';
      button.setAttribute('aria-label', video.muted ? '소리 켜기' : '소리 끄기');
    }
  } else if (action === 'report') {
    reportTarget('video', item.id);
  }
}

function reportTarget(type, id) {
  if (!requireLogin('신고 기능을 사용하려면 Roblox 로그인하세요.')) return;
  showModal(`<div class="eyebrow">SAFETY CENTER</div><h2>콘텐츠 신고</h2><p class="modal-sub">신고 내용은 운영진 검토를 위해 저장됩니다.</p>
    <form id="reportForm"><input type="hidden" name="targetType" value="${esc(type)}"><input type="hidden" name="targetId" value="${esc(id)}">
      <label class="form-label">신고 사유</label><select class="field" name="reason" required><option value="">선택하세요</option><option>괴롭힘 또는 혐오 표현</option><option>개인정보 노출</option><option>성적 콘텐츠</option><option>폭력 또는 위험한 행동</option><option>스팸 또는 사기</option><option>저작권 침해</option><option>기타</option></select>
      <label class="form-label">상세 내용 (선택)</label><textarea class="field" name="details" maxlength="500"></textarea>
      <div class="modal-actions"><button class="btn btn-primary" type="submit">신고 제출</button><button class="btn btn-outline" type="button" id="cancelReport">취소</button></div></form>`);
  $('#cancelReport').addEventListener('click', closeModal);
  $('#reportForm').addEventListener('submit', async event => { event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget)); try { await api('/api/reports', { method: 'POST', body: JSON.stringify(data) }); closeModal(); toast('신고가 접수되었습니다.'); } catch (err) { toast(err.message, 'error'); } });
}

async function showStudio() {
  if (!requireLogin('방송 시작과 크리에이터 도구를 사용하려면 Roblox 계정으로 로그인하세요.')) return;
  try {
    const active = await api('/api/me/live');
    if (active.live) {
      const live = active.live;
      const openEndConfirmation = () => {
        showModal(`<div class="eyebrow">END LIVE</div><h2>정말 방송을 종료할까요?</h2><p class="modal-sub">방송 제목: ${esc(live.title)}. 종료하면 시청자에게 방송이 종료된 것으로 표시됩니다.</p><div class="modal-actions"><button class="btn btn-danger" id="confirmEndMyLive">방송 종료</button><button class="btn btn-outline" id="cancelEndMyLive">취소</button></div>`);
        $('#cancelEndMyLive').addEventListener('click', () => showActiveLiveManager(live));
        $('#confirmEndMyLive').addEventListener('click', async () => {
          const button = $('#confirmEndMyLive'); if (button) button.disabled = true;
          try { await api(`/api/live/${encodeURIComponent(live.id)}/end`, { method: 'POST', body: '{}' }); closeModal(); await loadLives(); toast('방송을 종료했습니다.'); }
          catch (err) { toast(err.message, 'error'); if (button) button.disabled = false; }
        });
      };
      const showObsKeys = async current => {
        const keyButton = $('#issueStreamKey'); if (keyButton) keyButton.disabled = true;
        try {
          const keys = await api(`/api/live/${encodeURIComponent(current.id)}/stream-key`, { method: 'POST', body: '{}' });
          showModal(`<div class="eyebrow">OBS STREAM SETUP</div><h2>OBS 연결 정보</h2><p class="modal-sub">OBS Studio → 설정 → 방송 → 서비스: 사용자 지정에 아래 값을 입력하세요.</p>
            <div class="stream-details"><label class="form-label">서버 (Server)</label><div class="copy-row"><code id="obsServerValue">${esc(keys.rtmpServer)}</code><button data-copy="obsServerValue" type="button">복사</button></div>
            <label class="form-label">스트림 키 (Stream Key)</label><div class="copy-row"><code id="obsKeyValue">${esc(keys.streamKey)}</code><button data-copy="obsKeyValue" type="button">복사</button></div>
            ${keys.playbackUrl ? `<label class="form-label">시청 주소</label><div class="copy-row"><code>${esc(keys.playbackUrl)}</code></div>` : ''}</div>
            <ol class="steps"><li>OBS → 설정 → 방송 → 서비스 <strong>사용자 지정</strong></li><li>위의 서버와 스트림 키 붙여넣기</li><li>OBS 메인 화면에서 <strong>방송 시작</strong></li><li>LANTERN 라이브 탭에서 본인 방송 영상 확인</li></ol>
            <p class="moderation-note">${esc(keys.warning)} 방송 키는 다른 사람과 공유하지 마세요. 새 키를 발급하면 이전 키는 즉시 무효화됩니다.</p>
            ${keys.setupMessage ? `<div class="moderation-note"><strong>미디어 서버 설정이 아직 필요합니다.</strong><br>${esc(keys.setupMessage)}<br>압축 파일의 <code>OBS_FINAL_SETUP_KO.md</code> 안내를 먼저 완료해야 실제 송출됩니다.</div>` : ''}
            <div class="modal-actions"><button class="btn btn-primary" id="obsKeysDone">확인</button></div>`);
          $$('[data-copy]').forEach(button => button.addEventListener('click', async () => { try { await navigator.clipboard.writeText($(`#${button.dataset.copy}`).textContent); toast('복사했습니다.'); } catch { toast('복사하지 못했습니다. 텍스트를 직접 선택해 주세요.', 'error'); } }));
          $('#obsKeysDone').addEventListener('click', () => showActiveLiveManager({ ...current, transport: 'rtmp', status: 'starting' }));
        } catch (err) { toast(err.message, 'error'); if (keyButton) keyButton.disabled = false; }
      };
      const showActiveLiveManager = current => {
        const obs = current.transport === 'rtmp';
        showModal(`<div class="eyebrow">LANTERN CREATOR STUDIO</div><h2>진행 중인 방송 관리</h2><p class="modal-sub"><strong>${esc(current.title)}</strong></p>
          <div class="stream-details"><div class="eyebrow">LIVE STATUS</div><p>${esc(current.status || '확인 중')} · ${obs ? 'OBS Studio 송출' : '사이트 화면 공유'}</p>
          <p class="moderation-note">${obs ? 'OBS에서 방송 시작을 누르면 LANTERN 시청 페이지에 영상이 표시됩니다. 송출을 중단한 뒤 아래 방송 종료를 눌러 주세요.' : '기존 브라우저 직접 방송 세션입니다. 아래 방송 설정에서 OBS 키를 발급하면 OBS 방식으로 전환할 수 있습니다.'}</p></div>
          <div class="modal-actions"><button class="btn btn-primary" id="openObsSettings">OBS 연결 설정 / 스트림 키</button><button class="btn btn-outline" id="closeLiveManager">닫기</button></div>
          <div class="stream-details" style="margin-top:16px;border-top:1px solid var(--line);padding-top:14px"><button class="btn btn-danger" id="openEndLive">방송 종료</button></div>`);
        $('#closeLiveManager').addEventListener('click', closeModal);
        $('#openEndLive').addEventListener('click', openEndConfirmation);
        $('#openObsSettings').addEventListener('click', () => {
          showModal(`<div class="eyebrow">OBS BROADCAST SETTINGS</div><h2>OBS 방송 설정</h2><p class="modal-sub">OBS Studio를 LANTERN 라이브에 연결합니다.</p>
            <div class="stream-details"><ol class="steps"><li>OBS Studio → 설정 → 방송</li><li>서비스 <strong>사용자 지정</strong> 선택</li><li>서버와 스트림 키 입력</li><li>OBS에서 방송 시작</li></ol>
            <p class="moderation-note">보안을 위해 스트림 키 원문은 저장하거나 다시 표시하지 않습니다. 새 키를 발급하면 기존 키가 즉시 무효화됩니다.</p>
            <button class="btn btn-primary" id="issueStreamKey">${obs ? '새 OBS 스트림 키 발급' : 'OBS 방식으로 전환하고 키 발급'}</button></div>
            <div class="modal-actions"><button class="btn btn-outline" id="backLiveManager">뒤로</button></div>`);
          $('#backLiveManager').addEventListener('click', () => showActiveLiveManager(current));
          $('#issueStreamKey').addEventListener('click', () => showObsKeys(current));
        });
      };
      showActiveLiveManager(live);
      return;
    }
  } catch (err) { toast(err.message, 'error'); return; }

  let eligibility;
  try { eligibility = await api('/api/me/live-eligibility'); }
  catch (err) {
    showModal(`<div class="eyebrow">LIVE ELIGIBILITY</div><h2>방송 자격을 확인할 수 없어요</h2><p class="modal-sub">${esc(err.message)} Roblox 팔로워 수를 확인할 수 있어야 방송 자격을 검증할 수 있습니다.</p><div class="modal-actions"><button class="btn btn-primary" id="retryLiveEligibility">다시 확인</button><button class="btn btn-outline" id="closeEligibility">닫기</button></div>`);
    $('#retryLiveEligibility').addEventListener('click', () => { closeModal(); showStudio(); });
    $('#closeEligibility').addEventListener('click', closeModal);
    return;
  }
  if (!eligibility.eligible) {
    const current = Number(eligibility.followersCount || 0);
    const needed = Math.max(0, Number(eligibility.requiredFollowers || state.minLiveFollowers) - current);
    showModal(`<div class="eyebrow">LIVE ELIGIBILITY</div><h2>아직 방송을 시작할 수 없어요</h2><p class="modal-sub">LANTERN 라이브는 Roblox 팔로워 ${Number(eligibility.requiredFollowers || state.minLiveFollowers).toLocaleString()}명 이상인 크리에이터만 이용할 수 있습니다.</p><div class="stream-details"><div class="eyebrow">CURRENT ROBLOX FOLLOWERS</div><h2>${current.toLocaleString()} / ${Number(eligibility.requiredFollowers || state.minLiveFollowers).toLocaleString()}</h2><p class="moderation-note">방송 자격까지 ${needed.toLocaleString()}명이 더 필요합니다.</p></div><div class="modal-actions"><a class="btn btn-primary" href="${profileLink(state.user.userId)}" target="_blank" rel="noreferrer">내 Roblox 프로필</a><button class="btn btn-outline" id="closeEligibility">닫기</button></div>`);
    $('#closeEligibility').addEventListener('click', closeModal);
    return;
  }

  showModal(`<div class="eyebrow">CREATOR STUDIO · OBS</div><h2>OBS로 방송 시작하기</h2><p class="modal-sub">방송 정보를 만들고 발급된 RTMP 서버 주소와 스트림 키를 OBS에 입력하세요.</p>
    <div class="moderation-note">방송 자격 확인 완료 · Roblox 팔로워 ${Number(eligibility.followersCount).toLocaleString()}명 / ${Number(eligibility.requiredFollowers).toLocaleString()}명 이상</div>
    <form id="liveForm"><label class="form-label">방송 제목</label><input class="field" name="title" maxlength="100" placeholder="오늘은 어떤 플레이를 할까요?" required>
    <label class="form-label">방송 소개 (선택)</label><textarea class="field" name="description" maxlength="700" placeholder="방송 내용을 소개해 주세요."></textarea>
    <div class="stream-details"><strong>송출 방식: OBS Studio (RTMP)</strong><p class="moderation-note">OBS 설정 → 방송 → 서비스 사용자 지정에서 서버와 스트림 키를 입력해 송출합니다. 채팅과 선택한 스폰 이펙트는 LANTERN 시청 화면의 영상 위에 표시됩니다.</p><p class="moderation-note">스폰 이펙트 선택은 <strong>내 페이지 → 스폰 이펙트 보상</strong>에서 변경할 수 있습니다.</p></div>
    <div class="modal-actions"><button class="btn btn-primary" type="submit">OBS 방송 방 만들기</button><button class="btn btn-outline" type="button" id="cancelStudio">취소</button></div></form>`);
  $('#cancelStudio').addEventListener('click', closeModal);
  $('#liveForm').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('button[type="submit"]');
    if (submit) submit.disabled = true;
    const data = Object.fromEntries(new FormData(form));
    try {
      const result = await api('/api/live', { method: 'POST', body: JSON.stringify(data) });
      showModal(`<div class="eyebrow">OBS STREAM SETUP</div><h2>OBS 연결 정보</h2><p class="modal-sub">OBS Studio → 설정 → 방송 → 서비스: 사용자 지정에 아래 값을 입력하세요.</p>
        <div class="stream-details"><label class="form-label">서버 (Server)</label><div class="copy-row"><code id="rtmpServerText">${esc(result.rtmpServer)}</code><button data-copy="rtmpServerText" type="button">복사</button></div>
        <label class="form-label">스트림 키 (Stream Key)</label><div class="copy-row"><code id="streamKeyText">${esc(result.streamKey)}</code><button data-copy="streamKeyText" type="button">복사</button></div>
        ${result.playbackUrl ? `<label class="form-label">시청 주소</label><div class="copy-row"><code>${esc(result.playbackUrl)}</code></div>` : ''}</div>
        <ol class="steps"><li>OBS Studio → 설정 → 방송 → 서비스 <strong>사용자 지정</strong></li><li>위의 서버와 스트림 키를 입력하고 적용</li><li>OBS 메인 화면에서 <strong>방송 시작</strong></li><li>LANTERN 라이브 탭에서 방송 영상 확인</li></ol>
        <p class="moderation-note">${esc(result.warning)} 스트림 키는 절대 공개하지 마세요. 이 창을 닫아도 방송 방은 유지됩니다.</p>
        ${result.setupMessage ? `<div class="moderation-note"><strong>실제 OBS 연결 전 필수 설정</strong><br>${esc(result.setupMessage)}<br>ZIP의 <code>OBS_FINAL_SETUP_KO.md</code> 안내를 완료하기 전에는 실제 영상이 사이트에 도착하지 않습니다.</div>` : ''}
        <div class="modal-actions"><button class="btn btn-primary" id="finishSetup">설정 완료</button></div>`);
      $$('[data-copy]').forEach(button => button.addEventListener('click', async () => { try { await navigator.clipboard.writeText($(`#${button.dataset.copy}`).textContent); toast('복사했습니다.'); } catch { toast('복사하지 못했습니다. 직접 선택해 복사해 주세요.', 'error'); } }));
      $('#finishSetup').addEventListener('click', () => { closeModal(); loadLives(); setPage('live'); });
      await loadLives();
    } catch (err) { toast(err.message, 'error'); if (submit) submit.disabled = false; }
  });
}

function showUpload() {
  if (!requireLogin('영상을 업로드하려면 Roblox 로그인하세요.')) return;
  const maxMb = Math.round(state.maxUploadBytes / 1024 / 1024);
  showModal(`<div class="eyebrow">LANTERN CREATOR STUDIO</div><h2>영상 업로드 & 편집</h2>
    <p class="modal-sub">Roblox 촬영본이나 PC에 저장된 영상 파일을 올릴 수 있어요. 업로드 전 브라우저에서 자르기와 화면 비율, 속도, 음소거, 텍스트를 편집할 수 있습니다.</p>
    <form id="uploadForm" class="upload-editor-form">
      <label class="form-label">영상 제목</label><input class="field" name="title" maxlength="100" required placeholder="영상 제목을 입력하세요.">
      <label class="form-label">설명</label><textarea class="field" name="description" maxlength="700" placeholder="이 순간을 소개해 주세요."></textarea>
      <label class="form-label">영상 출처</label>
      <select class="field" name="source" id="uploadSource"><option value="pc_recording">PC 녹화 영상</option><option value="roblox_capture">Roblox 촬영</option><option value="other">다른 영상 프로그램</option></select>
      <label class="form-label">동영상 파일 · 최대 ${maxMb} MB · 영상 길이 최대 30분</label>
      <div class="dropzone upload-dropzone"><input class="upload-file-input" type="file" id="uploadFile" name="video" accept=".mp4,.m4v,.webm,.mov,video/mp4,video/webm,video/quicktime"><label class="upload-file-button" for="uploadFile">내 기기에서 파일 선택</label><strong>MP4 · M4V · WebM · MOV</strong><span>컴퓨터 또는 휴대폰에 저장된 동영상 파일을 선택하세요. 최대 30분.</span></div>
      <div id="fileInfo" class="file-info hidden"></div>
      <section id="videoEditor" class="video-editor hidden">
        <div class="editor-heading"><div><div class="eyebrow">IN-BROWSER VIDEO EDITOR</div><h3>영상 편집기</h3></div><span class="editor-local-badge">기기에서 편집</span></div>
        <video id="editorPreview" class="editor-preview" controls playsinline preload="metadata"></video>
        <div class="editor-section-title">구간 자르기</div>
        <div class="editor-time-grid">
          <label>시작 시간 (초)<input class="field" type="number" id="trimStart" min="0" step="0.1" value="0"></label>
          <label>종료 시간 (초)<input class="field" type="number" id="trimEnd" min="0" step="0.1" value="0"></label>
          <span id="editorDuration" class="editor-duration">영상 길이 확인 중</span>
        </div>
        <div class="editor-range-row"><label for="trimStartRange">시작</label><input type="range" id="trimStartRange" min="0" max="1" step="0.1" value="0"></div>
        <div class="editor-range-row"><label for="trimEndRange">끝</label><input type="range" id="trimEndRange" min="0" max="1" step="0.1" value="1"></div>
        <div class="editor-section-title">화면 및 재생</div>
        <div class="editor-options-grid">
          <label>화면 비율<select class="field" id="editorAspect"><option value="original">원본 비율</option><option value="16:9">16:9 가로</option><option value="9:16">9:16 세로</option><option value="1:1">1:1 정사각형</option></select></label>
          <label>재생 속도<select class="field" id="editorSpeed"><option value="0.5">0.5배</option><option value="0.75">0.75배</option><option value="1" selected>1배</option><option value="1.25">1.25배</option><option value="1.5">1.5배</option><option value="2">2배</option></select></label>
        </div>
        <label class="editor-check"><input type="checkbox" id="editorMute"> 원본 오디오 음소거</label>
        <label class="form-label" for="editorOverlay">영상에 넣을 텍스트 (선택)</label><input class="field" id="editorOverlay" maxlength="64" placeholder="예: LANTERN 최고의 순간!">
        <div class="editor-export-row"><button type="button" class="btn btn-outline" id="previewTrim">구간 미리보기</button><button type="button" class="btn btn-primary" id="exportEdited">편집본 만들기</button></div>
        <div id="editorProgressWrap" class="editor-progress-wrap hidden"><div class="editor-progress-track"><span id="editorProgressBar"></span></div><span id="editorProgressText">편집 준비 중...</span></div>
        <div id="editorResult" class="editor-result hidden"><strong>편집본이 준비됐어요.</strong><video id="editorOutputPreview" controls playsinline></video><a id="editorDownload" class="text-link" download="lantern-edited.webm">편집본 다운로드</a><button type="button" class="text-btn" id="discardEdit">편집본 삭제하고 다시 편집</button></div>
        <p class="moderation-note">편집은 이 브라우저에서 처리돼요. 원본 파일은 편집 버튼을 누르지 않으면 그대로 업로드할 수 있습니다. 대용량 영상은 PC 성능과 브라우저에 따라 시간이 걸릴 수 있어요.</p>
      </section>
      <div class="editor-upload-progress hidden" id="uploadProgressWrap"><div class="editor-progress-track"><span id="uploadProgressBar"></span></div><span id="uploadProgressText">업로드 준비 중...</span></div>
      <p class="moderation-note">업로드와 파일 검증이 끝나면 Moments에 즉시 공개됩니다. 본인이 권리를 가진 영상만 업로드하고, 저작권이 있는 음악·타인의 개인정보가 포함된 영상은 게시하지 마세요.</p>
      <div class="modal-actions"><button class="btn btn-primary" id="submitUpload" type="submit">영상 업로드</button><button class="btn btn-outline" type="button" id="cancelUpload">취소</button></div>
    </form>`);

  const form = $('#uploadForm');
  const fileInput = $('#uploadFile');
  const editor = $('#videoEditor');
  const preview = $('#editorPreview');
  let originalFile = null;
  let sourceUrl = null;
  let editedBlob = null;
  let editedUrl = null;
  let editorDuration = 0;
  let durationTooLong = false;
  let isExporting = false;
  let exportFrame = 0;
  let activeRecorder = null;
  let activeOutputStream = null;

  const cleanup = () => {
    if (exportFrame) cancelAnimationFrame(exportFrame);
    if (activeRecorder && activeRecorder.state === 'recording') {
      activeRecorder.onstop = null; activeRecorder.ondataavailable = null;
      try { activeRecorder.stop(); } catch {}
    }
    if (activeOutputStream) activeOutputStream.getTracks().forEach(track => track.stop());
    activeRecorder = null; activeOutputStream = null;
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    if (editedUrl) URL.revokeObjectURL(editedUrl);
    if (preview) { preview.pause(); preview.removeAttribute('src'); preview.load(); }
  };
  window.__lanternUploadCleanup = cleanup;

  const setProgress = (percent, text) => {
    $('#editorProgressWrap').classList.remove('hidden');
    $('#editorProgressBar').style.width = `${Math.max(0, Math.min(100, percent))}%`;
    $('#editorProgressText').textContent = text;
  };
  const clearEdited = () => {
    editedBlob = null;
    $('#editorProgressWrap').classList.add('hidden');
    if (editedUrl) URL.revokeObjectURL(editedUrl);
    editedUrl = null;
    $('#editorResult').classList.add('hidden');
    $('#editorOutputPreview').removeAttribute('src');
  };
  const validEditorInput = file => {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    return ['mp4', 'm4v', 'webm', 'mov'].includes(ext);
  };
  const updateTrimFromInputs = (changed) => {
    let start = Math.max(0, Number($('#trimStart').value) || 0);
    let end = Math.max(0, Number($('#trimEnd').value) || 0);
    if (changed === 'start' && start >= end) end = Math.min(editorDuration, start + 0.1);
    if (changed === 'end' && end <= start) start = Math.max(0, end - 0.1);
    start = Math.min(start, editorDuration);
    end = Math.min(Math.max(end, 0.1), editorDuration);
    $('#trimStart').value = start.toFixed(1);
    $('#trimEnd').value = end.toFixed(1);
    $('#trimStartRange').value = String(start);
    $('#trimEndRange').value = String(end);
    clearEdited();
  };

  fileInput.addEventListener('change', () => {
    clearEdited();
    originalFile = fileInput.files?.[0] || null;
    editorDuration = 0;
    durationTooLong = false;
    $('#submitUpload').disabled = false;
    if (!originalFile) {
      editor.classList.add('hidden'); $('#fileInfo').classList.add('hidden');
      if (sourceUrl) URL.revokeObjectURL(sourceUrl); sourceUrl = null;
      preview.removeAttribute('src'); preview.load();
      return;
    }
    if (originalFile.size > state.maxUploadBytes) {
      toast(`파일이 업로드 제한(${maxMb} MB)을 초과했어요.`, 'error');
      fileInput.value = ''; originalFile = null; editor.classList.add('hidden'); $('#fileInfo').classList.add('hidden'); $('#submitUpload').disabled = true;
      if (sourceUrl) URL.revokeObjectURL(sourceUrl); sourceUrl = null;
      preview.removeAttribute('src'); preview.load();
      return;
    }
    $('#fileInfo').classList.remove('hidden');
    $('#fileInfo').textContent = `${originalFile.name} · ${(originalFile.size / 1024 / 1024).toFixed(1)} MB · 길이 최대 30분`;
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    sourceUrl = URL.createObjectURL(originalFile);
    preview.src = sourceUrl;
    editor.classList.remove('hidden');
    if (!validEditorInput(originalFile)) {
      $('#editorDuration').textContent = '이 포맷은 서버에서 MP4로 변환 후 게시됩니다.';
      $('#exportEdited').disabled = true;
      $('#previewTrim').disabled = true;
      toast('MKV/FLV/TS/AVI는 업로드 후 서버에서 MP4로 변환됩니다. 편집하려면 호환되는 MP4 영상으로 변환해 주세요.');
    } else {
      $('#exportEdited').disabled = false;
      $('#previewTrim').disabled = false;
      $('#editorDuration').textContent = '영상 길이 확인 중...';
    }
  });

  preview.addEventListener('error', () => {
    $('#editorDuration').textContent = '브라우저에서 미리보기할 수 없는 코덱입니다. 호환되는 MP4로 변환하거나 원본 파일 그대로 업로드하세요.';
    $('#exportEdited').disabled = true;
    $('#previewTrim').disabled = true;
  });
  preview.addEventListener('loadedmetadata', () => {
    editorDuration = Number.isFinite(preview.duration) ? preview.duration : 0;
    durationTooLong = editorDuration > (state.maxVideoDurationSeconds || 1800);
    $('#submitUpload').disabled = durationTooLong;
    if (durationTooLong) {
      $('#editorDuration').textContent = '30분 초과 · 업로드할 수 없습니다.';
      toast('영상은 최대 30분까지만 업로드할 수 있어요.', 'error');
      return;
    }
    $('#trimStart').value = '0'; $('#trimEnd').value = editorDuration.toFixed(1);
    $('#trimStart').max = editorDuration; $('#trimEnd').max = editorDuration;
    $('#trimStartRange').max = editorDuration; $('#trimEndRange').max = editorDuration;
    $('#trimEndRange').value = editorDuration;
    $('#editorDuration').textContent = `전체 길이 ${editorDuration.toFixed(1)}초 · ${preview.videoWidth}×${preview.videoHeight}`;
  });
  $('#trimStart').addEventListener('change', () => updateTrimFromInputs('start'));
  $('#trimEnd').addEventListener('change', () => updateTrimFromInputs('end'));
  $('#trimStartRange').addEventListener('input', event => { $('#trimStart').value = event.target.value; updateTrimFromInputs('start'); });
  $('#trimEndRange').addEventListener('input', event => { $('#trimEnd').value = event.target.value; updateTrimFromInputs('end'); });
  ['editorAspect', 'editorSpeed', 'editorMute', 'editorOverlay'].forEach(id => {
    $(`#${id}`).addEventListener('change', clearEdited);
    $(`#${id}`).addEventListener('input', clearEdited);
  });

  $('#previewTrim').addEventListener('click', async () => {
    if (!editorDuration) return toast('이 영상은 브라우저 미리보기를 지원하지 않아요.', 'error');
    const start = Math.max(0, Number($('#trimStart').value) || 0);
    const end = Math.min(editorDuration, Number($('#trimEnd').value) || editorDuration);
    preview.currentTime = start;
    preview.playbackRate = Number($('#editorSpeed').value);
    try { await preview.play(); } catch (err) { toast('미리보기를 재생할 수 없습니다.', 'error'); return; }
    const stopPreview = () => { if (preview.currentTime >= end) { preview.pause(); preview.removeEventListener('timeupdate', stopPreview); } };
    preview.addEventListener('timeupdate', stopPreview);
  });

  $('#exportEdited').addEventListener('click', async () => {
    if (isExporting || !originalFile || !editorDuration) return;
    if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) {
      return toast('이 브라우저는 영상 내보내기를 지원하지 않습니다. 최신 Chrome 또는 Edge를 사용하세요.', 'error');
    }
    const start = Math.max(0, Number($('#trimStart').value) || 0);
    const end = Math.min(editorDuration, Number($('#trimEnd').value) || editorDuration);
    if (end - start < 0.2) return toast('편집 구간은 0.2초보다 길어야 해요.', 'error');

    isExporting = true;
    $('#exportEdited').disabled = true;
    $('#previewTrim').disabled = true;
    clearEdited();
    setProgress(0, '편집 렌더링을 준비하고 있어요...');
    const canvas = document.createElement('canvas');
    const sourceWidth = preview.videoWidth || 1280;
    const sourceHeight = preview.videoHeight || 720;
    const aspect = $('#editorAspect').value;
    if (aspect === '16:9') { canvas.width = 1280; canvas.height = 720; }
    else if (aspect === '9:16') { canvas.width = 720; canvas.height = 1280; }
    else if (aspect === '1:1') { canvas.width = 1080; canvas.height = 1080; }
    else {
      const scale = Math.min(1, 1280 / Math.max(sourceWidth, sourceHeight));
      canvas.width = Math.max(2, Math.round(sourceWidth * scale / 2) * 2);
      canvas.height = Math.max(2, Math.round(sourceHeight * scale / 2) * 2);
    }
    const context = canvas.getContext('2d');
    const drawFrame = () => {
      context.fillStyle = '#080910'; context.fillRect(0, 0, canvas.width, canvas.height);
      const scale = Math.max(canvas.width / sourceWidth, canvas.height / sourceHeight);
      const drawWidth = sourceWidth * scale; const drawHeight = sourceHeight * scale;
      context.drawImage(preview, (canvas.width - drawWidth) / 2, (canvas.height - drawHeight) / 2, drawWidth, drawHeight);
      const overlay = $('#editorOverlay').value.trim();
      if (overlay) {
        const fontSize = Math.max(26, Math.round(canvas.width * 0.035));
        context.font = `700 ${fontSize}px Arial, sans-serif`;
        context.textAlign = 'center'; context.textBaseline = 'middle';
        const text = overlay.slice(0, 64); const metrics = context.measureText(text);
        const boxWidth = Math.min(canvas.width - 48, metrics.width + 48); const boxHeight = fontSize + 30;
        context.fillStyle = 'rgba(0,0,0,.62)';
        context.fillRect((canvas.width - boxWidth) / 2, canvas.height - boxHeight - 30, boxWidth, boxHeight);
        context.fillStyle = '#ffffff';
        context.fillText(text, canvas.width / 2, canvas.height - boxHeight / 2 - 30, boxWidth - 24);
      }
    };
    const canvasStream = canvas.captureStream(30);
    const tracks = [...canvasStream.getVideoTracks()];
    let sourceStream = null;
    try {
      const capture = preview.captureStream || preview.mozCaptureStream;
      if (capture && !$('#editorMute').checked) {
        sourceStream = capture.call(preview);
        const audioTracks = sourceStream.getAudioTracks();
        tracks.push(...audioTracks);
        if (!audioTracks.length) toast('이 브라우저에서 오디오 캡처가 지원되지 않아 편집본이 무음으로 저장될 수 있어요.', 'error');
      } else if (!$('#editorMute').checked) {
        toast('이 브라우저는 원본 오디오 캡처를 지원하지 않아 편집본이 무음으로 저장될 수 있어요.', 'error');
      }
    } catch { toast('오디오 캡처를 시작하지 못해 영상만 내보냅니다.', 'error'); }
    const outputStream = new MediaStream(tracks);
    activeOutputStream = outputStream;
    const mimeTypes = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const mimeType = mimeTypes.find(type => MediaRecorder.isTypeSupported(type)) || '';
    let recorder;
    try { recorder = new MediaRecorder(outputStream, mimeType ? { mimeType } : undefined); }
    catch (err) {
      outputStream.getTracks().forEach(track => track.stop());
      isExporting = false; $('#exportEdited').disabled = false; $('#previewTrim').disabled = false;
      return toast('이 브라우저에서 지원하는 편집 출력 코덱을 찾지 못했어요.', 'error');
    }
    activeRecorder = recorder;
    const chunks = [];
    recorder.ondataavailable = event => { if (event.data && event.data.size) chunks.push(event.data); };
    recorder.onerror = () => { toast('영상 렌더링 중 오류가 발생했어요.', 'error'); };
    const finish = () => {
      outputStream.getTracks().forEach(track => track.stop());
      activeOutputStream = null; activeRecorder = null;
      if (sourceStream) sourceStream.getTracks().forEach(track => track.stop());
      preview.pause(); preview.playbackRate = 1; preview.muted = true;
      isExporting = false; $('#exportEdited').disabled = false; $('#previewTrim').disabled = false;
      if (!chunks.length) return toast('편집 파일을 생성하지 못했어요. 다시 시도해 주세요.', 'error');
      editedBlob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' });
      editedUrl = URL.createObjectURL(editedBlob);
      $('#editorOutputPreview').src = editedUrl;
      $('#editorDownload').href = editedUrl;
      $('#editorResult').classList.remove('hidden');
      setProgress(100, `편집본 완성 · ${(editedBlob.size / 1024 / 1024).toFixed(1)} MB`);
      toast('편집본을 만들었어요. 업로드 버튼을 누르면 이 편집본이 게시 대기열로 전송됩니다.');
    };
    recorder.onstop = finish;
    preview.pause(); preview.currentTime = start; preview.playbackRate = Number($('#editorSpeed').value);
    preview.muted = Boolean($('#editorMute').checked);
    const waitForSeek = () => new Promise(resolve => {
      if (!preview.seeking && preview.readyState >= 2) return resolve();
      preview.addEventListener('seeked', resolve, { once: true });
    });
    try {
      await waitForSeek();
      drawFrame();
      recorder.start(500);
      await preview.play();
      const startedAt = performance.now();
      const render = () => {
        drawFrame();
        const progress = Math.min(99, ((preview.currentTime - start) / (end - start)) * 100);
        setProgress(progress, `편집 렌더링 중... ${Math.round(progress)}%`);
        if (preview.currentTime >= end || preview.ended) {
          preview.pause();
          if (recorder.state === 'recording') recorder.stop();
          return;
        }
        exportFrame = requestAnimationFrame(render);
      };
      exportFrame = requestAnimationFrame(render);
      // Guard against browsers that stop delivering video frames in a background tab.
      const maxDurationMs = Math.max(5000, ((end - start) / Number($('#editorSpeed').value)) * 1000 + 15000);
      setTimeout(() => { if (recorder.state === 'recording' && performance.now() - startedAt > maxDurationMs) recorder.stop(); }, maxDurationMs + 1000);
    } catch (err) {
      if (recorder.state === 'recording') recorder.stop();
      else { outputStream.getTracks().forEach(track => track.stop()); isExporting = false; $('#exportEdited').disabled = false; $('#previewTrim').disabled = false; toast('영상 재생을 시작하지 못했어요.', 'error'); }
    }
  });

  $('#discardEdit').addEventListener('click', () => { clearEdited(); $('#editorProgressWrap').classList.add('hidden'); toast('편집본을 삭제했어요.'); });
  $('#cancelUpload').addEventListener('click', closeModal);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!originalFile) return toast('먼저 기기에서 업로드할 동영상 파일을 선택하세요.', 'error');
    if (durationTooLong) return toast('영상은 최대 30분까지만 업로드할 수 있어요.', 'error');
    const formData = new FormData(form);
    if (editedBlob) formData.set('video', editedBlob, 'lantern-edited.webm');
    const submitButton = $('#submitUpload');
    submitButton.disabled = true; submitButton.textContent = '업로드 중...';
    $('#uploadProgressWrap').classList.remove('hidden');
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/videos');
    xhr.withCredentials = true;
    xhr.setRequestHeader('x-csrf-token', state.csrf);
    xhr.upload.onprogress = event => {
      if (!event.lengthComputable) return;
      const percent = Math.round(event.loaded / event.total * 100);
      $('#uploadProgressBar').style.width = `${percent}%`;
      $('#uploadProgressText').textContent = `서버로 전송 중... ${percent}%`;
    };
    xhr.onload = () => {
      let result = {};
      try { result = JSON.parse(xhr.responseText); } catch { result = { error: xhr.responseText || '업로드 실패' }; }
      submitButton.disabled = false; submitButton.textContent = '영상 업로드';
      if (xhr.status < 200 || xhr.status >= 300) return toast(result.error || '업로드 실패', 'error');
      closeModal();
      setPage('moments');
      toast(result.message || '모먼트가 공개되었습니다.');
    };
    xhr.onerror = () => { submitButton.disabled = false; submitButton.textContent = '영상 업로드'; toast('네트워크 오류로 업로드하지 못했어요.', 'error'); };
    xhr.send(formData);
  });
}
async function openAdminPanel() {
  if (!state.isAdmin) return toast('관리자 권한이 필요합니다.', 'error');
  try {
    const [data, support] = await Promise.all([api('/api/admin/pending'), api('/api/admin/support-requests')]);
    showModal(`<div class="eyebrow">ADMIN CENTER</div><h2>운영자 센터</h2><section><h3>기존 검토 대기 영상</h3><p class="modal-sub">새 업로드는 즉시 공개됩니다. 이 목록은 이전 버전에서 남은 검토 대기 영상을 처리할 때 사용합니다.</p><div id="pendingList">${data.items.length ? data.items.map(v => `<article style="padding:13px 0;border-bottom:1px solid var(--line)"><strong>${esc(v.title)}</strong><p class="moderation-note">@${esc(v.username)} · ${esc(v.created_at)}</p><div class="modal-actions"><button class="btn btn-primary" data-review="approve" data-id="${esc(v.id)}">승인</button><button class="btn btn-outline" data-review="reject" data-id="${esc(v.id)}">거절</button></div></article>`).join('') : '<div class="empty-state">검토 대기 영상이 없습니다.</div>'}</div></section><section style="margin-top:24px"><h3>문의 및 개인정보 요청</h3><p class="modal-sub">이용자가 /support에서 제출한 요청입니다. 연락처는 회신 목적으로만 사용하세요.</p><div id="supportRequestList">${support.items.length ? support.items.map(item => `<article style="padding:13px 0;border-bottom:1px solid var(--line)"><strong>${esc(item.category)} · ${esc(item.status)}</strong><p class="moderation-note">${esc(item.createdAt)} · ${esc(item.email || '회신 이메일 없음')} · ${esc(item.userId || '비로그인')}</p><p>${esc(item.message)}</p>${item.status === 'open' ? `<button class="btn btn-outline" data-close-support="${esc(item.id)}">처리 완료</button>` : ''}</article>`).join('') : '<div class="empty-state">접수된 문의가 없습니다.</div>'}</div></section>`);
    $$('[data-review]').forEach(button => button.addEventListener('click', async () => {
      try { await api(`/api/admin/videos/${encodeURIComponent(button.dataset.id)}/${button.dataset.review}`, { method: 'POST', body: '{}' }); button.closest('article').remove(); toast(button.dataset.review === 'approve' ? '영상이 공개 승인되었습니다.' : '영상이 거절되었습니다.'); if (!$('#pendingList article')) $('#pendingList').innerHTML = '<div class="empty-state">검토 대기 영상이 없습니다.</div>'; loadVideos(); }
      catch (err) { toast(err.message, 'error'); }
    }));
    $$('[data-close-support]').forEach(button => button.addEventListener('click', async () => {
      try { await api(`/api/admin/support-requests/${encodeURIComponent(button.dataset.closeSupport)}/close`, { method: 'POST', body: '{}' }); button.closest('article').querySelector('strong').textContent += ' · 완료'; button.remove(); toast('문의 상태를 완료로 변경했습니다.'); }
      catch (err) { toast(err.message, 'error'); }
    }));
  } catch (err) { toast(err.message, 'error'); }
}

async function showFollowingInfo() {
  if (!requireLogin('팔로잉 목록을 보려면 Roblox 로그인하세요.')) return;
  try {
    const data = await api('/api/me/following');
    showModal(`<div class="eyebrow">LANTERN FOLLOWING</div><h2>내가 팔로우한 크리에이터</h2><p class="modal-sub">여기서 팔로우한 크리에이터의 Moments와 라이브를 찾아볼 수 있어요. Roblox 공식 팔로우와는 별도로 관리됩니다.</p><div class="following-list">${data.items.length ? data.items.map(c => `<article class="following-item">${avatar(c.avatarUrl)}<div><strong>${esc(c.displayName)}</strong><small>@${esc(c.username)}</small></div><button class="btn btn-outline" data-unfollow="${esc(c.userId)}">팔로우 취소</button></article>`).join('') : '<p class="moderation-note">아직 팔로우한 크리에이터가 없습니다.</p>'}</div><div class="modal-actions"><button class="btn btn-primary" id="goCreators">크리에이터 찾기</button><button class="btn btn-outline" id="closeFollowing">닫기</button></div>`);
    $$('[data-unfollow]').forEach(button => button.addEventListener('click', async () => {
      button.disabled = true;
      try { await api(`/api/creators/${encodeURIComponent(button.dataset.unfollow)}/follow`, { method: 'POST', body: '{}' }); await showFollowingInfo(); }
      catch (err) { toast(err.message, 'error'); button.disabled = false; }
    }));
    $('#goCreators').addEventListener('click', () => { closeModal(); setPage('creators'); });
    $('#closeFollowing').addEventListener('click', closeModal);
  } catch (err) { toast(err.message, 'error'); }
}
function openChannel() { if (!requireLogin('내 채널을 보려면 로그인하세요.')) return; openProfile(state.user.userId); }
async function doSearch() {
  const q = $('#searchInput').value.trim();
  if (!q) { toast('검색어를 입력하세요.'); $('#searchInput').focus(); return; }
  setPage('search');
  $('#searchQueryTitle').textContent = `“${q}” 검색 결과`;
  const term = q.toLocaleLowerCase();
  const lives = state.lives.filter(item => `${item.title} ${item.creator?.displayName || ''} ${item.creator?.username || ''}`.toLocaleLowerCase().includes(term));
  const videos = state.videos.filter(item => `${item.title} ${item.description || ''} ${item.creator?.displayName || ''} ${item.creator?.username || ''}`.toLocaleLowerCase().includes(term));
  $('#searchLiveGrid').innerHTML = lives.length ? lives.map(liveCard).join('') : '<div class="empty-state">일치하는 라이브 방송이 없습니다.</div>';
  $('#searchMomentGrid').innerHTML = videos.length ? videos.map(momentCard).join('') : '<div class="empty-state">일치하는 동영상이 없습니다.</div>';
  $('#searchCreatorGrid').innerHTML = '<div class="empty-state">크리에이터를 검색하는 중...</div>';
  if (window.matchMedia('(max-width: 700px)').matches) $('#searchPanel').classList.remove('search-open');
  try {
    const data = await api(`/api/creators?q=${encodeURIComponent(q)}`);
    const creators = data.items || [];
    $('#searchCreatorGrid').innerHTML = creators.length ? creators.map(c => `<article class="creator-card"><div class="creator-top">${avatar(c.avatarUrl)}<div><div class="creator-name">${esc(c.displayName)}</div><div class="creator-handle">@${esc(c.username)}</div></div></div><div class="creator-stats"><span><strong>${c.followersCount == null ? '—' : Number(c.followersCount).toLocaleString()}</strong> Roblox followers</span><span><strong data-lantern-followers>${Number(c.lanternFollowersCount || 0).toLocaleString()}</strong> LANTERN followers</span></div><button class="btn btn-outline" data-profile="${esc(c.userId)}">채널 보기</button>${state.user && String(state.user.userId) !== String(c.userId) ? `<button class="btn btn-primary" data-follow-creator="${esc(c.userId)}">${c.isFollowing ? '팔로잉' : '팔로우'}</button>` : ''}<a class="text-btn" href="${profileLink(c.userId)}" target="_blank" rel="noreferrer">Roblox 프로필 ↗</a></article>`).join('') : '<div class="empty-state">일치하는 크리에이터가 없습니다.</div>';
    bindCreatorFollowButtons($('#searchCreatorGrid'));
  } catch (err) { $('#searchCreatorGrid').innerHTML = `<div class="empty-state">크리에이터 검색에 실패했어요: ${esc(err.message)}</div>`; }
}

async function init() {
  try {
    const data = await api('/api/bootstrap');
    state.user = data.user; state.csrf = data.csrfToken; state.robloxConfigured = data.robloxConfigured; state.persistentStorageConfigured = Boolean(data.persistentStorageConfigured); state.minLiveFollowers = Number(data.minLiveFollowers) || 100; state.robloxRedirectUri = data.robloxRedirectUri || ''; state.placeId = data.robloxPlaceId; state.isAdmin = data.isAdmin; state.maxLiveViewers = Number(data.maxLiveViewers) || 3; state.maxUploadBytes = Number(data.maxUploadBytes) || state.maxUploadBytes; state.maxVideoDurationSeconds = Number(data.maxVideoDurationSeconds) || 1800;
  } catch (err) { toast(err.message, 'error'); }
  updateHeader();
  const storageWarning = $('#momentStorageWarning');
  if (storageWarning) storageWarning.classList.toggle('hidden', state.persistentStorageConfigured);
  await Promise.all([loadLives(), loadVideos()]);
  $('#loginBtn').addEventListener('click', () => {
    if (!state.robloxConfigured) { showRobloxSetup(); return; }
    window.location.href = '/auth/roblox';
  });
  $('#logoutBtn').addEventListener('click', async () => { try { await api('/auth/logout', { method: 'POST', body: '{}' }); window.location.reload(); } catch (err) { toast(err.message, 'error'); } });
  $('#modalClose').addEventListener('click', closeModal);
  $('#modalBackdrop').addEventListener('click', event => { if (event.target.id === 'modalBackdrop') closeModal(); });
  $('#searchToggle').addEventListener('click', () => { if (window.matchMedia('(max-width: 700px)').matches) $('#searchPanel').classList.toggle('search-open'); $('#searchPanel').classList.remove('hidden'); $('#searchInput').focus(); });
  $('#searchButton').addEventListener('click', doSearch);
  $('#searchInput').addEventListener('keydown', event => { if (event.key === 'Enter') doSearch(); });
  $('#menuToggle')?.addEventListener('click', () => document.body.classList.toggle('sidebar-collapsed'));
  $$('[data-category]').forEach(button => button.addEventListener('click', () => {
    $$('[data-category]').forEach(item => item.classList.toggle('active', item === button));
    const category = button.dataset.category;
    const matches = text => { const value = String(text || '').toLowerCase(); if (category === 'all') return true; if (category === 'roblox') return /roblox|로블록스|r\d+|blox/i.test(value); if (category === 'minecraft') return /minecraft|마인크래프트|마크/i.test(value); return /game|게임|플레이|rpg|simulator|obby/i.test(value); };
    const lives = state.lives.filter(item => matches(`${item.title} ${item.creator?.displayName || ''}`));
    const videos = state.videos.filter(item => matches(`${item.title} ${item.creator?.displayName || ''}`));
    $('#homeLiveGrid').innerHTML = lives.length ? lives.slice(0, 3).map(liveCard).join('') : '<div class="empty-state">이 카테고리의 라이브가 없습니다.</div>';
    $('#homeMomentGrid').innerHTML = videos.length ? videos.map(momentCard).join('') : '<div class="empty-state">이 카테고리의 영상이 없습니다.</div>';
    setPage('home');
  }));
  document.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const card = event.target.closest('[data-open-live], [data-open-video]');
    if (!card || event.target.closest('button, a, input')) return;
    event.preventDefault();
    if (card.dataset.openLive) { const item = state.lives.find(x => x.id === card.dataset.openLive); if (item) openLive(item); }
    else if (card.dataset.openVideo) { const item = state.videos.find(x => x.id === card.dataset.openVideo); if (item) openVideo(item); }
  });
  document.addEventListener('click', event => {
    const page = event.target.closest('[data-page]'); if (page) { setPage(page.dataset.page); return; }
    const action = event.target.closest('[data-action]'); if (action) {
      const name = action.dataset.action;
      if (name === 'studio') showStudio();
      if (name === 'create-menu') showCreateMenu();
      if (name === 'upload') showUpload();
      if (name === 'channel') openChannel();
      if (name === 'following') showFollowingInfo();
      if (name === 'admin') openAdminPanel();
      return;
    }
    const momentAction = event.target.closest('[data-moment-action]');
    if (momentAction) { event.preventDefault(); event.stopPropagation(); void handleMomentAction(momentAction); return; }
    const momentVideo = event.target.closest('.moment-feed-video');
    if (momentVideo) { event.preventDefault(); if (momentVideo.paused) momentVideo.play().catch(() => {}); else momentVideo.pause(); return; }
    const live = event.target.closest('[data-open-live]'); if (live) { const item = state.lives.find(x => x.id === live.dataset.openLive); if (item) openLive(item); return; }
    const video = event.target.closest('[data-open-video]'); if (video) { const item = state.videos.find(x => x.id === video.dataset.openVideo); if (item) openVideo(item); return; }
    const creator = event.target.closest('[data-profile]'); if (creator) { openProfile(creator.dataset.profile); return; }
  });
  if (new URLSearchParams(location.search).get('login') === 'success') { history.replaceState({}, '', '/'); toast('Roblox 계정이 연결되었습니다.'); }
  if (location.hash.startsWith('#moments-')) setPage('moments');
}

document.addEventListener('DOMContentLoaded', init);
