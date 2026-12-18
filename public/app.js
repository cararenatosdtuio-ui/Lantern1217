'use strict';

const state = { category: 'all', user: null, csrf: '', robloxConfigured: false, minLiveFollowers: 100, placeId: null, isAdmin: false, maxLiveViewers: 3, maxUploadBytes: 1024 * 1024 * 1024, maxVideoDurationSeconds: null, robloxRedirectUri: '', persistentStorageConfigured: false, page: 'home', lives: [], videos: [], creators: [] };
let liveChatSource = null;
let momentFeedObserver = null;
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
const badgeMarkup = creator => creator?.creatorBadge?.id === 'lantern-developer'
  ? '<span class="creator-milestone-badge creator-developer-badge" title="LANTERN 개발자 · Roblox 공식 인증과 별개" aria-label="LANTERN 개발자 인증 배지"><span aria-hidden="true">✦</span>DEV</span>'
  : creator?.creatorBadge?.id === 'lantern-creator-100k' ? '<span class="creator-milestone-badge" title="LANTERN 100K 크리에이터 · Roblox 공식 인증과 별개" aria-label="LANTERN 팔로워 10만 달성 배지"><span aria-hidden="true">✦</span>100K</span>' : '';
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
  if (window.matchMedia('(max-width: 800px)').matches) { document.body.classList.remove('sidebar-collapsed'); $('#menuToggle')?.setAttribute('aria-expanded','false'); }
  if (page !== 'moments') {
    if (momentFeedObserver) { momentFeedObserver.disconnect(); momentFeedObserver = null; }
    $$('.moment-feed-video').forEach(video => video.pause());
  }
  if (page === 'live') { void loadLives(); window.scrollTo({top:0}); return; }
  if (page === 'moments') loadVideos('momentGrid');
  if (page === 'creators') loadCreators();
  if (page === 'effects') return;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function stopModalResources() {
  if (window.__lanternUploadCleanup) { window.__lanternUploadCleanup(); window.__lanternUploadCleanup = null; }
  if (window.__lanternLiveCleanup) { const cleanup = window.__lanternLiveCleanup; window.__lanternLiveCleanup = null; cleanup(); }
  if (liveChatSource) { liveChatSource.close(); liveChatSource = null; }
}
function showModal(html) {
  $('.modal')?.classList.remove('video-watch-modal','live-watch-modal','moment-comments-modal','obs-studio-modal');
  stopModalResources();
  $$('.moment-feed-video').forEach(video => video.pause());
  $('#modalContent').innerHTML = html;
  $('#modalBackdrop').classList.remove('hidden');
}
function closeModal() {
  $('.modal')?.classList.remove('video-watch-modal','live-watch-modal','moment-comments-modal','obs-studio-modal');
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
  const theme = $('#avatarTheme');
  const plus = Boolean(state.user?.isPlus);
  document.body.classList.toggle('lantern-plus-theme',plus);
  if(theme){
    theme.classList.toggle('hidden', !plus || !state.user?.avatarUrl);
    if(plus && state.user?.avatarUrl) theme.src=state.user.avatarUrl;
    else theme.removeAttribute('src');
  }
  $('#loginBtn').classList.toggle('hidden', Boolean(state.user));
  $('#userMenu').classList.toggle('hidden', !state.user);
  $('#adminLink').classList.toggle('hidden', !state.isAdmin);
  if (state.user) {
    $('#userDisplayName').innerHTML = esc(state.user.displayName)+badgeMarkup(state.user);
    if (state.user.avatarUrl) $('#userAvatar').src = state.user.avatarUrl;
    else $('#userAvatar').removeAttribute('src');
  }
}

function liveCard(item) {
  const creatorName = item.creator.displayName || item.creator.username || 'Roblox Creator';
  const initials = esc((creatorName.trim()[0] || 'L').toUpperCase());
  const modeLabel = 'WebRTC 라이브';
  const effectTag = item.spawnEffect ? `<span class="live-reward-chip">✧ ${esc(item.spawnEffect.name)}</span>` : '';
  const viewerLabel = `${Number(item.viewerCount || 0).toLocaleString()}명 시청 중`;
  return `<article class="video-card live-video-card" data-open-live="${esc(item.id)}" tabindex="0" role="button" aria-label="${esc(item.title)} 라이브 시청">
    <div class="video-thumb live-thumb">
      <div class="thumb-backdrop live-backdrop"><div class="thumb-orb"></div><div class="thumb-avatar">${item.creator.avatarUrl ? avatar(item.creator.avatarUrl) : `<span>${initials}</span>`}</div><div class="thumb-caption"><span class="thumb-kicker">LANTERN LIVE</span><strong>${esc(creatorName)}${badgeMarkup(item.creator)}</strong><small>${esc(modeLabel)}</small>${effectTag}</div></div>
      <span class="video-badge live-badge"><i></i> LIVE</span><span class="video-duration">${esc(viewerLabel)}</span>
    </div>
    <div class="video-card-info">${item.creator.avatarUrl ? avatar(item.creator.avatarUrl, 'video-channel-avatar') : `<span class="avatar video-channel-avatar initials-avatar">${initials}</span>`}<div class="video-card-copy"><h3>${esc(item.title)}</h3><p class="video-channel-name">${esc(creatorName)}${badgeMarkup(item.creator)}</p><p class="video-card-meta">${esc(modeLabel)} · ${esc(viewerLabel)}</p></div></div>
  </article>`;
}
function momentCard(item) {
  const sourceLabel = item.videoKind==='music' ? 'MUSIC' : item.videoKind==='short' ? 'SHORT' : 'VIDEO';
  const creatorName = item.creator.displayName || item.creator.username || 'LANTERN Creator';
  const initials = esc((creatorName.trim()[0] || 'L').toUpperCase());
  const media = item.mediaUrl ? `<video class="moment-media" src="${esc(item.mediaUrl)}" muted playsinline preload="metadata"></video>` : '';
  return `<article class="video-card moment-card" data-open-video="${esc(item.id)}" tabindex="0" role="button" aria-label="${esc(item.title)} 영상 보기">
    <div class="video-thumb moment-thumb">${media}<div class="thumb-fallback"><span class="thumb-fallback-mark">▶</span><span>${esc(sourceLabel)}</span></div><span class="video-duration">${item.durationSeconds ? esc(new Date(Math.floor(item.durationSeconds)*1000).toISOString().slice(11,19).replace(/^00:/,'')) : esc(sourceLabel)}</span><span class="play-hover">▶</span><span class="moment-source">${sourceLabel}</span></div>
    <div class="video-card-info">${item.creator.avatarUrl ? avatar(item.creator.avatarUrl, 'video-channel-avatar') : `<span class="avatar video-channel-avatar initials-avatar">${initials}</span>`}<div class="video-card-copy"><h3>${esc(item.title)}</h3><p class="video-channel-name">${esc(creatorName)}${badgeMarkup(item.creator)}</p><p class="video-card-meta">좋아요 ${Number(item.likes || 0).toLocaleString()}개</p></div></div>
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
    <div class="moment-feed-copy"><span class="moment-feed-tag">LANTERN MOMENTS</span><strong>${esc(item.title)}</strong><p>${esc(description)}</p><button class="moment-feed-creator" data-profile="${esc(item.creator.userId)}">${esc(creatorName)}${badgeMarkup(item.creator)} <span>@${esc(username)}</span></button></div>
    <div class="moment-feed-rail">
      <button type="button" class="moment-feed-action ${item.liked ? 'active' : ''}" data-moment-action="like" data-moment-id="${esc(item.id)}" aria-label="좋아요"><span class="moment-action-icon">${item.liked ? '♥' : '♡'}</span><small data-moment-likes="${esc(item.id)}">${Number(item.likes || 0).toLocaleString()}</small></button>
      <button type="button" class="moment-feed-action" data-moment-action="comments" data-moment-id="${esc(item.id)}" aria-label="댓글"><span class="moment-action-icon">▤</span><small data-moment-comments="${esc(item.id)}">${Number(item.comments || 0).toLocaleString()}</small></button>
      ${ownVideo ? '' : `<button type="button" class="moment-feed-action moment-donate-action" data-moment-action="support" data-moment-id="${esc(item.id)}" aria-label="후원"><span class="moment-action-icon">♥</span><small>후원</small></button>`}
      ${ownVideo ? '' : `<button type="button" class="moment-feed-action ${item.isFollowingCreator ? 'active' : ''}" data-moment-action="follow" data-moment-id="${esc(item.id)}" aria-label="크리에이터 팔로우"><span class="moment-action-icon">${item.isFollowingCreator ? '✓' : '＋'}</span><small data-moment-follow="${esc(item.id)}">${'Roblox 팔로우 ↗'}</small></button>`}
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

function renderHomeFeed() {
  const category = state.category;
  const matches = item => {
    if (category === 'all') return true;
    const value = [item.title,item.description,item.creator?.displayName].filter(Boolean).join(' ');
    if (category === 'roblox') return /roblox|로블록스|r\d+|blox/i.test(value);
    if (category === 'minecraft') return /minecraft|마인크래프트|마크/i.test(value);
    return /game|게임|플레이|rpg|simulator|obby/i.test(value);
  };
  const lives=state.lives.filter(matches), videos=state.videos.filter(matches);
  const liveEmpty = category==='all' ? '<div class="empty-state home-empty"><span class="empty-icon live-empty-icon">◉</span><div><strong>현재 방송 중인 라이브가 없어요.</strong><p>첫 방송을 시작해 보세요.</p></div><button class="btn btn-outline" data-action="studio">방송 시작</button></div>' : '<div class="empty-state home-empty">이 카테고리의 라이브가 없습니다.</div>';
  const videoEmpty = category==='all' ? '<div class="empty-state home-empty"><span class="empty-icon">▶</span><div><strong>공개된 동영상이 아직 없어요.</strong><p>첫 동영상을 업로드해 보세요.</p></div><button class="btn btn-outline" data-action="upload">영상 업로드</button></div>' : '<div class="empty-state home-empty">이 카테고리의 동영상이 없습니다.</div>';
  if($('#homeLiveGrid')) $('#homeLiveGrid').innerHTML=lives.length?lives.slice(0,3).map(liveCard).join(''):liveEmpty;
  if($('#homeMomentGrid')) $('#homeMomentGrid').innerHTML=videos.length?videos.map(momentCard).join(''):videoEmpty;
}
async function loadLives() {
  try {
    const data = await api('/api/live'); state.lives = data.items || [];
    $('#liveGrid').innerHTML = state.lives.length ? state.lives.map(liveCard).join('') : '<div class="empty-state">아직 진행 중인 방송이 없어요. 첫 방송을 시작해 보세요.</div>';
    renderHomeFeed();
    $('#statLive').textContent = String(state.lives.length).padStart(2, '0');
    if ($('#liveCountLabel')) $('#liveCountLabel').textContent = `${state.lives.length.toLocaleString()}개 방송`; 
  } catch (err) { toast(err.message, 'error'); }
}
async function loadVideos(target = 'homeMomentGrid') {
  try {
    const data = await api('/api/videos', { cache: 'no-store' }); state.videos = data.items || [];
    const shortVideos = state.videos.filter(v=>v.videoKind==='short');
    const feedHtml = shortVideos.length ? shortVideos.map(momentFeedCard).join('') : '<div class="empty-state">아직 공개된 Moments가 없어요. 첫 영상을 업로드해 보세요.</div>';
    renderHomeFeed();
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
  if (!/^\d{1,20}$/.test(String(creatorId))) return null;
  window.open(profileLink(creatorId),'_blank','noopener,noreferrer');
  toast('Roblox 공식 프로필에서 팔로우를 완료하세요.');
  return null;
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
      <div class="creator-top">${avatar(c.avatarUrl)}<div><div class="creator-name">${esc(c.displayName)}${badgeMarkup(c)}</div><div class="creator-handle">@${esc(c.username)}</div></div></div>
      <div class="creator-stats"><span><strong>${c.followersCount == null ? '—' : Number(c.followersCount).toLocaleString()}</strong> Roblox followers</span></div>
      <button class="btn btn-outline" data-profile="${esc(c.userId)}">채널 보기</button>
      ${state.user && String(state.user.userId) !== String(c.userId) ? `<button class="btn btn-primary" data-follow-creator="${esc(c.userId)}" data-following="${c.isFollowing ? '1' : '0'}">${'Roblox 팔로우 ↗'}</button>` : ''}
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
        <div class="reward-overview-main"><span class="eyebrow">CREATOR MILESTONES</span><strong>${count.toLocaleString()} <small>Roblox 팔로워</small></strong><p>${Number(data.unlockedCount || 0)} / 15개 무료 이펙트 해금</p>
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
    $('#profileContent').innerHTML = `<div class="profile-cover ${c.isPlus ? 'plus-cover' : 'basic-cover'}">${c.isPlus && c.avatarUrl ? `<img class="profile-theme-avatar" src="${esc(c.avatarUrl)}" alt="">` : ''}${c.isPlus ? '<span class="plus-mark">ROBLOX PLUS</span>' : ''}</div>
      <div class="profile-head">${avatar(c.avatarUrl)}<div class="profile-info"><h1>${esc(c.displayName)}${badgeMarkup(c)}</h1><p>@${esc(c.username)} · Roblox User ID ${esc(c.userId)}</p></div>
        <div class="profile-actions">${!isOwnChannel && state.user ? `<button class="btn btn-primary" id="followProfileCreator">${'Roblox 팔로우 ↗'}</button>` : ''}<a class="btn btn-outline" href="${profileLink(c.userId)}" target="_blank" rel="noreferrer">Roblox 프로필 ↗</a>${isOwnChannel ? '<button class="btn btn-outline" data-feature-action="banner-settings">라이브 후원 설정</button>' : ''}</div></div>
      <div class="profile-stats"><span><strong>${c.followersCount == null ? '—' : Number(c.followersCount).toLocaleString()}</strong> Roblox followers</span><span><strong>${data.videos.length}</strong> Moments</span><span><strong>${data.lives.length}</strong> Live</span></div>
      <section class="creator-milestone-panel"><div><strong>${c.creatorBadge?.id==='lantern-developer'?'✦ LANTERN 개발자':'✦ LANTERN 100K 크리에이터'}</strong><p>${c.creatorBadge?.id==='lantern-developer'?'개발자 배지 · 자동 지급':c.creatorBadge?'팔로워 10만 명 달성 · 배지 획득 완료':c.followersCount==null?'팔로워 수 확인 중':`${Number(c.followersCount).toLocaleString()} / 100,000 Roblox 팔로워`}</p><small>서버 자동 지급 · LANTERN 자체 인증 배지 · Roblox 공식 인증과 별개</small></div>${badgeMarkup(c)}</section>
      ${data.spawnEffects?.selectedEffect ? `<section class="profile-spawn-reward"><div class="section-heading"><div><div class="eyebrow">CREATOR REWARD</div><h2>대표 스폰 이펙트</h2></div><span class="reward-developer">Cararenato_Studio10 · FREE</span></div><div class="profile-spawn-reward-card">${rewardArt(data.spawnEffects.selectedEffect)}<div><strong>${esc(data.spawnEffects.selectedEffect.name)}</strong><p>Roblox 팔로워 달성 보상 · ${Number(data.spawnEffects.unlockedCount || 0)}개 해금</p><small>LANTERN LIVE 영상 화면에서 표시되는 효과</small></div></div></section>` : ''}
      <section class="channel-announcements"><div class="section-heading"><div><div class="eyebrow">CREATOR UPDATES</div><h2>채널 공지</h2></div>${isOwnChannel ? '<button class="btn btn-outline" id="writeChannelAnnouncement">＋ 공지 작성</button>' : ''}</div>
        <div class="channel-announcement-list">${announcements.length ? announcements.map(a => `<article class="channel-announcement-card"><div class="channel-announcement-head"><h3>${esc(a.title)}</h3><time class="channel-announcement-meta">${esc(a.created_at)}</time></div><p class="channel-announcement-body">${esc(a.body)}</p>${isOwnChannel ? `<div class="channel-announcement-actions"><button type="button" data-delete-announcement="${esc(a.id)}">공지 삭제</button></div>` : ''}</article>`).join('') : '<div class="empty-state">아직 등록된 채널 공지가 없습니다.</div>'}</div></section>
      <div class="section-heading"><div><div class="eyebrow">CHANNEL CONTENT</div><h2>Moments</h2></div></div>
      <div class="moment-grid">${data.videos.length ? data.videos.map(v => momentCard({ ...v, mediaUrl: `/media/${encodeURIComponent(v.id)}`, creator: c, likes: Number(v.likes || 0), liked: Boolean(v.viewer_liked), isFollowingCreator: Boolean(c.isFollowing) })).join('') : '<div class="empty-state">아직 공개된 영상이 없습니다.</div>'}</div>
      <p class="moderation-note">팔로우는 Roblox 공식 프로필에서 진행됩니다.</p>`;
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
      <button type="button" class="create-menu-option" data-feature-action="banner-settings"><span class="create-menu-icon">♥</span><span class="create-menu-copy"><strong>라이브 후원 설정</strong><small>시청 화면에 표시할 Roblox 후원 게임 패스를 등록</small></span><span class="create-menu-arrow">›</span></button>
    </div>`);
  $('#chooseCreateUpload').addEventListener('click', () => { closeModal(); showUpload(); });
  $('#chooseCreateAnnouncement').addEventListener('click', () => { closeModal(); showAnnouncementComposer(); });
  $('#chooseCreateLive')?.addEventListener('click',()=>{closeModal();showStudio();});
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
  if (!state.user) return requireLogin('사이트에서 진행하는 라이브를 시청하려면 Roblox 로그인하세요.');
  if (String(item.creator.userId) === String(state.user.userId)) return showStudio();

  showModal(`<div class="live-watch-header"><span class="live-watch-label"><i></i> LIVE</span><h2>${esc(item.title)}</h2></div>
    <div class="live-watch-layout">
      <div class="live-watch-main">
        <div class="live-video-stage"><video id="livePlayer" class="video-player" controls autoplay playsinline></video><div id="liveChatOverlay" class="live-chat-overlay" aria-live="polite" aria-atomic="false"></div>${item.spawnEffect ? `<div class="live-spawn-effect-overlay">${rewardArt(item.spawnEffect, 'live-reward-art')}<strong>${esc(item.spawnEffect.name)}</strong><small>CREATOR MILESTONE REWARD</small></div>` : ''}</div>
        <div id="siteViewerStatus" class="live-status">방송자와 WebRTC로 직접 연결하는 중...</div>
        <div class="live-watch-creator">${item.creator.avatarUrl ? avatar(item.creator.avatarUrl) : '<span class="avatar live-creator-placeholder" aria-hidden="true">L</span>'}<div><strong>${esc(item.creator.displayName || item.creator.username)}${badgeMarkup(item.creator)}</strong><small>@${esc(item.creator.username || 'Roblox')}</small></div><button class="btn btn-outline" id="followLiveCreator">Roblox 팔로우 ↗</button></div>
        <div class="live-watch-tools"><a class="btn btn-outline" href="${profileLink(item.creator.userId)}" target="_blank" rel="noopener noreferrer">프로필</a><button class="btn btn-outline" id="reportLive">방송 신고</button></div>
        <p class="moderation-note">방송자는 OBS WHIP, 가상 카메라 또는 화면 공유로 송출합니다. 영상은 WebRTC로 전송됩니다.</p>
      </div>
      <aside class="live-chat-box live-chat-rail" aria-label="실시간 채팅">
        <div class="chat-heading">실시간 채팅 <span>LIVE</span></div>
        <div id="liveChatMessages" class="chat-messages" role="log" aria-live="polite">채팅을 불러오는 중...</div>
        <section id="liveSupportPanel" class="live-support-panel hidden" aria-labelledby="liveSupportTitle">
          <div class="live-support-head"><span class="live-support-heart" aria-hidden="true">♥</span><div><h3 id="liveSupportTitle">Robux 후원</h3><p>${esc(item.creator.displayName || item.creator.username)} 님의 방송을 응원하세요.</p></div><button type="button" id="closeLiveSupport" class="live-support-close" aria-label="후원 닫기">×</button></div>
          <div id="liveSupportOffer" class="live-support-offer" aria-live="polite">등록된 후원을 확인하는 중...</div>
          <form id="liveSupportMessageForm" class="live-support-message-form"><label for="liveSupportMessage">응원 메시지 (무료 채팅)</label><div class="live-support-message-row"><input class="field" id="liveSupportMessage" name="body" maxlength="270" required placeholder="방송을 응원해 주세요!"><button type="submit" class="btn btn-outline">보내기</button></div><small>결제와 별개로 일반 채팅에 전송됩니다.</small></form>
        </section>
        <form id="liveChatForm" class="chat-form"><input class="field" name="body" maxlength="300" placeholder="채팅 메시지 입력" required aria-label="채팅 메시지"><button class="btn btn-primary" type="submit">전송</button></form>
        <div class="live-chat-toolbar"><button id="toggleLiveSupport" class="live-support-toggle" type="button" aria-controls="liveSupportPanel" aria-expanded="false"><span aria-hidden="true">♥</span> 후원하기</button><a href="https://www.roblox.com/transactions" target="_blank" rel="noopener noreferrer">Robux 거래 내역 ↗</a></div>
      </aside>
    </div>`);
  $('.modal')?.classList.add('live-watch-modal');
  bindLiveSupport(item);

  openSiteLiveViewer(item).catch(err => {
    const status = $('#siteViewerStatus');
    if (status) status.textContent = `방송 연결 실패: ${err.message}`;
  });
  $('#reportLive').addEventListener('click', () => reportTarget('live', item.id));
  $('#followLiveCreator')?.addEventListener('click', async event => {
    const button = event.currentTarget; button.disabled = true;
    try {
      const result = await toggleCreatorFollow(item.creator.userId);
      if (result) { button.textContent = result.following ? '팔로잉' : '채널 팔로우'; item.creator.isFollowing = result.following; }
    } catch (err) { toast(err.message, 'error'); }
    finally { button.disabled = false; }
  });
  loadLiveMessages(item.id);
  liveChatSource = new EventSource(`/api/live/${encodeURIComponent(item.id)}/events`);
  liveChatSource.addEventListener('message', event => {
    try { appendLiveChatMessage(JSON.parse(event.data)); } catch { /* Ignore malformed chat events. */ }
  });
  $('#liveChatForm').addEventListener('submit', async event => {
    event.preventDefault();
    if (!requireLogin('실시간 채팅을 사용하려면 로그인하세요.')) return;
    const body = new FormData(event.currentTarget).get('body');
    try {
      await api(`/api/live/${encodeURIComponent(item.id)}/messages`, { method: 'POST', body: JSON.stringify({ body }) });
      event.currentTarget.reset();
    } catch (err) { toast(err.message, 'error'); }
  });
}

// The checkout remains in a new Roblox tab. Never close or recreate the playing stream.
function bindLiveSupport(item, options={}) {
  const toggle = $('#toggleLiveSupport'), panel = $('#liveSupportPanel'), offer = $('#liveSupportOffer');
  if (!toggle || !panel || !offer) return;
  let requestGeneration = 0;
  const hide = () => {
    requestGeneration++;
    panel.classList.add('hidden');
    toggle.setAttribute('aria-expanded','false');
    toggle.focus();
  };
  const show = async () => {
    panel.classList.remove('hidden');
    toggle.setAttribute('aria-expanded','true');
    offer.innerHTML = '<p class="live-support-status">등록된 후원 정보를 확인하는 중...</p>';
    const generation = ++requestGeneration;
    try {
      const result = await api('/api/creators/' + encodeURIComponent(item.creator.userId) + '/support',{cache:'no-store'});
      if (generation !== requestGeneration || !offer.isConnected) return;
      const passId = String(result.gamepassId || '');
      if (!/^\d{1,20}$/.test(passId)) throw new Error('등록된 게임 패스가 올바르지 않습니다.');
      const url = 'https://www.roblox.com/game-pass/' + encodeURIComponent(passId);
      offer.innerHTML = `<div class="live-support-product"><span class="live-support-coin" aria-hidden="true">R$</span><div><strong>Roblox 게임 패스 후원</strong><small>가격과 판매자는 Roblox 구매 화면에서 확인</small></div></div><a class="btn btn-primary live-support-purchase" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Roblox에서 후원하기 ↗</a><p class="live-support-disclosure">구매는 새 Roblox 탭에서 처리됩니다. LANTERN은 결제 성공이나 지급액을 확인하지 않습니다.</p>`;
    } catch (error) {
      if (generation !== requestGeneration || !offer.isConnected) return;
      offer.textContent = '';
      const description = document.createElement('p');
      description.className = 'live-support-status';
      description.textContent = error.message || '후원 정보를 불러오지 못했습니다.';
      offer.append(description);
      const retry = document.createElement('button'); retry.type = 'button';
      retry.className = 'btn btn-outline live-support-retry'; retry.textContent = '다시 확인';
      retry.addEventListener('click', show); offer.append(retry);
    }
  };
  toggle.addEventListener('click', () => panel.classList.contains('hidden') ? void show() : hide());
  $('#closeLiveSupport')?.addEventListener('click', hide);
  if(options.open)void show();
  $('#liveSupportMessageForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    if(!state.user){toast('응원 메시지를 보내려면 Roblox 로그인하세요.','error');return;}
    const form = event.currentTarget, input = form.elements.body, submit = form.querySelector('button[type="submit"]');
    const message = input.value.trim();
    if (!message || submit.disabled) return;
    submit.disabled = true;
    try {
      await api(options.moment?('/api/videos/'+encodeURIComponent(item.id)+'/comments'):('/api/live/'+encodeURIComponent(item.id)+'/messages'), {method:'POST', body:JSON.stringify({body:'응원 · '+message})});
      form.reset();
      if(options.onComment)await options.onComment();
      toast(options.moment?'응원 댓글을 남겼습니다.':'응원 메시지를 채팅으로 전송했습니다.');
    } catch (err) { toast(err.message,'error'); }
    finally { submit.disabled = false; }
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
  const connectHintTimer = window.setTimeout(() => {
    if (!leaving && peer && peer.connectionState !== 'connected') {
      setStatus(joined.turnAvailable
        ? '연결이 지연되고 있어요. 방송자와 시청자 모두 인터넷 연결을 확인해 주세요.'
        : '연결이 지연되고 있어요. 이 네트워크는 TURN 중계 서버가 필요할 수 있습니다.');
    }
  }, 12000);
  peer.addEventListener('connectionstatechange', () => {
    if (peer.connectionState === 'connected' || peer.connectionState === 'failed' || peer.connectionState === 'closed') window.clearTimeout(connectHintTimer);
  });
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
        if (message.type === 'answer' && !peer.remoteDescription) {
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
  showModal(`<div class="eyebrow">LANTERN BROWSER LIVE</div><h2>OBS / 화면 공유 라이브</h2>
    <p class="modal-sub">OBS WHIP 연결 정보를 생성해 OBS의 서버 URL과 Bearer Token을 입력하세요. 방송 스튜디오 탭은 송출 중 열어 두세요.</p>
    <div class="live-video-stage"><video id="siteHostPreview" class="video-player" autoplay muted playsinline></video><div id="siteHostChatOverlay" class="live-chat-overlay" aria-live="polite" aria-atomic="false"></div></div>
    <div id="siteHostStatus" class="live-status">방송 방이 만들어졌어요. OBS 연결 정보를 생성하세요.</div>
    <div class="stream-details"><strong>방송 정보</strong><p class="moderation-note">${esc(live.title)} · 최대 동시 시청 ${Number(live.maxViewers || state.maxLiveViewers)}명</p><p class="moderation-note">시청자 채팅은 방송 영상 위에 실시간 말풍선으로 표시됩니다.</p><p class="moderation-note">WHIP 모드는 OBS의 장면과 오디오를 수신합니다. 화면 공유 모드에서는 게임 창과 오디오 공유를 선택하세요.</p></div>
    <section class="stream-details obs-connect-card"><div class="obs-connect-heading"><div><strong>OBS 직접 연결 · WHIP</strong><p class="moderation-note">OBS 설정 → 방송 → 서비스 WHIP을 선택하세요.</p></div><span id="obsConnectionBadge" class="obs-connection-badge">연결 안 됨</span></div><button id="prepareObsWhip" class="btn btn-primary" type="button">${live.status==='live'?'기존 방송 초기화 및 OBS 재연결':'OBS 연결 정보 다시 생성'}</button><p id="obsWhipStatus" class="obs-whip-status" role="status">OBS 서버 URL과 토큰을 준비합니다.</p><div id="obsWhipFields" class="hidden"><label class="form-label" for="obsWhipUrl">서버 URL</label><div class="obs-copy-field"><input id="obsWhipUrl" class="field" readonly><button type="button" class="btn btn-outline" id="copyObsUrl">복사</button></div><label class="form-label" for="obsWhipToken">Bearer Token (스트림 키)</label><div class="obs-copy-field"><input id="obsWhipToken" class="field" type="password" readonly autocomplete="off"><button class="btn btn-outline" id="copyObsToken" type="button">복사</button><button class="btn btn-outline" id="showObsToken" type="button" aria-label="스트림 키 보기">보기</button></div><p class="moderation-note">토큰은 공개하지 마세요. OBS의 WHIP 서비스, 서버 URL, Bearer Token을 입력한 후 15분 이내에 방송을 시작하세요. OBS에는 Custom 대신 WHIP 서비스를 선택하세요. OBS에서 방송 중지를 누르면 LANTERN 방송도 종료됩니다.</p></div></section><div class="stream-details"><strong>대체 연결 · 가상 카메라 / 화면 공유</strong><p class="moderation-note">WHIP 연결이 안 되면 OBS Virtual Camera 또는 OBS 화면 공유를 사용하세요. 가상 카메라에는 오디오가 포함되지 않습니다.</p><label class="form-label">오디오 입력 (선택)</label><select class="field" id="obsAudio"><option value="off">오디오 없음</option><option value="default">기본 마이크</option></select><button type="button" class="btn btn-outline" id="refreshObsAudio">오디오 장치 검색</button></div><div class="site-live-controls"><button class="btn btn-primary" id="startObsLive">OBS 가상 카메라 방송</button><button class="btn btn-outline" id="startScreenLive">화면 공유 방송</button></div>
    <div class="modal-actions"><button class="btn btn-outline" id="endSiteLive">방송 종료</button></div>
    <p class="moderation-note">채팅 오버레이는 LANTERN 시청 화면에 표시됩니다. 방송 스튜디오 탭을 닫거나 영상 입력을 종료하면 방송이 종료됩니다.</p>`);

  $('.modal')?.classList.add('obs-studio-modal');
  const peers = new Map();
  const pendingRemoteByViewer = new Map();
  let localStream = null;
  let screenStream = null;
  let pollTimer = null;
  let heartbeatTimer = null;
  let signalCursor = 0;
  let pollBusy = false;
  let closed = false;
  let started = false;
  let activating = false;
  let obsPeer = null, obsStream = null, obsTimer = null, obsDeadline = null, obsSession = null, obsPollBusy = false, obsCandidateCursor = 0, obsConfig = null, obsGeneration = 0, obsNetworkTimer = null, obsPreparing = false, obsPollFailures = 0, obsEvents = null, obsCandidatesReady = false, obsConnecting = false;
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
    localStream = null; screenStream = null;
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
    stopPeers(); stopMedia(); stopObsBridge(false);
  };
  const stopServerSession = async () => {
    if (closed) return;
    closed = true; stopResources();
    if (liveChatSource) { liveChatSource.close(); liveChatSource = null; }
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
  async function activateCapture(stream, mode) {
    if(started || activating || closed)return;
    activating=true;
    try {
      if(closed){stream.getTracks().forEach(t=>t.stop());return;}
      const screenVideoTrack = stream.getVideoTracks()[0];
      if (!screenVideoTrack) throw new Error('공유할 화면을 선택하지 않았습니다.');
      screenVideoTrack.contentHint = 'motion';
      localStream = stream;
      if (mode==='screen' && !stream.getAudioTracks().length) {
        toast('화면은 공유되지만 게임 소리는 포함되지 않았어요. 화면 선택 창에서 오디오 공유를 켜 주세요.');
      }
      const screenTrack = stream.getVideoTracks()[0];
      screenTrack.addEventListener('ended', () => { if (!closed) { toast('방송 영상 입력이 중지되어 방송을 종료합니다.'); void stopServerSession(); } }, { once: true });
      const preview = $('#siteHostPreview');
      if (preview) { preview.srcObject = localStream; void preview.play().catch(()=>{}); }
      const startedLive = await api(`/api/live/${encodeURIComponent(live.id)}/start`, { method: 'POST', body: '{}' });
      if(closed){await api('/api/live/'+encodeURIComponent(live.id)+'/end',{method:'POST',body:'{}'}).catch(()=>{});return;}
      iceServers = startedLive.iceServers || iceServers;
      turnAvailable = Boolean(startedLive.turnAvailable);
      started = true;
      $('#prepareObsWhip') && ($('#prepareObsWhip').disabled=true);
      disableCaptureChoices(true);
      await api(`/api/live/${encodeURIComponent(live.id)}/heartbeat`, { method: 'POST', body: '{}' });
      if(closed)return;
      pollTimer = setInterval(pollSignals, 1000);
      heartbeatTimer = setInterval(() => api(`/api/live/${encodeURIComponent(live.id)}/heartbeat`, { method: 'POST', body: '{}' }).catch(() => {}), 12_000);
      setStatus(turnAvailable
        ? '사이트 방송 송출 중 · 안정적인 중계 연결 준비 완료 · 시청자 대기 중'
        : '방송 송출 중 · 직접 WebRTC 연결 대기 중 (네트워크에 따라 TURN 중계가 필요할 수 있어요)');
      await pollSignals();
      toast('LANTERN LIVE에서 방송을 시작했어요.');
      await loadLives();

    } finally {activating=false;}
  }
  const obsPath = '/api/live/'+encodeURIComponent(live.id)+'/obs';
  function setObsState(text,badge='연결 대기'){
    const status=$('#obsWhipStatus');if(status)status.textContent=text;
    const badgeNode=$('#obsConnectionBadge');if(badgeNode){badgeNode.textContent=badge;badgeNode.classList.toggle('connected',badge==='방송 중');}
  }
  function disableCaptureChoices(value){
    for(const id of ['startObsLive','startScreenLive']){const el=$('#'+id);if(el)el.disabled=value;}
  }
  function stopObsBridge(notify=true) {
    const previousPreparationId=obsConfig?.preparationId;
    obsGeneration++;
    if(obsEvents){obsEvents.close();obsEvents=null;}obsCandidatesReady=false;obsConnecting=false;
    if(obsTimer)clearInterval(obsTimer);if(obsDeadline)clearTimeout(obsDeadline);if(obsNetworkTimer)clearTimeout(obsNetworkTimer);
    obsTimer=obsDeadline=obsNetworkTimer=null;obsSession=null;obsCandidateCursor=0;obsPollBusy=false;obsConfig=null;obsPreparing=false;obsPollFailures=0;
    if(obsPeer){obsPeer.onconnectionstatechange=null;obsPeer.close();obsPeer=null;}
    if(obsStream){obsStream.getTracks().forEach(t=>t.stop());obsStream=null;}
    const token=$('#obsWhipToken');if(token){token.value='';token.type='password';}
    const url=$('#obsWhipUrl');if(url)url.value='';
    $('#obsWhipFields')?.classList.add('hidden');
    if(notify&&previousPreparationId)void api(obsPath+'/cancel',{method:'POST',body:JSON.stringify({preparationId:previousPreparationId})}).catch(()=>{});
  }
  function obsFailed(message){
    if(closed)return;
    if(started || activating){setObsState(message,'종료 중');setStatus(message);void stopServerSession();return;}
    stopObsBridge(true);setObsState(message,'연결 실패');setStatus(message);toast(message,'error');disableCaptureChoices(false);
    const button=$('#prepareObsWhip');if(button){button.disabled=false;button.textContent='OBS 연결 정보 다시 생성';}
  }
  function gatherObsIce(pc,ms=3900){
    return new Promise((resolve,reject)=>{
      if(pc.iceGatheringState==='complete')return resolve();
      let timer;
      const done=()=>{if(timer)clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',listener);resolve();};
      const listener=()=>{if(pc.iceGatheringState==='complete')done();};
      pc.addEventListener('icegatheringstatechange',listener);
      timer=setTimeout(()=>{if(pc.localDescription?.sdp.includes('a=candidate:'))done();else{pc.removeEventListener('icegatheringstatechange',listener);reject(new Error('네트워크 후보를 찾지 못했습니다.'));}},ms);
    });
  }
  async function acceptObsOffer(data,generation) {
    obsSession=data.sessionId;obsCandidateCursor=0;
    const config=obsConfig;const pc=new RTCPeerConnection({iceServers:config?.iceServers||[],iceCandidatePoolSize:0,bundlePolicy:'max-bundle'});
    obsPeer=pc;obsStream=new MediaStream();
    const current=()=>!closed&&generation===obsGeneration&&obsPeer===pc;
    const activateIfReady=async()=>{
      if(!current()||started||activating||pc.connectionState!=='connected'||!obsStream.getVideoTracks().some(t=>!t.muted&&t.readyState==='live'))return;
      try {if(obsDeadline)clearTimeout(obsDeadline);await activateCapture(obsStream,'whip');if(!current())return;setObsState('OBS 영상과 오디오를 수신하고 있습니다.','방송 중');}
      catch(error){obsFailed('송출 시작 실패: '+error.message);}
    };
    pc.ontrack=event=>{
      if(!current())return;
      if(!obsStream.getTracks().some(t=>t.id===event.track.id))obsStream.addTrack(event.track);
      event.track.addEventListener('unmute',()=>{void activateIfReady();});
      void activateIfReady();
    };
    pc.onconnectionstatechange=()=>{
      if(!current())return;
      if(pc.connectionState==='connected'){if(obsNetworkTimer)clearTimeout(obsNetworkTimer);obsNetworkTimer=null;setObsState('OBS 연결 완료 · 영상 수신 대기','연결됨');void activateIfReady();}
      else if(pc.connectionState==='failed'||pc.connectionState==='closed'){obsFailed('OBS 네트워크 연결이 종료되었습니다.');}
      else if(pc.connectionState==='disconnected'){setObsState('OBS 연결이 잠시 끊겨 재연결을 기다리고 있습니다.','재연결 중');if(obsNetworkTimer)clearTimeout(obsNetworkTimer);obsNetworkTimer=setTimeout(()=>obsFailed('OBS 연결이 복구되지 않았습니다.'),12000);}
    };
    disableCaptureChoices(true);const prep=$('#prepareObsWhip');if(prep)prep.disabled=true;
    setObsState('OBS 연결 요청을 처리하는 중…','연결 중');
    await pc.setRemoteDescription({type:'offer',sdp:data.offer});
    obsCandidatesReady=true;
    const answer=await pc.createAnswer();await pc.setLocalDescription(answer);await gatherObsIce(pc);
    if(!current())return;
    await api(obsPath+'/answer',{method:'POST',body:JSON.stringify({sessionId:obsSession,sdp:pc.localDescription.sdp})});
    if(!current())return;
    obsDeadline=setTimeout(()=>{if(!started)obsFailed('OBS 영상이 도착하지 않았습니다. OBS 설정과 네트워크를 확인하세요.');},30000);
  }
  async function handleObsData(data,generation){
    if(closed||generation!==obsGeneration)return;
    if(data.state==='ended'){obsFailed(data.reason||'OBS 방송이 종료되었습니다.');return;}
    if(data.state==='offered'&&data.offer&&!obsSession&&!obsConnecting){
      obsConnecting=true;try{await acceptObsOffer(data,generation);}finally{obsConnecting=false;}
    }
    if(generation!==obsGeneration||closed)return;
    if(obsPeer&&obsCandidatesReady&&obsSession===data.sessionId){
      const candidates=data.candidates||[];while(obsCandidateCursor<candidates.length){const candidate=candidates[obsCandidateCursor++];try{await obsPeer.addIceCandidate(candidate);}catch{}}
    }
  }
  async function pollObs(generation){
    if(obsPollBusy||closed||generation!==obsGeneration)return;
    obsPollBusy=true;
    try {
      const data=await api(obsPath+'/poll',{cache:'no-store'});
      obsPollFailures=0;
      await handleObsData(data,generation);
    } catch(error){if(generation===obsGeneration&&!closed){obsPollFailures++;if(obsPollFailures>=3)obsFailed(error.message);}}
    finally{if(generation===obsGeneration)obsPollBusy=false;}
  }
  async function prepareObs({replaceLive=false}={}){
    if(started||closed||obsPreparing)return;
    if(!window.isSecureContext||typeof RTCPeerConnection==='undefined'){toast('HTTPS와 WebRTC를 지원하는 브라우저에서 연결하세요.','error');return;}
    stopObsBridge(false);obsPreparing=true;
    const generation=obsGeneration;
    disableCaptureChoices(true);
    const button=$('#prepareObsWhip');if(button)button.disabled=true;
    setObsState('서버 URL과 토큰을 생성하고 있습니다.','준비 중');
    try {
      const fresh=await api('/api/bootstrap',{cache:'no-store'});
      if(!fresh.user||!fresh.csrfToken)throw new Error('Roblox 로그인 세션이 만료되었습니다. 새로 로그인하세요.');
      if(closed||generation!==obsGeneration)return;
      state.csrf=fresh.csrfToken;
      const config=await api(obsPath+'/prepare',{method:'POST',body:JSON.stringify({replaceLive})});
      if(!config?.serverUrl||!config?.bearerToken)throw new Error('OBS 연결 주소 또는 토큰을 받지 못했습니다. 다시 생성하세요.');
      if(closed||generation!==obsGeneration)return;
      obsConfig=config;
      $('#obsWhipUrl').value=config.serverUrl;$('#obsWhipToken').value=config.bearerToken;$('#obsWhipFields').classList.remove('hidden');
      setObsState('OBS에서 서비스 WHIP을 선택하고 서버 URL과 Bearer Token을 입력한 뒤 방송 시작을 누르세요.','대기 중');
      setStatus('OBS 연결 정보 준비 완료 · OBS에서 송출을 시작하세요.');
      if(button){button.disabled=false;button.textContent='OBS 연결 정보 다시 생성';}
      disableCaptureChoices(false);
      // SSE delivers offers immediately even when a background tab throttles timers.
      if(typeof EventSource!=='undefined'){
        obsEvents=new EventSource(obsPath+'/events');
        obsEvents.onmessage=event=>{
          try{void handleObsData(JSON.parse(event.data),generation).catch(err=>{if(generation===obsGeneration&&!closed)obsFailed(err.message);});}catch{}
        };
      }
      await pollObs(generation);
      if(generation===obsGeneration&&!closed)obsTimer=setInterval(()=>void pollObs(generation),1000);
    } catch(error){if(!closed&&generation===obsGeneration)obsFailed(error.message);}
    finally{if(generation===obsGeneration)obsPreparing=false;}
  }
  $('#prepareObsWhip')?.addEventListener('click',()=>{if(!started)void prepareObs({replaceLive:live.status==='live'});});
  const copyObsField=async id=>{const field=$('#'+id);if(!field?.value)return;try{await navigator.clipboard.writeText(field.value);toast('복사했습니다.');}catch{field.select();toast('자동 복사에 실패했습니다. 직접 복사해 주세요.','error');}};
  $('#copyObsUrl')?.addEventListener('click',()=>void copyObsField('obsWhipUrl'));
  $('#copyObsToken')?.addEventListener('click',()=>void copyObsField('obsWhipToken'));
  $('#showObsToken')?.addEventListener('click',event=>{const field=$('#obsWhipToken');if(!field)return;field.type=field.type==='password'?'text':'password';event.currentTarget.textContent=field.type==='password'?'보기':'숨기기';});
  async function beginCapture(mode='screen') {
    if (started || closed || activating) return;
    if(obsConfig||obsPreparing){stopObsBridge(true);setObsState('WHIP 연결이 취소되었습니다. 대체 입력을 사용합니다.','취소됨');const prep=$('#prepareObsWhip');if(prep)prep.disabled=true;}
    if (!window.isSecureContext || !navigator.mediaDevices) return toast('방송은 HTTPS 및 지원 브라우저에서만 가능합니다.', 'error');
    const screenButton = $('#startScreenLive');
    const obsButton = $('#startObsLive');
    const disableButtons=value=>{if(screenButton)screenButton.disabled=value;if(obsButton)obsButton.disabled=value;};
    disableButtons(true);
    try {
      if(mode==='obs'){
        const media=navigator.mediaDevices;
        let devices=await media.enumerateDevices();
        if(!devices.some(d=>d.kind==='videoinput' && /OBS.*Virtual|OBS.*가상/i.test(d.label))){
          const permission=await media.getUserMedia({video:true,audio:false});
          try{devices=await media.enumerateDevices();}finally{permission.getTracks().forEach(t=>t.stop());}
        }
        const obs=devices.find(d=>d.kind==='videoinput' && /OBS.*Virtual|OBS.*가상/i.test(d.label));
        if(!obs)throw new Error('OBS Virtual Camera를 찾지 못했습니다. OBS에서 가상 카메라를 시작한 후 다시 시도하세요.');
        const audioId=$('#obsAudio')?.value||'off';
        screenStream=await media.getUserMedia({video:{deviceId:{exact:obs.deviceId},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30}},audio:audioId==='off'?false:audioId==='default'?true:{deviceId:{exact:audioId}}});
      }else{
        if(!navigator.mediaDevices.getDisplayMedia)throw new Error('이 브라우저는 화면 공유를 지원하지 않습니다.');
        screenStream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 30, max: 30 } }, audio: true, preferCurrentTab: false, selfBrowserSurface: 'exclude', systemAudio: 'include' });
      }
      await activateCapture(screenStream,mode);
    } catch (err) {
      stopMedia();
      $('#prepareObsWhip') && ($('#prepareObsWhip').disabled=false);
      disableButtons(false);
      setStatus(`방송 시작 실패: ${err.message || '브라우저 권한 또는 서버 연결을 확인하세요.'}`);
      toast(err.message || '카메라 또는 마이크를 사용할 수 없습니다.', 'error');
    }
  }
  $('#startScreenLive').addEventListener('click', () => beginCapture('screen'));
  $('#startObsLive').addEventListener('click',()=>beginCapture('obs'));
  $('#refreshObsAudio').addEventListener('click',async()=>{
    try{const media=navigator.mediaDevices;const permission=await media.getUserMedia({audio:true,video:false});try{const devices=await media.enumerateDevices();const select=$('#obsAudio');if(!select)return;select.replaceChildren(new Option('오디오 없음','off'),new Option('기본 마이크','default'));for(const d of devices.filter(x=>x.kind==='audioinput'&&x.deviceId!=='default'))select.add(new Option(d.label||'오디오 입력',d.deviceId));}finally{permission.getTracks().forEach(t=>t.stop());}}catch(err){toast('오디오 장치 검색 실패: '+err.message,'error');}
  });
  $('#endSiteLive').addEventListener('click', async () => {
    await stopServerSession();
    window.__lanternLiveCleanup = null;
    closeModal();
    toast('사이트 방송을 종료했습니다.');
  });
  if(live.status!=='live')void prepareObs();
  else setObsState('진행 중인 이전 방송입니다. 기존 방송 초기화 버튼을 누르면 새 연결 정보를 발급합니다.','재연결 필요');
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
  name.innerHTML = esc(String(message.display_name || message.displayName || message.username || 'Roblox 사용자').slice(0,36))+badgeMarkup(message);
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
  row.innerHTML = `<strong>${esc(message.display_name || message.displayName || message.username || 'Roblox 사용자')}${badgeMarkup(message)}</strong><span>${esc(message.body)}</span>`;
  box.append(row);
  while (box.children.length > 100) box.firstElementChild.remove();
  if (atBottom) box.scrollTop = box.scrollHeight;
}
async function loadLiveMessages(liveId) {
  try {
    const data = await api(`/api/live/${encodeURIComponent(liveId)}/messages`);
    const box = $('#liveChatMessages'); if (!box) return;
    box.innerHTML = data.items.length ? data.items.map(m => `<div class="chat-message" data-message-id="${esc(m.id)}"><strong>${esc(m.display_name)}${badgeMarkup(m)}</strong><span>${esc(m.body)}</span></div>`).join('') : '<p class="moderation-note">첫 메시지를 남겨보세요.</p>';
    box.scrollTop = box.scrollHeight;
  } catch (err) { const box = $('#liveChatMessages'); if (box) box.textContent = err.message; }
}

function momentSupportMarkup(item) {
  if(state.user&&String(state.user.userId)===String(item.creator.userId))return '';
  return `<div class="moment-support-container"><section id="liveSupportPanel" class="live-support-panel hidden" aria-labelledby="liveSupportTitle"><div class="live-support-head"><span class="live-support-heart" aria-hidden="true">♥</span><div><h3 id="liveSupportTitle">Robux 후원</h3><p>${esc(item.creator.displayName||item.creator.username)} 님의 영상을 응원하세요.</p></div><button type="button" id="closeLiveSupport" class="live-support-close" aria-label="후원 닫기">×</button></div><div id="liveSupportOffer" class="live-support-offer" role="status">등록된 후원을 확인하는 중...</div><form id="liveSupportMessageForm" class="live-support-message-form"><label for="liveSupportMessage">응원 댓글 (무료)</label><div class="live-support-message-row"><input class="field" id="liveSupportMessage" name="body" maxlength="450" required placeholder="응원 댓글 작성"><button type="submit" class="btn btn-outline">보내기</button></div><small>결제 여부와 관계없이 일반 댓글로 게시됩니다.</small></form></section><div class="live-chat-toolbar"><button id="toggleLiveSupport" class="live-support-toggle" type="button" aria-controls="liveSupportPanel" aria-expanded="false"><span aria-hidden="true">♥</span> 후원하기</button><a href="https://www.roblox.com/transactions" target="_blank" rel="noopener noreferrer">Robux 거래 내역 ↗</a></div></div>`;
}
async function openVideo(item) {
  showModal(`<div class="eyebrow">MOMENTS</div><h2>${esc(item.title)}</h2><p class="modal-sub">${esc(item.creator.displayName || item.creator.username)}${badgeMarkup(item.creator)}</p>
    <video class="video-player" controls playsinline src="${esc(item.mediaUrl)}"></video>
    <p class="modal-sub">${esc(item.description || '')}</p>
    <div class="modal-actions"><button class="btn btn-primary" id="likeVideo">${item.liked ? '♥' : '♡'} 좋아요 · ${Number(item.likes || 0)}</button>${state.user && String(state.user.userId) !== String(item.creator.userId) ? `<button class="btn btn-outline" id="followVideoCreator">${'Roblox 팔로우 ↗'}</button>` : ''}<button class="btn btn-outline" id="openCreator">크리에이터</button><button class="btn btn-outline" id="reportVideo">신고</button></div>
    <div style="margin-top:20px"><label class="form-label">댓글</label><div id="commentList" class="comment-list">불러오는 중...</div>${momentSupportMarkup(item)}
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
  bindLiveSupport(item,{moment:true,onComment:async()=>{item.comments=Number(item.comments||0)+1;await loadComments(item.id);const count=$(`[data-moment-comments="${CSS.escape(item.id)}"]`);if(count)count.textContent=String(item.comments);}});
  loadComments(item.id);
}
async function loadComments(id) {
  try {
    const data = await api(`/api/videos/${encodeURIComponent(id)}/comments`);
    const list = $('#commentList'); if (!list) return;
    list.innerHTML = data.items.length ? data.items.map(c => `<article class="moment-comment" data-comment-id="${esc(c.id)}"><div class="moment-comment-author">${avatar(c.avatar_url, 'comment-avatar')}<strong>${esc(c.display_name || c.username)}${badgeMarkup(c)}</strong><span>@${esc(c.username)}</span></div><p>${esc(c.body)}</p><div class="comment-reactions"><button type="button" class="reaction-button ${c.myReaction === 'like' ? 'active' : ''}" data-comment-reaction="like" data-comment-id="${esc(c.id)}">👍 ${Number(c.likes || 0)}</button><button type="button" class="reaction-button ${c.myReaction === 'dislike' ? 'active' : ''}" data-comment-reaction="dislike" data-comment-id="${esc(c.id)}">👎 ${Number(c.dislikes || 0)}</button></div></article>`).join('') : '<p class="moderation-note">첫 댓글을 남겨보세요.</p>';
    $$('[data-comment-reaction]', list).forEach(button => button.addEventListener('click', async () => {
      if (!requireLogin('댓글에 반응하려면 Roblox 로그인하세요.')) return;
      button.disabled = true;
      try { await api(`/api/comments/${encodeURIComponent(button.dataset.commentId)}/reaction`, { method: 'POST', body: JSON.stringify({ reaction: button.dataset.commentReaction }) }); await loadComments(id); }
      catch (err) { toast(err.message, 'error'); button.disabled = false; }
    }));
  } catch (err) { const list = $('#commentList'); if (list) list.textContent = err.message; }
}
async function openMomentComments(item, openSupport=false) {
  showModal(`<div class="eyebrow">MOMENTS COMMUNITY</div><h2>댓글 <span class="moment-comment-total">${Number(item.comments || 0).toLocaleString()}</span></h2><p class="modal-sub">${esc(item.title)} · Roblox 계정 닉네임으로 표시됩니다.</p><div id="momentCommentList" class="comment-list moment-comment-sheet-list">댓글을 불러오는 중...</div>${momentSupportMarkup(item)}<form id="momentCommentForm" class="moment-comment-form"><input class="field" name="body" maxlength="500" placeholder="댓글을 남겨보세요..." required><button class="btn btn-primary" type="submit">등록</button></form>`);
  $('.modal')?.classList.add('moment-comments-modal');
  const render = async () => {
    const list = $('#momentCommentList');
    if (!list) return;
    try {
      const data = await api(`/api/videos/${encodeURIComponent(item.id)}/comments`, { cache: 'no-store' });
      item.comments = data.items.length;
      const total = $('.moment-comment-total'); if (total) total.textContent = String(item.comments);
      const count = $(`[data-moment-comments="${CSS.escape(item.id)}"]`); if (count) count.textContent = item.comments.toLocaleString();
      list.innerHTML = data.items.length ? data.items.map(c => `<article class="moment-comment" data-comment-id="${esc(c.id)}"><div class="moment-comment-author">${avatar(c.avatar_url, 'comment-avatar')}<strong>${esc(c.display_name || c.username || 'Roblox 사용자')}${badgeMarkup(c)}</strong><span>@${esc(c.username || '')}</span></div><p>${esc(c.body)}</p><div class="comment-reactions"><button type="button" class="reaction-button ${c.myReaction === 'like' ? 'active' : ''}" data-comment-reaction="like" data-comment-id="${esc(c.id)}">👍 ${Number(c.likes || 0)}</button><button type="button" class="reaction-button ${c.myReaction === 'dislike' ? 'active' : ''}" data-comment-reaction="dislike" data-comment-id="${esc(c.id)}">👎 ${Number(c.dislikes || 0)}</button></div></article>`).join('') : '<p class="moderation-note">첫 댓글을 남겨보세요.</p>';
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
  bindLiveSupport(item,{moment:true,open:openSupport,onComment:render});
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
  } else if (action === 'support') {
    if(state.user&&String(item.creator.userId)===String(state.user.userId))return;
    await openMomentComments(item,true);
  } else if (action === 'follow') {
    button.disabled = true;
    try {
      const result = await toggleCreatorFollow(item.creator.userId);
      if (result) {
        item.isFollowingCreator = Boolean(result.following);
        button.classList.toggle('active', item.isFollowingCreator);
        button.querySelector('.moment-action-icon').textContent = item.isFollowingCreator ? '✓' : '＋';
        const label = button.querySelector('small'); if (label) label.textContent = 'Roblox 팔로우 ↗';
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
      openSiteBroadcastStudio({ ...active.live, maxViewers: state.maxLiveViewers || 3 });
      return;
    }
  } catch (err) {
    toast(err.message, 'error');
    return;
  }

  let eligibility;
  try { eligibility = await api('/api/me/live-eligibility'); }
  catch (err) {
    showModal(`<div class="eyebrow">LIVE ELIGIBILITY</div><h2>방송 자격을 확인할 수 없어요</h2><p class="modal-sub">${esc(err.message)} Roblox 계정의 팔로워 수 확인을 마친 뒤 다시 시도해 주세요.</p><div class="modal-actions"><button class="btn btn-primary" id="retryLiveEligibility">다시 확인</button><button class="btn btn-outline" id="closeEligibility">닫기</button></div>`);
    $('#retryLiveEligibility').addEventListener('click', () => { closeModal(); showStudio(); });
    $('#closeEligibility').addEventListener('click', closeModal);
    return;
  }

  if (!eligibility.eligible) {
    const current = Number(eligibility.followersCount || 0);
    const required = Number(eligibility.requiredFollowers || state.minLiveFollowers);
    const needed = Math.max(0, required - current);
    showModal(`<div class="eyebrow">LIVE ELIGIBILITY</div><h2>아직 방송을 시작할 수 없어요</h2><p class="modal-sub">LANTERN 라이브는 Roblox 팔로워 ${required.toLocaleString()}명 이상인 크리에이터만 이용할 수 있습니다.</p><div class="stream-details"><div class="eyebrow">CURRENT ROBLOX FOLLOWERS</div><h2>${current.toLocaleString()} / ${required.toLocaleString()}</h2><p class="moderation-note">방송 자격까지 ${needed.toLocaleString()}명이 더 필요합니다.</p></div><div class="modal-actions"><a class="btn btn-primary" href="${profileLink(state.user.userId)}" target="_blank" rel="noreferrer">내 Roblox 프로필</a><button class="btn btn-outline" id="closeEligibility">닫기</button></div>`);
    $('#closeEligibility').addEventListener('click', closeModal);
    return;
  }

  showModal(`<div class="eyebrow">LANTERN BROWSER LIVE</div><h2>라이브 방송 시작</h2>
    <p class="modal-sub">OBS의 WHIP 서비스에 서버 URL과 Bearer Token을 입력해 방송하세요. 이전 가상 카메라와 화면 공유도 사용할 수 있습니다.</p>
    <div class="moderation-note">방송 자격 확인 완료 · Roblox 팔로워 ${Number(eligibility.followersCount).toLocaleString()}명 / ${Number(eligibility.requiredFollowers).toLocaleString()}명 이상</div>
    <form id="liveForm"><label class="form-label" for="liveTitle">방송 제목</label><input class="field" id="liveTitle" name="title" maxlength="100" placeholder="오늘은 어떤 플레이를 할까요?" required>
    <label class="form-label" for="liveDescription">방송 소개 (선택)</label><textarea class="field" id="liveDescription" name="description" maxlength="700" placeholder="방송 내용을 소개해 주세요."></textarea>
    <div class="stream-details"><strong>송출 방식: OBS WHIP / OBS 가상 카메라 / 웹 화면 공유</strong><p class="moderation-note">OBS WHIP 방식에서는 OBS 장면과 오디오를 함께 송출합니다. 브라우저 방송 스튜디오 탭은 방송이 진행되는 동안 열어 두세요.</p><p class="moderation-note">기본 동시 시청 한도는 ${Number(state.maxLiveViewers || 3)}명입니다. 영상은 방송자 PC에서 WebRTC로 각 시청자에게 직접 전송됩니다.</p></div>
    <div class="modal-actions"><button class="btn btn-primary" type="submit">방송 방 만들기</button><button class="btn btn-outline" type="button" id="cancelStudio">취소</button></div></form>`);
  $('#cancelStudio').addEventListener('click', closeModal);
  $('#liveForm').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('button[type="submit"]');
    if (submit) submit.disabled = true;
    const data = Object.fromEntries(new FormData(form));
    try {
      const result = await api('/api/live', { method: 'POST', body: JSON.stringify(data) });
      await loadLives();
      openSiteBroadcastStudio({ ...result, maxViewers: result.maxViewers || state.maxLiveViewers || 3 });
    } catch (err) {
      toast(err.message, 'error');
      if (submit) submit.disabled = false;
    }
  });
}

async function showMyVideos(){
  if(!requireLogin('내 영상 목록을 확인하려면 로그인하세요.'))return;
  try{const data=await api('/api/me/videos',{cache:'no-store'});showModal(`<div class="eyebrow">CREATOR STUDIO</div><h2>내 동영상</h2><p class="modal-sub">저장된 영상과 공개 상태를 확인할 수 있습니다. 공개 완료 영상은 홈과 채널에서 확인할 수 있습니다. 이전에 비공개 처리된 영상은 그대로 비공개입니다.</p><div class="following-list">${data.items.length?data.items.map(v=>`<article class="following-item"><div><strong>${esc(v.title)}</strong><p class="moderation-note">${v.ageRestriction!==0?'비공개':v.status==='approved'?'공개':v.status==='pending'?'저장 완료 · 심사 대기':v.status==='rejected'?'심사 거절':esc(v.status)} · ${(Number(v.sizeBytes||0)/1048576).toFixed(1)} MB</p>${v.ageRestriction===0&&['pending','approved'].includes(v.status)?`<video controls playsinline preload="none" class="video-player" src="/media/${encodeURIComponent(v.id)}"></video>`:''}</div></article>`).join(''):'<div class="empty-state">저장된 영상이 없습니다.</div>'}</div><button class="btn btn-primary" id="newUploadFromList">새 영상 업로드</button>`);$('#newUploadFromList').addEventListener('click',showUpload);}catch(err){toast(err.message,'error');}
}
function showUpload() {
  if (!requireLogin('영상을 업로드하려면 Roblox 로그인하세요.')) return;
  const maxMb = Math.round(state.maxUploadBytes / 1024 / 1024);
  showModal(`<div class="eyebrow">LANTERN CREATOR STUDIO</div><h2>영상 업로드 & 편집</h2>
    <p class="modal-sub">게임, 음악, 일상 등 기기에 저장된 영상 파일을 올릴 수 있어요. 업로드 전 브라우저에서 자르기와 화면 비율, 속도, 음소거, 텍스트를 편집할 수 있습니다.</p>
    <form id="uploadForm" class="upload-editor-form">
      <label class="form-label">영상 제목</label><input class="field" name="title" maxlength="100" required placeholder="영상 제목을 입력하세요.">
      <label class="form-label">설명</label><textarea class="field" name="description" maxlength="700" placeholder="이 순간을 소개해 주세요."></textarea>
      <label class="form-label">동영상 유형</label><select class="field" name="video_kind" id="videoKind"><option value="normal">일반 영상 · 최대 1시간</option><option value="short">숏폼 · 최대 5분</option><option value="music">음악 롱폼 · 최대 1시간</option></select><label class="editor-check hidden" id="musicOnlyLabel"><input type="checkbox" name="music_only" value="yes" id="musicOnly"> 음악 전용 영상이며 게시 권한이 있습니다.</label>
      <label class="form-label">영상 출처</label>
      <select class="field" name="source" id="uploadSource"><option value="pc_recording">PC 녹화 영상</option><option value="roblox_capture">Roblox 촬영</option><option value="other">다른 영상 프로그램</option></select>
      <label class="form-label">동영상 파일 · 최대 ${maxMb} MB · 유형별 재생 시간 제한 적용</label>
      <div class="dropzone upload-dropzone"><input class="upload-file-input" type="file" id="uploadFile" name="video" accept=".mp4,.m4v,.webm,.mov,video/mp4,video/webm,video/quicktime"><label class="upload-file-button" for="uploadFile">내 기기에서 파일 선택</label><strong>MP4 · M4V · WebM · MOV</strong><span>컴퓨터 또는 휴대폰에 저장된 동영상 파일을 선택하세요. 유형별 재생 시간 제한 적용.</span></div>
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
      <p class="moderation-note">전체 이용가 영상은 파일 검사 및 영구 저장 후 바로 공개됩니다. 목표 처리 시간은 전송 완료 후 30초이며 처리 시간은 파일 크기와 저장소 상태에 따라 달라집니다. 콘텐츠 안전성을 자동 심사하는 기능은 제공하지 않으며 신고된 영상은 운영자가 비공개 처리할 수 있습니다.</p>
      <label class="editor-check"><input type="checkbox" name="content_declaration" value="yes" required> 게시할 권리가 있으며, 모든 이용자가 시청하기에 적합하며 타인의 개인정보 및 불법·유해 콘텐츠를 포함하지 않음을 확인합니다.</label><div class="modal-actions"><button class="btn btn-primary" id="submitUpload" type="submit">영상 업로드</button><button class="btn btn-outline" type="button" id="cancelUpload">취소</button></div>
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
  const videoLimits = {normal:3600,short:300,music:3600};
  const kindInput=$('#videoKind');
  const updateKind=()=>{const music=kindInput.value==='music';$('#musicOnlyLabel').classList.toggle('hidden',!music);$('#musicOnly').required=music;if(!music)$('#musicOnly').checked=false;};
  kindInput.addEventListener('change',updateKind);updateKind();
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
    $('#fileInfo').textContent = `${originalFile.name} · ${(originalFile.size / 1024 / 1024).toFixed(1)} MB · 유형별 재생 시간 제한 적용`;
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
    durationTooLong = false;
    $('#submitUpload').disabled = durationTooLong;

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
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!originalFile) return toast('먼저 기기에서 업로드할 동영상 파일을 선택하세요.', 'error');
    if(!editedBlob && editorDuration>videoLimits[kindInput.value]) return toast('영상 길이 제한: 일반·음악 1시간 / 숏폼 5분','error');

    const formData = new FormData(form);
    if (editedBlob) formData.set('video', editedBlob, 'lantern-edited.webm');
    const submitButton = $('#submitUpload');
    submitButton.disabled = true; submitButton.textContent = '업로드 중...';
    $('#uploadProgressWrap').classList.remove('hidden');
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/videos');
    xhr.withCredentials = true;
    try {
      const fresh=await api('/api/bootstrap',{cache:'no-store'});
      if(!fresh.user)throw new Error('Roblox 로그인 정보가 만료되었습니다. 다시 로그인해 주세요.');
      state.csrf=fresh.csrfToken;
      xhr.setRequestHeader('x-csrf-token',state.csrf);
    } catch(err) {
      submitButton.disabled=false;submitButton.textContent='영상 업로드';
      $('#uploadProgressText').textContent=err.message;toast(err.message,'error');return;
    }
    xhr.timeout=240000;
    xhr.upload.onload=()=>{const el=$('#uploadProgressText');if(el)el.textContent='전송 완료 · 파일 검사 및 영구 저장 중 (30초 내 목표)…';};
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
      if (xhr.status < 200 || xhr.status >= 300) return uploadFailed(result.error || '업로드 실패');
      closeModal();
      toast(result.message || '서버에 영상이 접수되었습니다.');
      void loadVideos();
      void showMyVideos();
    };
    const uploadFailed = message => { submitButton.disabled = false; submitButton.textContent = '영상 업로드'; const el=$('#uploadProgressText');if(el)el.textContent=String(message).slice(0,350); toast(String(message).slice(0,350), 'error'); };
    xhr.onerror = () => uploadFailed('네트워크 오류로 업로드하지 못했어요. 파일을 다시 선택할 필요 없이 재시도하세요.');
    xhr.onabort = () => uploadFailed('업로드가 취소되었습니다.');
    xhr.ontimeout = () => uploadFailed('서버 응답 시간이 초과되었습니다.');
    xhr.send(formData);
  });
}
async function openAdminPanel() {
  if (!state.isAdmin) return toast('관리자 권한이 필요합니다.', 'error');
  try {
    const [data, support, reports]=await Promise.all([api('/api/admin/pending'),api('/api/admin/support-requests'),api('/api/admin/video-reports')]);
    showModal(`<div class="eyebrow">ADMIN CENTER</div><h2>운영자 센터</h2><section><h3>기존 검토 대기 영상</h3><p class="modal-sub">검토 대기 영상입니다. 검증된 심사 시스템이 연동되기 전 전체 공개는 차단됩니다.</p><div id="pendingList">${data.items.length ? data.items.map(v => `<article style="padding:13px 0;border-bottom:1px solid var(--line)"><strong>${esc(v.title)}</strong><p class="moderation-note">@${esc(v.username)} · ${esc(v.created_at)}</p><div class="modal-actions"><button class="btn btn-outline" data-review="reject" data-id="${esc(v.id)}">거절</button></div></article>`).join('') : '<div class="empty-state">검토 대기 영상이 없습니다.</div>'}</div></section><section style="margin-top:24px"><h3>영상 신고</h3><div id="videoReports">${reports.items.length?reports.items.map(r=>`<article style="padding:13px 0;border-bottom:1px solid var(--line)"><strong>${esc(r.title)} · ${esc(r.reason)}</strong><p>${esc(r.details)}</p><a class="text-btn" href="/media/${encodeURIComponent(r.videoId)}" target="_blank" rel="noopener">영상 확인</a><div class="modal-actions"><button class="btn btn-outline" data-report-action="hide" data-report-id="${esc(r.id)}">영상 비공개</button><button class="btn btn-outline" data-report-action="dismiss" data-report-id="${esc(r.id)}">신고 닫기</button></div></article>`).join(''):'<div class="empty-state">접수된 영상 신고가 없습니다.</div>'}</div></section><section style="margin-top:24px"><h3>문의 및 개인정보 요청</h3><p class="modal-sub">이용자가 /support에서 제출한 요청입니다. 연락처는 회신 목적으로만 사용하세요.</p><div id="supportRequestList">${support.items.length ? support.items.map(item => `<article style="padding:13px 0;border-bottom:1px solid var(--line)"><strong>${esc(item.category)} · ${esc(item.status)}</strong><p class="moderation-note">${esc(item.createdAt)} · ${esc(item.email || '회신 이메일 없음')} · ${esc(item.userId || '비로그인')}</p><p>${esc(item.message)}</p>${item.status === 'open' ? `<button class="btn btn-outline" data-close-support="${esc(item.id)}">처리 완료</button>` : ''}</article>`).join('') : '<div class="empty-state">접수된 문의가 없습니다.</div>'}</div></section>`);
    $('[data-review]').forEach(button => button.addEventListener('click', async () => {
      try { await api(`/api/admin/videos/${encodeURIComponent(button.dataset.id)}/${button.dataset.review}`, { method: 'POST', body: '{}' }); button.closest('article').remove(); toast('영상이 거절되었습니다.'); if (!$('#pendingList article')) $('#pendingList').innerHTML = '<div class="empty-state">검토 대기 영상이 없습니다.</div>'; loadVideos(); }
      catch (err) { toast(err.message, 'error'); }
    }));
    $$('[data-report-action]').forEach(button=>button.addEventListener('click',async()=>{
      try{await api(`/api/admin/video-reports/${encodeURIComponent(button.dataset.reportId)}/${button.dataset.reportAction}`,{method:'POST',body:'{}'});button.closest('article').remove();toast('신고 처리 완료');void loadVideos();}catch(err){toast(err.message,'error');}
    }));
    $$('[data-close-support]').forEach(button => button.addEventListener('click', async () => {
      try { await api(`/api/admin/support-requests/${encodeURIComponent(button.dataset.closeSupport)}/close`, { method: 'POST', body: '{}' }); button.closest('article').querySelector('strong').textContent += ' · 완료'; button.remove(); toast('문의 상태를 완료로 변경했습니다.'); }
      catch (err) { toast(err.message, 'error'); }
    }));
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
  if (window.matchMedia('(max-width: 800px)').matches) $('#searchPanel').classList.remove('search-open');
  try {
    const data = await api(`/api/creators?q=${encodeURIComponent(q)}`);
    const creators = data.items || [];
    $('#searchCreatorGrid').innerHTML = creators.length ? creators.map(c => `<article class="creator-card"><div class="creator-top">${avatar(c.avatarUrl)}<div><div class="creator-name">${esc(c.displayName)}${badgeMarkup(c)}</div><div class="creator-handle">@${esc(c.username)}</div></div></div><div class="creator-stats"><span><strong>${c.followersCount == null ? '—' : Number(c.followersCount).toLocaleString()}</strong> Roblox followers</span></div><button class="btn btn-outline" data-profile="${esc(c.userId)}">채널 보기</button>${state.user && String(state.user.userId) !== String(c.userId) ? `<button class="btn btn-primary" data-follow-creator="${esc(c.userId)}">${'Roblox 팔로우 ↗'}</button>` : ''}<a class="text-btn" href="${profileLink(c.userId)}" target="_blank" rel="noreferrer">Roblox 프로필 ↗</a></article>`).join('') : '<div class="empty-state">일치하는 크리에이터가 없습니다.</div>';
    bindCreatorFollowButtons($('#searchCreatorGrid'));
  } catch (err) { $('#searchCreatorGrid').innerHTML = `<div class="empty-state">크리에이터 검색에 실패했어요: ${esc(err.message)}</div>`; }
}

async function init() {
  try {
    const data = await api('/api/bootstrap');
    state.user = data.user; state.csrf = data.csrfToken; state.robloxConfigured = data.robloxConfigured; state.persistentStorageConfigured = Boolean(data.persistentStorageConfigured); state.minLiveFollowers = Number(data.minLiveFollowers) || 100; state.robloxRedirectUri = data.robloxRedirectUri || ''; state.placeId = data.robloxPlaceId; state.isAdmin = data.isAdmin; state.maxLiveViewers = Number(data.maxLiveViewers) || 3; state.maxUploadBytes = Number(data.maxUploadBytes) || state.maxUploadBytes; state.maxVideoDurationSeconds = data.maxVideoDurationSeconds;
  } catch (err) { toast(err.message, 'error'); }
  updateHeader();
  const storageWarning = $('#momentStorageWarning');
  if (storageWarning) storageWarning.classList.toggle('hidden', state.persistentStorageConfigured);
  await Promise.all([loadVideos(),loadLives()]);
  window.setInterval(()=>{if(!document.hidden&&state.page==='home'&&$('#modalBackdrop')?.classList.contains('hidden'))void loadVideos();},15000);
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
  $('#menuToggle')?.addEventListener('click', () => { const active=document.body.classList.toggle('sidebar-collapsed'); $('#menuToggle').setAttribute('aria-expanded',String(active)); });
  $('#browseVideos')?.addEventListener('click', () => {
    state.category='all'; $$('[data-category]').forEach(el=>el.classList.toggle('active',el.dataset.category==='all'));
    renderHomeFeed(); $('#homeMomentGrid')?.scrollIntoView({behavior:'smooth',block:'start'});
  });
  $$('[data-category]').forEach(button => button.addEventListener('click', () => {
    $$('[data-category]').forEach(item => item.classList.toggle('active', item === button));
    state.category=button.dataset.category;
    renderHomeFeed(); setPage('home');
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
      if(window.matchMedia('(max-width: 800px)').matches){document.body.classList.remove('sidebar-collapsed');$('#menuToggle')?.setAttribute('aria-expanded','false');}
      if (name === 'studio') showStudio();
      if (name === 'create-menu') showCreateMenu();
      if (name === 'upload') showUpload();
      if (name === 'my-videos') showMyVideos();
      if (name === 'channel') openChannel();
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

