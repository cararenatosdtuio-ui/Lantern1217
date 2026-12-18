'use strict';
(() => {
  let csrfToken = '';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const api = async (url, options = {}) => {
    const headers = {...(options.headers || {})};
    if (options.body) headers['Content-Type'] = 'application/json';
    if (['POST','PUT','PATCH','DELETE'].includes((options.method || 'GET').toUpperCase())) headers['x-csrf-token'] = (typeof state !== 'undefined' && state.csrf) || csrfToken;
    const response = await fetch(url, {credentials:'same-origin', ...options, headers});
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || '요청에 실패했습니다.');
    return data;
  };
  async function loadBanners() {
    const root = document.querySelector('#creatorBannerGrid');
    if (!root) return;
    try {
      const data = await api('/api/banners');
      root.innerHTML = data.items.length ? data.items.map(item => `
        <article class="creator-banner-card">
          <div class="creator-banner-rank">TOP ${item.rank} · LANTERN CREATOR</div>
          <div class="creator-banner-head"><img class="avatar" src="${esc(item.creator.avatarUrl || '')}" alt=""><div><div class="creator-banner-title">${esc(item.title)}</div><div class="creator-handle">@${esc(item.creator.username)}</div></div></div>
          <div class="creator-banner-desc">${esc(item.description || '')}</div>
          <div class="creator-banner-meta"><span>팔로워</span><strong>${Number(item.followersCount).toLocaleString()}</strong></div>
          <button class="btn btn-outline" data-feature-profile="${esc(item.creator.userId)}">채널 방문</button>
        </article>`).join('') : '<div class="empty-state">아직 등록된 크리에이터 배너가 없습니다.</div>';
    } catch (error) { root.innerHTML = '<div class="empty-state">배너를 불러오지 못했습니다.</div>'; }
  }
  async function openSettings() {
    if(typeof requireLogin==='function' && !requireLogin('후원 설정은 Roblox 로그인이 필요합니다.'))return;
    const root = document.querySelector('#modalContent');
    if (!root || typeof showModal !== 'function') return;
    showModal(`
      <h2>후원 게임 패스 설정</h2><p class="modal-sub">후원 게임 패스를 연결하면 시청자가 라이브 채팅과 Moments 댓글 아래의 후원 버튼으로 구매 화면을 열 수 있습니다.</p>
      <form id="creatorSettingsForm">
        <label class="form-label">배너 제목</label><input class="field" name="bannerTitle" maxlength="60" placeholder="예: 공식 크리에이터 · 매일 영상 업로드">
        <label class="form-label">배너 소개</label><textarea class="field" name="bannerDescription" maxlength="160" rows="3" placeholder="배너에 표시할 짧은 소개"></textarea>
        <label class="form-label">Roblox 게임 패스 ID</label><input class="field" name="robloxGamepassId" inputmode="numeric" pattern="[0-9]*" placeholder="게임 패스 URL의 숫자 ID">
        <p class="moderation-note">게임 패스 가격은 Roblox에서 직접 설정하세요. 구매는 Roblox에서 처리되며 LANTERN은 구매 완료 여부나 Robux 수령액을 직접 검증하지 않습니다. 게임 패스 소유권과 판매 설정을 먼저 확인하세요.</p>
        <div class="modal-actions"><button class="btn btn-primary" type="submit">설정 저장</button><button class="btn btn-outline" type="button" id="closeFeatureModal">닫기</button></div>
      </form>`);
    try { const settings=await api('/api/me/creator-settings'); const form=document.querySelector('#creatorSettingsForm'); if(form) for(const k of ['bannerTitle','bannerDescription','robloxGamepassId']) form.elements[k].value=settings[k]||''; } catch(error){alert(error.message);}
    document.querySelector('#closeFeatureModal')?.addEventListener('click', () => document.querySelector('#modalClose')?.click());
    document.querySelector('#creatorSettingsForm')?.addEventListener('submit', async event => {
      event.preventDefault();
      const form = Object.fromEntries(new FormData(event.currentTarget));
      try { await api('/api/me/creator-settings', {method:'POST', body:JSON.stringify(form)}); document.querySelector('#modalClose')?.click(); await loadBanners(); alert('크리에이터 설정을 저장했습니다.'); }
      catch(error) { alert(error.message); }
    });
  }
  document.addEventListener('click', event => {
    const settings = event.target.closest('[data-feature-action="banner-settings"]');
    if (settings) { event.preventDefault(); openSettings(); return; }
    const profile = event.target.closest('[data-feature-profile]');
    if (profile) { document.querySelector('[data-profile="' + CSS.escape(profile.dataset.featureProfile) + '"]')?.click(); return; }
  });
  document.addEventListener('DOMContentLoaded', async () => {
    try { const boot = await api('/api/bootstrap'); csrfToken = boot.csrfToken || ''; } catch {}
    await loadBanners();
  });
  window.LanternFeatures = {loadBanners, openSettings};
})();
