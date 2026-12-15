/* LOGWEAVER Studio — local-first TRPG logbook editor */
(() => {
  'use strict';

  const PRESETS = [
    {id:'coco', name:'코코포리아 다크', desc:'검은 배경 · 정사각 아이콘 · 얇은 구분선', paper:'#242426', surface:'#2c2c30', ink:'#eeeeee', muted:'#a5a5aa', accent:'#e5a9bc', line:'#414145', font:'serif', layout:'classic'},
    {id:'classic', name:'클래식 북', desc:'크림빛 종이와 차분한 명조체', paper:'#f4eee6', surface:'#fffaf3', ink:'#403338', muted:'#8b777b', accent:'#a37486', line:'#dfcece', font:'serif', layout:'classic'},
    {id:'night', name:'다크 아카이브', desc:'짙은 자주빛과 고전 기록물', paper:'#25222d', surface:'#302b38', ink:'#eee4ef', muted:'#b5a5b8', accent:'#d2a1c0', line:'#49404f', font:'serif', layout:'classic'},
    {id:'modern', name:'모던 로그', desc:'글 읽기에 집중하는 간결한 편집', paper:'#f1f3f7', surface:'#ffffff', ink:'#273241', muted:'#758092', accent:'#6386ac', line:'#d9dfe7', font:'sans', layout:'minimal'},
    {id:'fantasy', name:'판타지 연대기', desc:'오래된 양피지와 황금 장식', paper:'#e9deca', surface:'#f7edda', ink:'#4f4030', muted:'#8e7c64', accent:'#a47c42', line:'#ccba9a', font:'serif', layout:'classic'},
    {id:'rose', name:'로즈 가든', desc:'로맨틱한 장미빛 편지지', paper:'#f7e9ee', surface:'#fff7f9', ink:'#523a45', muted:'#a28794', accent:'#b16d8d', line:'#ead1dc', font:'serif', layout:'bubble'},
    {id:'forest', name:'포레스트', desc:'따뜻한 녹색의 탐험 기록', paper:'#e9eee4', surface:'#f8faf4', ink:'#354235', muted:'#728072', accent:'#6e8e74', line:'#cdd8cb', font:'serif', layout:'classic'}
  ];
  const CHANNEL_PALETTES = {
    coco:{main:'#3b333b',chat:'#34343a',info:'#313840',other:'#3c3833'},
    classic:{main:'#f3dce1',chat:'#e5e1e3',info:'#e0e5ef',other:'#ede7d8'},
    night:{main:'#493544',chat:'#35313d',info:'#303e53',other:'#484131'},
    modern:{main:'#e2ebf7',chat:'#e7e9ed',info:'#e1f0ed',other:'#f0e7dd'},
    fantasy:{main:'#f2e3c6',chat:'#ded7c9',info:'#d9e2d4',other:'#e8d7bd'},
    rose:{main:'#f6dce7',chat:'#ede6e9',info:'#e8dff5',other:'#f5e6d6'},
    forest:{main:'#dcebdc',chat:'#e2e5dd',info:'#dce7ee',other:'#f1e7d4'}
  };
  const ROLE_NAMES = {main:'메인',chat:'사담',info:'정보',other:'기타'};
  const ROLE_COLORS = ['main','chat','info','other'];
  const FONTS = {
    serif:'Georgia, "Noto Serif KR", "Batang", serif',
    sans:'"Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif',
    rounded:'"Arial Rounded MT Bold", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif'
  };
  const MAX_PREVIEW = 100;
  let previewPage=0, searchTimer=0, renderFrame=0, revision=0;
  let lastCover='',lastPreface='',lastRows='',lastEnd='',coverOwner=null,coverSource='',coverUrl='';
  const byId = id => document.getElementById(id);
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const safeColor = (value, fallback) => /^#[0-9a-f]{6}$/i.test(String(value || '')) ? value : fallback;
  const validImage = value => /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(String(value || ''));
  const isPrivateChannel = name => /HO\s*[0-9IVX]+|비밀|사담|secret|private|귓속말|스포|핸드아웃/i.test(String(name));
  const themeById = id => PRESETS.find(t => t.id === id) || PRESETS[0];
  const number = value => Number(value || 0).toLocaleString('ko-KR');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function freshProject() {
    return {
      schema:3, title:'새 로그북', subtitle:'우리의 이야기를 기록하다', author:'',
      preface:'', postface:'', coverImage:'',
      preset:'coco', paper:PRESETS[0].paper, accent:PRESETS[0].accent, 
      ink:PRESETS[0].ink, muted:PRESETS[0].muted, surface:PRESETS[0].surface, line:PRESETS[0].line,
      font:'serif', layout:'classic', avatar:46, spacing:19,
      showTime:true, showChannel:false, hideEmpty:true, crops:{}, cropSettings:{},
      messages:[], images:[], standings:{}, includedChannels:[], channelStyles:{}, channelRoles:{}, chapters:{}, coverObjects:[]
    };
  }

  let project = freshProject(), studio;
  let currentPanel = 'templates', previewChannel = '*', previewLimit = MAX_PREVIEW;
  let selectedMessageId = null, selectedCoverId = null, showCover = true;
  let importBusy = false;
  let saveTimer = null, toastTimer = null, dbHandle = null, saveBusy = false;
  let activeAvatarId = -1, activeAvatarName = '', viewerUseStanding = false, viewerReturnFocus = null;

  function toast(message) {
    const el = byId('toast');
    el.textContent = message;
    el.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('visible'), 3500);
  }

  function switchPanel(panel) {
    currentPanel = panel;
    document.querySelectorAll('[data-panel]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.panel === panel);
    });
    document.querySelectorAll('.side-panel').forEach(el => {
      el.classList.toggle('active', el.id === 'panel-' + panel);
    });
    if (panel === 'cleanup') renderHidden();
    if (panel === 'images') studio?.renderAssets();
    if (panel === 'publish') updateStats();
  }

  function renderPresets() {
    byId('presetGrid').innerHTML = PRESETS.map(t =>
      '<button class="preset-card ' + (project.preset === t.id ? 'active' : '') + '" data-preset="' + t.id + '">' +
      '<span class="preset-art" style="background:' + t.paper + ';color:' + t.ink + '">' +
      '<i style="background:' + t.accent + '"></i><em>Chapter 01</em><i style="background:' + t.line + '"></i></span>' +
      '<span><span class="preset-name">' + esc(t.name) + (project.preset === t.id ? ' ✓' : '') +
      '</span><br><span class="preset-desc">' + esc(t.desc) + '</span></span></button>'
    ).join('');
    byId('presetGrid').querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
    });
  }

  function applyPreset(id) {
    const t = themeById(id);
    Object.assign(project, {
      preset:t.id, paper:t.paper, accent:t.accent, ink:t.ink,
      muted:t.muted, surface:t.surface, line:t.line, font:t.font, layout:t.layout,
      avatar:46, spacing:19
    });
    if(t.id==='coco')project.showTime=true;
    project.channelStyles = {};
    channels().forEach(ch => {
      const role = channelRole(ch.name);
      project.channelStyles[ch.name] = {mode:'normal',color:CHANNEL_PALETTES[t.id][role]};
    });
    syncDesignInputs();
    renderPresets();
    renderChannels();
    renderBook();
    markChanged();
    toast(t.name + ' 디자인과 채팅 색상 팔레트를 적용했습니다.');
  }

  function cssVars() {
    return [
      '--paper:' + safeColor(project.paper, '#f4eee6'),
      '--surface:' + safeColor(project.surface, '#fffaf2'),
      '--ink:' + safeColor(project.ink, '#403338'),
      '--muted:' + safeColor(project.muted, '#88777b'),
      '--accent:' + safeColor(project.accent, '#a37486'),
      '--line:' + safeColor(project.line, '#ddd0ce'),
      '--font:' + (FONTS[project.font] || FONTS.serif),
      '--avatar:' + clamp(Number(project.avatar) || 46, 28, 78) + 'px',
      '--spacing:' + clamp(Number(project.spacing) || 19, 7, 32) + 'px'
    ].join(';');
  }

  function syncDesignInputs() {
    byId('fontSelect').value = project.font;
    byId('layoutSelect').value = project.layout;
    byId('accentInput').value = safeColor(project.accent, '#a37486');
    byId('paperInput').value = safeColor(project.paper, '#f4eee6');
    byId('accentValue').textContent = project.accent;
    byId('paperValue').textContent = project.paper;
    byId('avatarInput').value = project.avatar;
    byId('spacingInput').value = project.spacing;
    byId('avatarValue').textContent = project.avatar + 'px';
    byId('spacingValue').textContent = project.spacing + 'px';
    byId('timeToggle').checked = !!project.showTime;
    byId('channelToggle').checked = !!project.showChannel;
  }

  function syncProjectInputs() {
    byId('titleInput').value = project.title;
    byId('subtitleInput').value = project.subtitle;
    byId('authorInput').value = project.author;
    byId('prefaceInput').value = project.preface;
    byId('postfaceInput').value = project.postface;
    byId('topProjectName').textContent = project.title || '제목 없음';
    renderCoverObjectEditor();
  }

  function channels() {
    const counts = new Map();
    project.messages.forEach(m => counts.set(m.channel, (counts.get(m.channel) || 0) + 1));
    return [...counts].map(([name, count]) => ({name, count}));
  }

  function emptyMessage(m) { return !m.system && !project.chapters[m.id] && !String(m.text ?? '').trim(); }
  function autoHidden(m) { return project.hideEmpty && emptyMessage(m); }
  function includedMessageList() {
    const allowed = new Set(project.includedChannels);
    return project.messages.filter(m => allowed.has(m.channel) && !m.hidden && !autoHidden(m));
  }

  function previewMessageList() {
    const q = byId('searchInput').value.trim().toLowerCase();
    return includedMessageList().filter(m =>
      (previewChannel === '*' || m.channel === previewChannel) &&
      (!q || (m.speaker + ' ' + m.text).toLowerCase().includes(q))
    );
  }

  function guessChannelRole(name) {
    const n=String(name||'').toLowerCase();
    if (/사담|잡담|ooc|out.of.character|雑談|수다|플톡|pl톡|chat/i.test(n)) return 'chat';
    if (/정보|안내|공지|system|시스템|주사위|다이스|dice|자료|핸드아웃|handout/i.test(n)) return 'info';
    if (/메인|main|본편|본채팅|롤플|rp|ロール|메인탭/i.test(n)) return 'main';
    if (isPrivateChannel(n)) return 'chat';
    return 'other';
  }
  function channelRole(name) {
    return (project.channelRoles && project.channelRoles[name]) || guessChannelRole(name);
  }
  function channelStyle(name) {
    const custom = project.channelStyles && project.channelStyles[name];
    const role = channelRole(name);
    const palette = CHANNEL_PALETTES[project.preset] || CHANNEL_PALETTES.classic;
    return custom || {mode:'normal',color:palette[role] || palette.other};
  }
  function setChannelColor(name,color) {
    project.channelStyles[name] = {mode:channelStyle(name).mode,color:safeColor(color,'#e2e2e2')};
    renderChannels();renderBook();markChanged();
  }
  function renderChannels() {
    const list = channels();
    const palette = CHANNEL_PALETTES[project.preset] || CHANNEL_PALETTES.classic;
    const roleOptions = ROLE_COLORS.map(role => '<option value="' + role + '">' + ROLE_NAMES[role] + '</option>').join('');
    byId('channelList').innerHTML = list.length ? list.map(ch => {
      const name = esc(ch.name), style = channelStyle(ch.name), role = channelRole(ch.name);
      const copies = list.filter(other => other.name !== ch.name).map(other =>
        '<option value="' + esc(other.name) + '">' + esc(other.name) + '</option>').join('');
      const swatches = ROLE_COLORS.map(r =>
        '<button type="button" class="channel-swatch" data-swatch-channel="' + name +
        '" data-swatch-role="' + r + '" style="background:' + palette[r] +
        '" title="' + ROLE_NAMES[r] + ' 추천 색상" aria-label="' + ROLE_NAMES[r] + ' 추천 색상"></button>').join('');
      return '<div class="channel-config">' +
        '<label class="channel-item ' + (isPrivateChannel(ch.name) ? 'secret' : '') + '">' +
        '<input type="checkbox" data-channel="' + name + '" ' +
        (project.includedChannels.includes(ch.name) ? 'checked' : '') + '>' +
        '<span class="channel-name">' + name + '</span><span class="channel-count">' +
        number(ch.count) + '</span></label>' +
        '<div class="channel-role-row"><label>탭 역할 <select data-role-channel="' + name + '">' +
        ROLE_COLORS.map(r => '<option value="' + r + '"' + (role===r?' selected':'') + '>' + ROLE_NAMES[r] + '</option>').join('') +
        '</select></label><label>배경색 <input type="color" data-color-channel="' + name +
        '" value="' + safeColor(style.color,palette[role]) + '"></label></div>' +
        '<div class="channel-swatch-row"><span>추천</span>' + swatches + '</div>' +
        '<div class="channel-copy-row"><select data-copy-source="' + name + '" aria-label="다른 탭 색상 선택">' +
        '<option value="">다른 탭 색상 가져오기…</option>' + copies + '</select></div>' +
        '<div class="channel-style-controls"><label>표시 <select data-style-channel="' + name + '">' +
        [['normal','배경색 구분'],['box','박스 + 테두리'],['line','왼쪽 색상선'],['muted','은은한 배경']].map(v =>
          '<option value="' + v[0] + '"' + (style.mode===v[0]?' selected':'') + '>' + v[1] + '</option>').join('') +
        '</select></label><button type="button" class="channel-reset" data-reset-channel="' + name + '">추천색 복원</button></div>' +
        '</div>';
    }).join('') : '<p class="help-text">로그를 불러오면 채팅 목록이 표시됩니다.</p>';
    byId('channelList').querySelectorAll('input[data-channel]').forEach(input => {
      input.addEventListener('change', () => {
        const c=input.dataset.channel;
        if(input.checked && !project.includedChannels.includes(c))project.includedChannels.push(c);
        if(!input.checked)project.includedChannels=project.includedChannels.filter(x=>x!==c);
        if(previewChannel!=='*'&&!project.includedChannels.includes(previewChannel))previewChannel='*';
        renderPreviewChannels();renderBook();markChanged();
      });
    });
    byId('channelList').querySelectorAll('[data-role-channel]').forEach(el => el.addEventListener('change', () => {
      const name=el.dataset.roleChannel;
      project.channelRoles[name]=el.value;
      project.channelStyles[name]={mode:channelStyle(name).mode,color:palette[el.value]};
      renderChannels();renderBook();markChanged();
    }));
    byId('channelList').querySelectorAll('[data-style-channel]').forEach(el => el.addEventListener('change', () => {
      const name=el.dataset.styleChannel;
      project.channelStyles[name]={mode:el.value,color:channelStyle(name).color};
      renderBook();markChanged();
    }));
    byId('channelList').querySelectorAll('[data-color-channel]').forEach(el => el.addEventListener('input', () => {
      const name=el.dataset.colorChannel;
      project.channelStyles[name]={mode:channelStyle(name).mode,color:el.value};
      scheduleBook();markChanged();
    }));
    byId('channelList').querySelectorAll('[data-swatch-channel]').forEach(el => el.addEventListener('click', () => {
      setChannelColor(el.dataset.swatchChannel,palette[el.dataset.swatchRole]);
    }));
    byId('channelList').querySelectorAll('[data-copy-source]').forEach(el => el.addEventListener('change', () => {
      if(!el.value)return;
      setChannelColor(el.dataset.copySource,channelStyle(el.value).color);
      toast('다른 탭의 배경색을 가져왔습니다.');
    }));
    byId('channelList').querySelectorAll('[data-reset-channel]').forEach(el => el.addEventListener('click', () => {
      const name=el.dataset.resetChannel;
      setChannelColor(name,palette[channelRole(name)]);
    }));
    renderPreviewChannels();
  }

    function renderPreviewChannels() {
    const sel = byId('previewChannel');
    const old = previewChannel;
    sel.innerHTML = '<option value="*">공개할 채팅 전체</option>' +
      channels().filter(c => project.includedChannels.includes(c.name))
        .map(c => '<option value="' + esc(c.name) + '">' + esc(c.name) + '</option>').join('');
    if (![...sel.options].some(o => o.value === old)) previewChannel = '*';
    sel.value = previewChannel;
  }

  function updateStats() {
    const allowed=new Set(project.includedChannels),allChannels=new Set();
    let available=0,hidden=0,empty=0;
    for(const m of project.messages){allChannels.add(m.channel);const blank=emptyMessage(m);if(blank)empty++;if(m.hidden||(project.hideEmpty&&blank))hidden++;else if(allowed.has(m.channel))available++;}
    studio?.sync({empty,channels:allChannels});
    byId('hiddenCount').textContent = number(hidden);
    byId('exportMsgCount').textContent = number(available);
    byId('exportChannelCount').textContent = number(project.includedChannels.filter(c => allChannels.has(c)).length);
    byId('messageCount').textContent = project.messages.length ?
      number(available) + '개 공개 예정 / ' + number(project.messages.length) + '개 원본' : '아직 불러온 로그가 없습니다.';
    byId('topProjectName').textContent = project.title || '제목 없음';
  }

  function coverHtml(editable) {
    const img = project.coverImage ?
      '<img class="cover-image" src="' + esc(editable ? previewCoverUrl() : project.coverImage) + '" alt="표지 배경">' : '';
    const items = (project.coverObjects || []).map(o => {
      const x = clamp(Number(o.x) || 0, 0, 100);
      const y = clamp(Number(o.y) || 0, 0, 100);
      const size = clamp(Number(o.size) || 28, 12, 110);
      const color = safeColor(o.color, project.accent);
      return '<div class="cover-object ' + (editable && selectedCoverId === o.id ? 'selected' : '') + '" ' +
        (editable ? 'data-cover-id="' + esc(o.id) + '"' : '') +
        ' style="left:' + x + '%;top:' + y + '%;font-size:' + size + 'px;color:' + color +
        ';transform:translate(-50%,-50%)">' + esc(o.text) + '</div>';
    }).join('');
    return '<div class="book-cover'+(img?' has-cover-image':'')+'">' + img + '<div class="cover-content">' +
      '<h1 class="cover-title">' + esc(project.title || '제목 없음') + '</h1>' +
      (project.subtitle ? '<p class="cover-subtitle">' + esc(project.subtitle) + '</p>' : '') +
      (project.author ? '<div class="cover-author">' + esc(project.author) + '</div>' : '') +
      '</div>' + items + '</div>';
  }

  function imageFor(msg) {
    return project.images[msg.icon] || '';
  }


  function thumbnailFor(id) { return project.crops?.[id] || project.images[id] || ''; }
  function standingFor(iconId) {
    const src = project.standings && project.standings[String(iconId)];
    return src || '';
  }

  function renderAvatarViewer() {
    if (activeAvatarId < 0) return;
    const original = project.images[activeAvatarId];
    if (!validImage(original)) return closeAvatarViewer();
    const standing = standingFor(activeAvatarId);
    if (!standing) viewerUseStanding = false;
    const source = viewerUseStanding ? standing : original;
    byId('avatarViewerTitle').textContent = activeAvatarName + ' · 캐릭터 이미지';
    byId('avatarOriginalBtn').setAttribute('aria-pressed', String(!viewerUseStanding));
    byId('avatarStandingBtn').setAttribute('aria-pressed', String(viewerUseStanding));
    byId('avatarStandingBtn').disabled = !standing;
    byId('avatarRemoveStandingBtn').disabled = !standing;
    const img = byId('avatarViewerImage');
    byId('avatarViewerResolution').textContent = '이미지 크기 확인 중…';
    byId('avatarViewerHint').textContent = '';
    img.alt = activeAvatarName + (viewerUseStanding ? ' 스탠딩 이미지' : ' 원본 아이콘');
    img.onload = () => {
      if (img.getAttribute('src') !== source) return;
      const w = img.naturalWidth, h = img.naturalHeight;
      byId('avatarViewerResolution').textContent = (viewerUseStanding ? '등록 스탠딩' : '코코포리아 원본 아이콘') +
        ' · ' + w + ' × ' + h + 'px';
      byId('avatarViewerHint').textContent = viewerUseStanding
        ? '원본 이미지의 해상도를 유지해 표시합니다. 화면 크기에 맞게 축소될 수 있습니다.'
        : Math.min(w,h) < 300
          ? '원본 해상도가 낮아 크게 보면 흐릿해질 수 있습니다. 선명한 스탠딩을 보려면 원본 이미지를 등록해 주세요.'
          : '아이콘을 원본 해상도로 읽었습니다. 이미지 자체보다 크게 확대하면 선명도가 떨어질 수 있습니다.';
    };
    img.onerror = () => {
      if (img.getAttribute('src') === source) byId('avatarViewerResolution').textContent = '이미지를 표시할 수 없습니다.';
    };
    img.src = source;
  }

  function openAvatarViewer(iconId, trigger) {
    if (!Number.isInteger(iconId) || !validImage(project.images[iconId])) return;
    activeAvatarId = iconId;
    activeAvatarName = (trigger.closest('.log-row')?.querySelector('.log-name')?.textContent || '캐릭터').trim();
    viewerUseStanding = !!standingFor(iconId);
    viewerReturnFocus = trigger;
    byId('avatarViewer').hidden = false;
    document.body.classList.add('avatar-viewer-open');
    renderAvatarViewer();
    byId('avatarViewerClose').focus();
  }

  function closeAvatarViewer() {
    if (byId('avatarViewer').hidden) return;
    byId('avatarViewer').hidden = true;
    document.body.classList.remove('avatar-viewer-open');
    byId('avatarViewerImage').removeAttribute('src');
    activeAvatarId = -1;
    if (viewerReturnFocus && viewerReturnFocus.isConnected) viewerReturnFocus.focus();
    viewerReturnFocus = null;
  }

  function wireAvatarViewer() {
    byId('avatarViewerClose').addEventListener('click', closeAvatarViewer);
    byId('avatarViewer').addEventListener('click', event => {
      if (event.target === byId('avatarViewer')) closeAvatarViewer();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !byId('avatarViewer').hidden) closeAvatarViewer();
    });
    byId('avatarOriginalBtn').addEventListener('click', () => {
      viewerUseStanding = false; renderAvatarViewer();
    });
    byId('avatarStandingBtn').addEventListener('click', () => {
      if (standingFor(activeAvatarId)) { viewerUseStanding = true; renderAvatarViewer(); }
    });
    byId('avatarRemoveStandingBtn').addEventListener('click', () => {
      if (activeAvatarId < 0 || !standingFor(activeAvatarId)) return;
      if (!confirm('이 아이콘에 연결된 스탠딩 이미지를 제거하시겠습니까?')) return;
      delete project.standings[String(activeAvatarId)]; delete project.crops[activeAvatarId]; delete project.cropSettings[activeAvatarId]; renderBook();
      viewerUseStanding = false; renderAvatarViewer(); markChanged();
      toast('등록된 스탠딩을 삭제했습니다.');
    });
    byId('standingInput').addEventListener('change', event => {
      const file = event.target.files[0];
      event.target.value = '';
      if (!file || activeAvatarId < 0) return;
      if (!/^image\/(?:png|jpeg|webp|gif)$/.test(file.type))
        return toast('PNG, JPG, WEBP, GIF 이미지만 지원합니다.');
      if (file.size > 12 * 1024 * 1024)
        return toast('스탠딩 이미지는 12MB 이하로 선택해 주세요.');
      const targetProject = project, targetIcon = activeAvatarId;
      const reader = new FileReader();
      reader.onload = () => {
        if (project !== targetProject || !validImage(reader.result)) {
          return toast('이미지를 등록할 수 없습니다. 현재 프로젝트를 확인해 주세요.');
        }
        project.standings[String(targetIcon)] = reader.result; delete project.crops[targetIcon]; delete project.cropSettings[targetIcon]; renderBook();
        if (activeAvatarId === targetIcon && !byId('avatarViewer').hidden) {
          viewerUseStanding = true; renderAvatarViewer();
        }
        markChanged();
        toast('고해상도 스탠딩을 등록했습니다. JSON 백업도 권장합니다.');
      };
      reader.onerror = () => toast('이미지 파일을 읽지 못했습니다.');
      reader.readAsDataURL(file);
    });
  }

  function displayDate(m){
    if(m.timestamp){
      const date=new Date(m.timestamp);
      if(Number.isFinite(date.getTime())){
        const pad=n=>String(n).padStart(2,'0');
        return date.getFullYear()+'/'+pad(date.getMonth()+1)+'/'+pad(date.getDate());
      }
    }
    return m.time||'';
  }
  function messageHtml(m, editable, assetClass) {
    const id = Number(m.id);
    const style = channelStyle(m.channel);
    const mode = ['normal','box','line','muted'].includes(style.mode) ? style.mode : 'normal';
    const accent = safeColor(style.color,'#dedede');
    if (m.centered) return '<div class="log-centered log-text'+(editable&&selectedMessageId===id?' is-selected':'')+'" '+(editable?'data-msg-id="'+id+'"':'')+'>'+esc(m.text)+'</div>';
    if (m.system) {
      return '<div class="log-system channel-mode-' + mode + '" style="--channel-accent:' + accent + '" ' + (editable ? 'data-msg-id="' + id + '"' : '') + '>' + esc(m.text) + '</div>';
    }
    const src = imageFor(m);
    const avatar = src ?
      '<button type="button" class="log-avatar avatar-button' + (assetClass ? ' icon-' + m.icon : '') +
      '" data-avatar-id="' + m.icon + '" aria-label="' + esc(m.speaker || '캐릭터') +
      ' 이미지 크게 보기"' + (assetClass ? '' : ' style="background-image:url(&quot;' + src + '&quot;)"') +
      '></button>' : '<span class="log-avatar">✦</span>';
    const color = safeColor(m.color, project.accent);
    const stamp=project.layout==='classic'?displayDate(m):m.time;
    const time = project.showTime && stamp ? '<span class="log-time">' + esc(stamp) + '</span>' : '';
    const channel = project.showChannel ? '<span class="log-channel">' + esc(m.channel) + '</span>' : '';
    return '<article class="log-row channel-mode-' + mode + ' ' + (editable && selectedMessageId === id ? 'is-selected' : '') +
      '" style="--speaker:' + color + ';--channel-accent:' + accent + '" ' + (editable ? 'data-editable="true" data-msg-id="' + id + '"' : '') + '>' +
      avatar + '<div class="log-main"><div class="log-header"><span class="log-name">' +
      esc(m.speaker || '시스템') + '</span>' + time + channel + '</div>' +
      '<div class="log-text">' + esc(m.text) + '</div></div></article>';
  }

  function chapterHtml(text) {
    return '<div class="book-chapter"><span class="chapter-eyebrow">✦ CHAPTER ✦</span>' +
      '<h2 class="chapter-title">' + esc(text) + '</h2><div class="chapter-line"></div></div>';
  }

  // Preview assets are small, cached Blob URLs. Original data is only used for export/viewer.
  const previewCache=new Map(),previewQueue=[];
  let previewOwner=null,activeDecodes=0;
  function dataBlob(src){
    const comma=src.indexOf(','),mime=src.slice(5,src.indexOf(';')),bin=atob(src.slice(comma+1));
    const bytes=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
    return new Blob([bytes],{type:mime});
  }
  function previewCoverUrl(){
    if(coverOwner!==project||coverSource!==project.coverImage){
      if(coverUrl)URL.revokeObjectURL(coverUrl);
      coverOwner=project;coverSource=project.coverImage;coverUrl='';
      if(coverSource)try{coverUrl=URL.createObjectURL(dataBlob(coverSource));}catch(e){}
    }
    return coverUrl;
  }
  function resetPreviewAssets(){
    if(previewOwner===project)return;
    for(const item of previewCache.values())if(item.url)URL.revokeObjectURL(item.url);
    previewCache.clear();previewQueue.length=0;previewOwner=project;
    previewCoverUrl();
  }
  function patchPreviewIcon(id,url){
    for(const el of document.querySelectorAll('[data-avatar-id="'+id+'"],img[data-preview-icon="'+id+'"]')){
      if(el.tagName==='IMG'){if(url)el.src=url;else el.removeAttribute('src');}
      else el.style.backgroundImage=url?'url("'+url+'")':'';
    }
  }
  function previewImageUrl(id){
    resetPreviewAssets();const src=thumbnailFor(id);if(!src)return '';
    let item=previewCache.get(id);
    if(item&&item.src===src)return item.url||'';
    if(item?.url)URL.revokeObjectURL(item.url);
    item={id,src,owner:project,url:'',pending:true};previewCache.set(id,item);
    previewQueue.push(item);pumpPreview();return '';
  }
  function pumpPreview(){
    while(activeDecodes<2&&previewQueue.length){
      const item=previewQueue.shift();
      if(item.owner!==project||previewCache.get(item.id)!==item)continue;
      activeDecodes++;
      (async()=>{
        let rawUrl='',image;
        try{
          const blob=await fetch(item.src).then(r=>r.blob());
          if(item.owner!==project||previewCache.get(item.id)!==item)return;
          rawUrl=URL.createObjectURL(blob);
          image=await new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=rawUrl;});
          if(item.owner!==project||previewCache.get(item.id)!==item)return;
          const size=192,side=Math.min(image.naturalWidth,image.naturalHeight),canvas=document.createElement('canvas');
          canvas.width=canvas.height=size;
          canvas.getContext('2d').drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,size,size);
          const result=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
          if(!result||item.owner!==project||previewCache.get(item.id)!==item)return;
          item.url=URL.createObjectURL(result);patchPreviewIcon(item.id,item.url);
        }catch(e){}finally{
          if(rawUrl)URL.revokeObjectURL(rawUrl);if(image)image.src='';
          item.pending=false;activeDecodes--;pumpPreview();
        }
      })();
    }
  }
  function trimPreviewCache(){
    const keep=new Set([...document.querySelectorAll('#bookMount [data-avatar-id],#assetList img[data-preview-icon]')].map(e=>Number(e.dataset.avatarId??e.dataset.previewIcon)));
    // Drop queued work for offscreen icons; in-flight work is limited to two.
    for(let i=previewQueue.length-1;i>=0;i--){const item=previewQueue[i];if(!keep.has(item.id)){previewQueue.splice(i,1);if(previewCache.get(item.id)===item)previewCache.delete(item.id);}}
    for(const [id,item] of previewCache){
      if(previewCache.size<=256)break;
      if(!keep.has(id)&&!item.pending){if(item.url)URL.revokeObjectURL(item.url);previewCache.delete(id);}
    }
  }
  function scheduleBook(){if(!renderFrame)renderFrame=requestAnimationFrame(()=>{renderFrame=0;renderBook();});}
  function renderBook(){
    if(renderFrame){cancelAnimationFrame(renderFrame);renderFrame=0;}
    resetPreviewAssets();
    const hasMessages=project.messages.length>0,mount=byId('bookMount');
    byId('onboarding').hidden=hasMessages;byId('bookViewport').hidden=!hasMessages;
    byId('toggleCoverBtn').textContent=showCover?'표지 접기':'표지 펼치기';
    updateStats();
    if(!hasMessages){mount.replaceChildren();lastCover=lastPreface=lastRows=lastEnd='';return;}
    const filtered=previewMessageList(),pages=Math.max(1,Math.ceil(filtered.length/MAX_PREVIEW));
    previewPage=Math.max(0,Math.min(previewPage,pages-1));
    const shown=filtered.slice(previewPage*MAX_PREVIEW,(previewPage+1)*MAX_PREVIEW);
    let root=byId('previewBook');
    if(!root){
      mount.innerHTML='<div class="book-root" id="previewBook"><div id="previewCover"></div><div id="previewPreface"></div><div class="book-messages" id="previewRows"></div><div id="previewEnd"></div></div>';
      root=byId('previewBook');lastCover=lastPreface=lastRows=lastEnd='';
    }
    root.dataset.layout=project.layout;root.setAttribute('style',cssVars());
    const cover=showCover&&previewPage===0?coverHtml(true):'';
    if(cover!==lastCover){byId('previewCover').innerHTML=cover;lastCover=cover;initCoverDrag();}
    const pre=showCover&&previewPage===0&&project.preface?'<div class="book-preface">'+esc(project.preface)+'</div>':'';
    if(pre!==lastPreface){byId('previewPreface').innerHTML=pre;lastPreface=pre;}
    const rows=shown.map(m=>(project.chapters[m.id]?chapterHtml(project.chapters[m.id]):'')+messageHtml(m,true,true)).join('')||'<div class="book-empty">표시할 대사가 없습니다. 채팅 공개 범위나 검색어를 확인해 주세요.</div>';
    if(rows!==lastRows){byId('previewRows').innerHTML=rows;lastRows=rows;}
    for(const el of byId('previewRows').querySelectorAll('[data-avatar-id]')){
      const url=previewImageUrl(Number(el.dataset.avatarId));const bg=url?'url("'+url+'")':'';
      if(el.style.backgroundImage!==bg)el.style.backgroundImage=bg;
    }
    const end=previewPage===pages-1?(project.postface?'<div class="book-postface">'+esc(project.postface)+'</div>':'')+'<div class="book-end">✦ FIN ✦</div>':'';
    if(end!==lastEnd){byId('previewEnd').innerHTML=end;lastEnd=end;}
    byId('loadMoreBtn').disabled=previewPage>=pages-1;
    byId('prevPageBtn').disabled=previewPage===0;
    byId('pageLabel').textContent=(previewPage+1)+' / '+pages+' · '+number(filtered.length)+'개';
    trimPreviewCache();
  }

  function inspectMessage(id) {
    const m = project.messages.find(x => x.id === id);
    if (!m) return;
    selectedMessageId = id;
    byId('inspectorEmpty').hidden = true;
    byId('inspectorMessage').hidden = false;
    const layout=document.querySelector('.studio-layout');
    if(matchMedia('(max-width: 1000px)').matches){layout.classList.add('left-closed');byId('expandLeft').setAttribute('aria-expanded','false');}
    layout.classList.remove('right-closed');
    byId('inspector').classList.add('is-open');
    byId('editCharacter').textContent = m.speaker || '시스템 메시지';
    byId('editCharacter').style.color = safeColor(m.color, project.accent);
    byId('editMessageText').value = m.text;
    byId('centerMessageToggle').checked=!!m.centered;
    byId('editMessageChannel').textContent = '채팅: ' + m.channel + (m.time ? ' · ' + m.time : '');
    byId('hideMessageBtn').textContent = m.hidden ? '대사 숨김 해제' : '이 대사 숨기기';
    byId('removeChapterBtn').hidden = !project.chapters[id];
    byId('bookMount').querySelectorAll('[data-msg-id].is-selected').forEach(el => el.classList.remove('is-selected'));
    const row = byId('bookMount').querySelector('[data-msg-id="' + id + '"]');
    if (row) row.classList.add('is-selected');
  }

  function clearInspector() {
    selectedMessageId = null;
    byId('inspectorEmpty').hidden = false;
    byId('inspectorMessage').hidden = true;
    byId('inspector').classList.remove('is-open');
    document.querySelector('.studio-layout').classList.add('right-closed');
    byId('bookMount').querySelectorAll('[data-msg-id].is-selected').forEach(el => el.classList.remove('is-selected'));
  }

  function renderHidden() {
    if(currentPanel!=='cleanup')return;
    const hidden = project.messages.filter(m => m.hidden || autoHidden(m));
    byId('hiddenList').innerHTML = hidden.length ? hidden.slice(0, 150).map(m =>
      '<div class="hidden-item"><strong>' + esc(m.speaker || '시스템') + ' · ' + esc(m.channel) +
      '</strong><p>' + esc(m.text.slice(0, 110) || '(빈 대사)') + '</p>' +
      '<button class="btn ghost" data-restore-id="' + m.id + '">↶ 다시 표시</button></div>'
    ).join('') + (hidden.length > 150 ? '<p class="help-text">최근 150개만 표시 중입니다.</p>' : '') :
      '<p class="help-text">아직 숨긴 대사가 없습니다.</p>';
    byId('hiddenList').querySelectorAll('button').forEach(btn =>
      btn.addEventListener('click', () => {
        const msg = project.messages.find(x => x.id === Number(btn.dataset.restoreId));
        if (msg && autoHidden(msg)) { if(msg.hidden){msg.hidden=false;markChanged();}inspectMessage(msg.id); toast('내용을 입력하면 다시 표시됩니다.'); return; }
        if (msg) { msg.hidden = false; markChanged(); renderHidden(); renderBook(); toast('대사를 복원했습니다.'); }
      })
    );
  }

  function renderCoverObjectEditor() {
    const o = project.coverObjects.find(e => e.id === selectedCoverId);
    byId('coverObjectEditor').hidden = !o;
    if (!o) return;
    byId('objectText').value = o.text;
    byId('objectSize').value = o.size;
  }

  function initCoverDrag() {
    const cover = byId('bookMount').querySelector('.book-cover');
    if (!cover) return;
    cover.querySelectorAll('.cover-object').forEach(el => {
      el.addEventListener('pointerdown', ev => {
        const o = project.coverObjects.find(x => x.id === el.dataset.coverId);
        if (!o) return;
        selectedCoverId = o.id;
        switchPanel('cover');
        renderCoverObjectEditor();
        cover.querySelectorAll('.cover-object').forEach(x => x.classList.remove('selected'));
        el.classList.add('selected');
        const rect = cover.getBoundingClientRect();
        const setPos = e => {
          o.x = Math.round(clamp((e.clientX - rect.left) / rect.width * 100, 5, 95) * 10) / 10;
          o.y = Math.round(clamp((e.clientY - rect.top) / rect.height * 100, 5, 95) * 10) / 10;
          el.style.left = o.x + '%'; el.style.top = o.y + '%';
        };
        el.setPointerCapture(ev.pointerId);
        setPos(ev);
        const move = e => setPos(e);
        const stop = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', stop); el.removeEventListener('pointercancel', stop); markChanged(); };
        el.addEventListener('pointermove', move);
        el.addEventListener('pointerup', stop);
        el.addEventListener('pointercancel', stop);
        ev.preventDefault();
      });
    });
  }

  function createCoverObject(text) {
    const id = 'obj-' + Date.now() + '-' + Math.floor(Math.random() * 9999);
    const o = {id, text, x:50, y:28, size:text === '✦' ? 35 : 23, color:project.accent};
    project.coverObjects.push(o); selectedCoverId = id; showCover = true;
    switchPanel('cover'); renderCoverObjectEditor(); renderBook(); markChanged();
    toast('표지 위에서 장식을 드래그해 보세요.');
  }

  function extractAvatarMap(doc) {
    const styles = [...doc.querySelectorAll('style')].map(x => x.textContent).join('\n');
    const map = new Map();
    const regex = /\.avatar-image-(\d+)\s*\{\s*background-image:\s*url\(\s*["']?(data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+)["']?\s*\)/gi;
    let match;
    while ((match = regex.exec(styles)) !== null) map.set(match[1], match[2]);
    return map;
  }

  function textOf(node) {
    if (!node) return '';
    const copy = node.cloneNode(true);
    copy.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
    return copy.textContent.replace(/\r\n/g, '\n').trim();
  }


  function parseCocofoliaJson(raw, imageIds, target=project) {
    // COCOfolia JSON log: messages[] and images{imageHash: data:image/...;base64,...}.
    if (raw && Array.isArray(raw.messages) && Array.isArray(raw.images) && ('preset' in raw || 'schema' in raw)) throw new Error('LOGWEAVER 편집 백업은 복원 버튼을 이용해 주세요.');
    if (!raw || !Array.isArray(raw.messages)) throw new Error('코코포리아 JSON 로그의 messages 배열을 찾지 못했습니다.');
    const images=raw.images && typeof raw.images==='object'?raw.images:{};
    if(raw.messages.length&&!raw.messages.some(m=>m&&typeof m==='object'&&('text' in m||'extend' in m)&&('name' in m||'channelName' in m||'channel' in m||'createdAt' in m||'type' in m)))throw new Error('코코포리아 채팅 대사 형식이 아닙니다. 룸 데이터가 아닌 채팅 로그를 선택해 주세요.');

    const resolvedImages = new Map();
    const resolveImage = hash => {
      if ((typeof hash !== 'string' && typeof hash !== 'number') || !Object.prototype.hasOwnProperty.call(images, hash)) return -1;
      if (resolvedImages.has(hash)) return resolvedImages.get(hash);
      const value=images[hash];
      const src=typeof value==='string'?value:value?.dataUrl||value?.data||value?.src;
      if (!validImage(src)) { resolvedImages.set(hash, -1); return -1; }
      if (!imageIds.has(src)) {
        imageIds.set(src, target.images.length);
        target.images.push(src);
      }
      const id = imageIds.get(src);
      resolvedImages.set(hash, id);
      return id;
    };
    return raw.messages.filter(m => m && typeof m === 'object' && !Array.isArray(m) && ('text' in m || 'extend' in m)).map((m, index) => {
      const rawTime=m.createdAt??m.timestamp??m.time;
      const n=Number(rawTime);
      const ms=rawTime&&Number.isFinite(n)?(n<1e11?n*1000:n):Date.parse(rawTime);
      const date=Number.isFinite(ms)&&ms>0&&ms<8.64e15?new Date(ms):null;
      const roll = m.extend && typeof m.extend === 'object' && m.extend.roll;
      const result = roll && roll.secret !== true && typeof roll.result === 'string' ? roll.result.trim() : '';
      const originalText = String(m.text ?? '');
      return {
        id:index, channel:String(m.channelName || m.channel || '메인').slice(0,100),
        speaker:String(m.name || '').trim().slice(0,300),
        text:originalText + (result && !originalText.includes(result) ? '\n' + result : ''),
        color:safeColor(m.color, target.accent),
        icon:resolveImage(m.iconImage),
        time:date ? date.toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',hour12:false}) : '',
        timestamp:date ? date.toISOString() : '',
        system:m.type === 'system' || !m.name,
        hidden:false
      };
    });
  }

  function parseLog(html, fallbackChannel, imageIds, target=project) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const avatarMap = extractAvatarMap(doc);
    const assets = new Map();
    const iconId = src => {
      if (!validImage(src)) return -1;
      if (imageIds.has(src)) return imageIds.get(src);
      const index = target.images.length;
      target.images.push(src);
      imageIds.set(src, index);
      return index;
    };
    const resolve = cssId => {
      if (cssId == null || !avatarMap.has(cssId)) return -1;
      if (!assets.has(cssId)) assets.set(cssId, iconId(avatarMap.get(cssId)));
      return assets.get(cssId);
    };
    const result = [];
    const nodes = doc.querySelectorAll('article.message');
    if (nodes.length) {
      nodes.forEach(el => {
        const name = el.querySelector('.speaker');
        const body = el.querySelector('.message-text');
        if (!body) return;
        const channelEl = el.querySelector('.channel-name');
        const channel = (channelEl ? channelEl.textContent : fallbackChannel)
          .trim().replace(/^\[/, '').replace(/\]$/, '') || fallbackChannel || '메인';
        const headerTime = el.querySelector('time.timestamp');
        const avatarEl = el.querySelector('.avatar');
        const avatarClass = avatarEl ? [...avatarEl.classList].find(x => /^avatar-image-\d+$/.test(x)) : null;
        const colorStyle = name ? name.getAttribute('style') || '' : '';
        const color = (colorStyle.match(/--speaker-color\s*:\s*(#[0-9a-f]{6})/i) || [])[1] || target.accent;
        result.push({
          id:result.length, channel, speaker:name ? name.textContent.trim() : '',
          text:textOf(body), color, icon:avatarClass ? resolve(avatarClass.replace('avatar-image-','')) : -1,
          time:headerTime ? headerTime.textContent.trim() : '',
          timestamp:headerTime ? headerTime.getAttribute('datetime') || '' : '',
          system:el.classList.contains('system') || !name, hidden:false
        });
      });
      return result;
    }
    doc.querySelectorAll('p').forEach(el => {
      const n = el.querySelector('.name'), t = el.querySelector('.text');
      if (n && t) {
        result.push({
          id:result.length, channel:fallbackChannel || '메인', speaker:n.textContent.trim(),
          text:textOf(t), color:target.accent, icon:-1, time:'', timestamp:'',
          system:false, hidden:false
        });
        return;
      }

      // COCOfolia plain HTML export: <p style="color:#...">
      // <span>[channel]</span><span>speaker</span> : <span>message</span></p>.
      const spans = [...el.children];
      if (spans.length !== 3 || !spans.every(child => child.tagName === 'SPAN')) return;
      const channelMatch = spans[0].textContent.trim().match(/^\[([^\]]+)\]$/);
      if (!channelMatch) return;
      const channel = channelMatch[1].trim() || fallbackChannel || '메인';
      const speaker = spans[1].textContent.trim();
      const colorStyle = el.getAttribute('style') || '';
      const color = (colorStyle.match(/(?:^|;)\s*color\s*:\s*(#[0-9a-f]{6})(?=\s*(?:;|$|!important))/i) || [])[1];
      result.push({
        id:result.length, channel, speaker, text:textOf(spans[2]),
        color:safeColor(color, target.accent), icon:-1, time:'', timestamp:'',
        system:!speaker || speaker === 'system', hidden:false
      });
    });
    return result;
  }

  function titleFromFilename(name) {
    return name.replace(/^.*[/\\]/, '').replace(/\.(zip|json|html?|htm)$/i,'')
      .replace(/_html_log(?:\s*\(\d+\))?/i,'').replace(/\[(すべて|전체|all)\]/gi,'')
      .replace(/\s+/g,' ').trim() || '새 로그북';
  }
  function channelFromFilename(name) {
    const m = String(name).match(/\[([^\]]+)\](?:\.html?)?$/i);
    return m ? m[1].trim() : '메인';
  }


  function classifyLogText(data){
    const text=String(data).replace(/^\uFEFF/,'').trimStart();
    if(text.startsWith('{')||text.startsWith('['))return {json:true,data:text};
    if(text.startsWith('<'))return {json:false,data:text};
    return null;
  }

  async function handleSourceFiles(files) {
    if (!files.length) return;
    if(importBusy)return toast('이미 로그를 읽는 중입니다.');
    importBusy=true;
    byId('saveStatus').textContent = '로그 분석 중…';
    const logFiles=[],errors=[];
    try {
      for (const file of files) {
        try{
          const signature=new Uint8Array(await file.slice(0,4).arrayBuffer());
          const isZip=signature[0]===0x50&&signature[1]===0x4b;
          if(isZip){
            if(!window.JSZip)throw new Error('ZIP 라이브러리가 로딩되지 않았습니다.');
            const zip=await JSZip.loadAsync(file);
            for(const [name,entry] of Object.entries(zip.files)){
              if(entry.dir||name.startsWith('__MACOSX/')||!/\.(?:html?|json|txt)$/i.test(name))continue;
              const detected=classifyLogText(await entry.async('string'));
              if(detected)logFiles.push({name,...detected});
            }
          }else{
            const detected=classifyLogText(await file.text());
            if(detected)logFiles.push({name:file.name,...detected});
            else errors.push(file.name+': JSON/HTML 내용을 찾지 못했습니다.');
          }
        }catch(e){errors.push(file.name+': '+e.message);}
      }
      if(!logFiles.length)throw new Error(errors[0]||'JSON·HTML 로그를 찾지 못했습니다.');
      const next=freshProject();
      next.title=titleFromFilename(files[0].name);
      const imageIds=new Map(),combined=[];
      // Prefer valid JSON logs, but use HTML when the JSON candidates are unrelated or unreadable.
      for(const kind of [true,false]){
        const candidates=logFiles.filter(f=>f.json===kind);
        const aggregate=candidates.find(f=>/\[(?:すべて|전체|all)\]/i.test(f.name));
        const chosen=aggregate?[aggregate]:candidates;
        for(const file of chosen){
          try{
            const part=file.json?parseCocofoliaJson(JSON.parse(file.data),imageIds,next):parseLog(file.data,channelFromFilename(file.name),imageIds,next);
            if(!part.length){errors.push(file.name+': 대사가 없습니다.');continue;}
            for(const m of part){m.id=combined.length;combined.push(m);}
          }catch(e){errors.push(file.name+': '+e.message);}
        }
        if(combined.length)break;
      }
      if(!combined.length)throw new Error(errors[0]||'코코포리아 채팅 로그 형식을 읽지 못했습니다.');
      if(logFiles.length>1&&combined.every(m=>Number.isFinite(Date.parse(m.timestamp)))){
        combined.sort((a,b)=>Date.parse(a.timestamp)-Date.parse(b.timestamp)||a.id-b.id);
        combined.forEach((m,i)=>m.id=i);
      }
      next.messages=combined;
      // Commit only after a successful parse: failed imports never destroy the existing project.
      closeAvatarViewer();project=next;
      project.includedChannels=channels().filter(ch=>!isPrivateChannel(ch.name)).map(ch=>ch.name);
      selectedMessageId=null;selectedCoverId=null;previewChannel='*';previewLimit=MAX_PREVIEW;previewPage=0;showCover=true;
      byId('searchInput').value='';
      clearInspector();syncProjectInputs();syncDesignInputs();renderPresets();renderChannels();renderBook();renderHidden();
      markChanged();
      toast(number(combined.length)+'개 대사 · 이미지 '+number(project.images.length)+'장'+(errors.length?' · 읽지 못한 파일 '+errors.length+'개':''));
    }catch(e){
      console.error(e);toast('불러오기 실패: '+e.message);byId('saveStatus').textContent='불러오기 실패 · 이전 작업 유지';
    }finally{importBusy=false;}
  }

  function downloadText(content, name, mime) {
    const blob = new Blob([content], {type:mime});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = name.replace(/[\\/:*?"<>|]/g, '_');
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function backupProject() {
    downloadText(JSON.stringify(project), (project.title || 'LOGWEAVER') + '_project.json', 'application/json;charset=utf-8');
    toast('편집 프로젝트를 백업했습니다.');
  }

  function validateBackup(raw) {
    if (!raw || !Array.isArray(raw.messages) || !Array.isArray(raw.images)) throw new Error('LOGWEAVER 프로젝트 파일이 아닙니다.');
    const p = Object.assign(freshProject(), raw);
    p.images = raw.images.map(src => validImage(src) ? src : '');
    p.hideEmpty = raw.hideEmpty !== false;
    p.crops = {}; p.cropSettings = {};
    if (raw.crops && typeof raw.crops === 'object') for (const [key,src] of Object.entries(raw.crops)) {
      if (/^(0|[1-9][0-9]*)$/.test(key) && validImage(p.images[Number(key)]) && validImage(src)) {
        p.crops[key] = src;
        const v = raw.cropSettings?.[key];
        if(v) p.cropSettings[key] = {x:clamp(Number(v.x)||0,0,100),y:clamp(Number(v.y)||0,0,100),z:clamp(Number(v.z)||1,1,8)};
      }
    }
    p.standings = {};
    if (raw.standings && typeof raw.standings === 'object' && !Array.isArray(raw.standings)) {
      for (const [key, src] of Object.entries(raw.standings)) {
        const id = Number(key);
        if (/^(0|[1-9][0-9]*)$/.test(key) && id < p.images.length && validImage(p.images[id]) && validImage(src))
          p.standings[key] = src;
      }
    }
    p.messages = raw.messages.map((m,i) => ({
      id:i, channel:String(m.channel || '메인').slice(0,100),
      speaker:String(m.speaker || '').slice(0,300), text:String(m.text || ''),
      color:safeColor(m.color, '#a37486'),
      icon:Number.isInteger(m.icon) && m.icon >= 0 && m.icon < p.images.length ? m.icon : -1,
      time:String(m.time || ''), timestamp:String(m.timestamp || ''),
      system:!!m.system, hidden:!!m.hidden, centered:!!m.centered
    }));
    p.channelRoles = {};
    if (raw.channelRoles && typeof raw.channelRoles === 'object') for(const [name,role] of Object.entries(raw.channelRoles)) {
      if(ROLE_COLORS.includes(role))p.channelRoles[String(name).slice(0,100)] = role;
    }
    p.channelStyles = {};
    if (raw.channelStyles && typeof raw.channelStyles === 'object') for (const [name,style] of Object.entries(raw.channelStyles)) {
      if (style && typeof style === 'object') p.channelStyles[String(name).slice(0,100)] = {
        mode:['normal','box','line','muted'].includes(style.mode) ? style.mode : 'normal',
        color:safeColor(style.color,'#dedede')
      };
    }
    p.chapters = raw.chapters && typeof raw.chapters === 'object' ? raw.chapters : {};
    p.coverObjects = Array.isArray(raw.coverObjects) ? raw.coverObjects.map((o,i) => ({
      id:'obj-' + i, text:String(o.text || '').slice(0,100), x:Number(o.x)||50,y:Number(o.y)||30,
      size:Number(o.size)||25,color:safeColor(o.color,p.accent)
    })) : [];
    p.title = String(raw.title || '새 로그북').slice(0,120);
    p.subtitle = String(raw.subtitle || '').slice(0,2000);
    p.author = String(raw.author || '').slice(0,250);
    p.preface = String(raw.preface || '').slice(0,5000);
    p.postface = String(raw.postface || '').slice(0,5000);
    p.coverImage = validImage(raw.coverImage) ? raw.coverImage : '';
    p.preset = themeById(raw.preset).id;
    p.paper = safeColor(raw.paper, themeById(p.preset).paper);
    p.surface = safeColor(raw.surface, themeById(p.preset).surface);
    p.ink = safeColor(raw.ink, themeById(p.preset).ink);
    p.muted = safeColor(raw.muted, themeById(p.preset).muted);
    p.accent = safeColor(raw.accent, themeById(p.preset).accent);
    p.line = safeColor(raw.line, themeById(p.preset).line);
    p.font = FONTS[raw.font] ? raw.font : 'serif';
    p.layout = ['classic','bubble','minimal'].includes(raw.layout) ? raw.layout : 'classic';
    p.avatar = clamp(Number(raw.avatar)||46,28,78);
    p.spacing = clamp(Number(raw.spacing)||19,7,32);
    p.showTime = raw.showTime !== undefined ? !!raw.showTime : p.preset==='coco'; p.showChannel = !!raw.showChannel;
    p.includedChannels = Array.isArray(raw.includedChannels) ? raw.includedChannels.map(String) : [...new Set(p.messages.map(m=>m.channel))].filter(c=>!isPrivateChannel(c));
    return p;
  }

  function acceptBackup(raw,save=true) {
    const restored = validateBackup(raw);
    closeAvatarViewer();
    project = restored;
    const existing = new Set(channels().map(x => x.name));
    project.includedChannels = project.includedChannels.filter(x => existing.has(x));
    selectedMessageId = null; selectedCoverId = null; previewChannel = '*';
    previewLimit = MAX_PREVIEW; previewPage=0; showCover = true;
    byId('searchInput').value = '';
    clearInspector(); syncProjectInputs(); syncDesignInputs(); renderPresets();
    renderChannels(); renderBook(); renderHidden(); if(save)markChanged();
  }

  async function restoreFile(file) {
    try {
      const raw = JSON.parse(await file.text());
      acceptBackup(raw); toast('프로젝트를 불러왔습니다.');
    } catch (e) { toast('복원 실패: ' + e.message); }
  }


  function exportAvatarViewerScript() {
    // Generated logbooks are standalone: no editor state or external JS required.
    return `
(function () {
  'use strict';
  const viewer = document.getElementById('avatarViewer');
  const img = document.getElementById('avatarViewerImage');
  const title = document.getElementById('avatarViewerTitle');
  const resolution = document.getElementById('avatarViewerResolution');
  const hint = document.getElementById('avatarViewerHint');
  const originalBtn = document.getElementById('avatarOriginalBtn');
  const standingBtn = document.getElementById('avatarStandingBtn');
  const assets = JSON.parse(document.getElementById('avatarAssets').textContent);
  let original = '', standing = '', useStanding = false, opener = null, character = '';

  function render() {
    const src = useStanding && standing ? standing : original;
    const isStanding = useStanding && !!standing;
    originalBtn.setAttribute('aria-pressed', String(!isStanding));
    standingBtn.setAttribute('aria-pressed', String(isStanding));
    standingBtn.disabled = !standing;
    img.alt = character + (isStanding ? ' 스탠딩 이미지' : ' 원본 아이콘');
    resolution.textContent = '이미지 크기 확인 중…';
    hint.textContent = '';
    img.onload = () => {
      if (img.getAttribute('src') !== src) return;
      const w = img.naturalWidth, h = img.naturalHeight;
      resolution.textContent = (isStanding ? '등록 스탠딩' : '코코포리아 원본 아이콘') + ' · ' + w + ' × ' + h + 'px';
      hint.textContent = isStanding
        ? '원본 이미지 해상도로 표시합니다. 화면에 맞게 축소될 수 있습니다.'
        : Math.min(w, h) < 300
          ? '작은 원본 아이콘은 크게 확대할수록 흐릿할 수 있습니다.'
          : '원본 이미지의 실제 해상도를 확인할 수 있습니다.';
    };
    img.onerror = () => { if (img.getAttribute('src') === src) resolution.textContent = '이미지 표시 실패'; };
    img.src = src;
  }

  function close() {
    if (viewer.hidden) return;
    viewer.hidden = true;
    document.body.classList.remove('avatar-viewer-open');
    img.removeAttribute('src');
    if (opener && opener.isConnected) opener.focus();
    opener = null;
  }

  document.querySelectorAll('.book-root .avatar-button[data-avatar-id]').forEach(button => {
    button.addEventListener('click', () => {
      const background = getComputedStyle(button).backgroundImage;
      const start = background.indexOf('data:image/');
      const end = background.lastIndexOf(')');
      original = start >= 0 && end > start
        ? background.slice(start, end).replaceAll('"', '').replaceAll("'", '')
        : '';
      if (!original.startsWith('data:image/')) return;
      const asset = assets[button.dataset.avatarId] || {};
      original = asset.original || original;
      standing = asset.standing || '';
      useStanding = !!standing;
      opener = button;
      character = (button.closest('.log-row')?.querySelector('.log-name')?.textContent || '캐릭터').trim();
      title.textContent = character + ' · 캐릭터 이미지';
      viewer.hidden = false;
      document.body.classList.add('avatar-viewer-open');
      render();
      document.getElementById('avatarViewerClose').focus();
    });
  });
  originalBtn.addEventListener('click', () => { useStanding = false; render(); });
  standingBtn.addEventListener('click', () => { if (standing) { useStanding = true; render(); } });
  document.getElementById('avatarViewerClose').addEventListener('click', close);
  viewer.addEventListener('click', event => { if (event.target === viewer) close(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
})();
`;
  }

  function exportHTML() {
    if (!project.messages.length) return toast('먼저 로그 파일을 불러와 주세요.');
    const rows = includedMessageList();
    if (!rows.length) return toast('내보낼 공개 대사가 없습니다. 채팅 범위를 확인해 주세요.');
    const icons = new Set(rows.filter(m => imageFor(m)).map(m => m.icon));
    const iconStyles = [...icons].map(id =>
      '.book-root .icon-' + id + '{background-image:url("' + thumbnailFor(id) + '")}'
    ).join('\n');
    const bookCss = byId('book-style').textContent.replace(/<\/style/gi,'');
    const viewerCss = byId('avatar-viewer-style').textContent.replace(/<\/style/gi,'');
    const standingsToShare = {};
    icons.forEach(id => {
      const standing = standingFor(id);
      if (standing || project.crops[id]) standingsToShare[id] = {standing, original:project.images[id]};
    });
    const avatarViewer = byId('avatarViewer').cloneNode(true);
    avatarViewer.hidden = true;
    avatarViewer.querySelector('.avatar-editor-controls').remove();
    avatarViewer.querySelector('#avatarViewerImage').removeAttribute('src');
    avatarViewer.querySelector('#avatarViewerResolution').textContent = '';
    avatarViewer.querySelector('#avatarViewerHint').textContent = '';
    const sharedCss = '*{box-sizing:border-box}body{margin:0;background:#201e24;font-family:system-ui,sans-serif}' +
      '.share-toolbar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 20px;background:#26212b;color:#f0dfeb;font-size:12px;position:sticky;top:0;z-index:3}' +
      '.share-toolbar button{background:#ac7898;border:0;border-radius:7px;padding:8px 13px;color:#261b27;cursor:pointer}' +
      '.share-search{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.share-search input,.share-search select{max-width:180px;padding:7px;background:#35313e;border:1px solid #676172;color:#fff}.share-entry[hidden]{display:none!important}.share-entry.active-hit{outline:2px solid #bd94d9;scroll-margin-top:115px}.share-entry mark{background:#ffe091;color:#231b13}@media print{.share-entry[hidden]{display:block!important}.share-entry.active-hit{outline:none}.share-entry mark{background:transparent;color:inherit}}' +
      '.share-entry{content-visibility:auto;contain-intrinsic-size:auto 90px}@media print{.share-entry{content-visibility:visible;contain-intrinsic-size:none}}' +
      '.share-container{max-width:900px;margin:28px auto;box-shadow:0 18px 75px #0005}' +
      '@media(max-width:950px){.share-container{margin:0 auto}}@media print{body{background:#fff}.share-toolbar{display:none}.share-container{margin:0;box-shadow:none;max-width:none}}';
    const content = rows.map(m => '<section class="share-entry" data-channel="' + esc(m.channel) + '">' + (project.chapters[m.id] ? chapterHtml(project.chapters[m.id]) : '') + messageHtml(m,false,true) + '</section>').join('');
    const html = '<!doctype html><html lang="ko"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<title>' + esc(project.title || '제목 없음') + '</title><style>' + bookCss + '\n' +
      viewerCss + '\n' + sharedCss + '\n' + iconStyles + '</style></head><body>' +
      '<div class="share-toolbar"><span>' + esc(project.title) +
      '</span><div class="share-search"><input id="shareSearch" type="search" placeholder="대사·캐릭터 검색" aria-label="로그 검색"><select id="shareChannel" aria-label="채팅 필터"><option value="">전체 채팅</option>' + [...new Set(rows.map(m=>m.channel))].map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('') + '</select><button id="sharePrev" aria-label="이전 결과">↑</button><button id="shareNext" aria-label="다음 결과">↓</button><span id="shareCount" aria-live="polite"></span><label><input id="shareOnly" type="checkbox"> 결과만</label></div><button onclick="window.print()">인쇄 / PDF 저장</button></div>' +
      '<main class="share-container"><div class="book-root" data-layout="' + esc(project.layout) +
      '" style="' + esc(cssVars()) + '">' + coverHtml(false) +
      (project.preface ? '<div class="book-preface">' + esc(project.preface) + '</div>' : '') +
      '<div class="book-messages">' + content + '</div>' +
      (project.postface ? '<div class="book-postface">' + esc(project.postface) + '</div>' : '') +
      '<div class="book-end">✦ FIN ✦</div></div></main>' +
      avatarViewer.outerHTML +
      '<script id="avatarAssets" type="application/json">' + JSON.stringify(standingsToShare) + '</script>' +
      '<script>' + exportAvatarViewerScript() + '</script><script>(' + logShareSearch.toString() + ')();</script></body></html>';
    downloadText(html, (project.title || 'LOGWEAVER') + '_logbook.html', 'text/html;charset=utf-8');
    toast(number(rows.length) + '개 공개 대사만 포함해 HTML을 저장했습니다.');
  }

  function markChanged() {
    revision++;
    byId('saveStatus').textContent = '저장 대기 중…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveProject(), 1800);
  }

  function openDatabase() {
    return new Promise((resolve,reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB 지원 안 됨'));
      const req = indexedDB.open('LOGWEAVER_Studio', 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('projects')) req.result.createObjectStore('projects');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  let savedAssets=null, persistedRevision=0;
  function assetSnapshot(p){return {images:[...p.images],standings:{...p.standings},crops:{...p.crops},coverImage:p.coverImage};}
  function equalRecord(a,b){const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>a[k]===b[k]);}
  function sameAssets(a,b){return !!a&&a.coverImage===b.coverImage&&equalRecord(a.images,b.images)&&equalRecord(a.standings,b.standings)&&equalRecord(a.crops,b.crops);}
  async function saveProject() {
    if (saveBusy) { clearTimeout(saveTimer); saveTimer = setTimeout(saveProject, 900); return; }
    if (!dbHandle) { byId('saveStatus').textContent = 'JSON 백업 권장'; return; }
    saveBusy = true;
    const version=revision, assets=assetSnapshot(project), writeAssets=!sameAssets(savedAssets,assets);
    const {images,standings,crops,coverImage,...meta}=project;
    try {
      await new Promise((resolve,reject) => {
        const tx = dbHandle.transaction('projects','readwrite');
        const store=tx.objectStore('projects');
        if(writeAssets)store.put(assets,'assets-v1');
        store.put({...meta,assetStorage:1},'current');
        tx.oncomplete = resolve; tx.onerror = tx.onabort = () => reject(tx.error);
      });
      savedAssets=assets;persistedRevision=version;
      if(version===revision)byId('saveStatus').textContent = '✓ 자동 저장됨';
    } catch(e) {
      byId('saveStatus').textContent = '저장 실패 · JSON 백업 권장';
      console.warn('Save error', e);
    } finally { saveBusy = false;if(version!==revision){clearTimeout(saveTimer);saveTimer=setTimeout(saveProject,1800);} }
  }

  async function initStorage() {
    const initial=project,initialRevision=revision;
    try {
      dbHandle = await openDatabase();
      const raw = await new Promise((resolve,reject) => {
        const tx=dbHandle.transaction('projects','readonly'),store=tx.objectStore('projects');
        const req=store.get('current'),assets=store.get('assets-v1');
        tx.oncomplete=()=>{const p=req.result;if(p?.assetStorage===1){if(!assets.result)return reject(new Error('저장된 이미지 데이터 누락'));savedAssets=assets.result;resolve({...p,...assets.result});}else resolve(p);};
        tx.onerror=tx.onabort=()=>reject(tx.error);
      });
      if(project!==initial||revision!==initialRevision||importBusy){if(revision!==initialRevision)markChanged();return;}
      if (raw && Array.isArray(raw.messages)) {
        acceptBackup(raw,false);
        byId('saveStatus').textContent = '✓ 이전 작업 복원됨';
        toast('이전 작업을 이어서 불러왔습니다.');
      } else byId('saveStatus').textContent = '로컬 자동 저장 준비됨';
    } catch (e) {
      byId('saveStatus').textContent = 'JSON 백업 권장';
      console.warn('Local storage unavailable', e);
    }
  }

  function deleteEmptyMessages(){
    const ids=new Set(project.messages.filter(emptyMessage).map(m=>m.id));
    if(!ids.size)return toast('삭제할 빈 대사가 없습니다.');
    if(!confirm(ids.size+'개 빈 대사를 영구 삭제할까요? JSON 백업을 권장합니다.'))return;
    const chapters={};project.messages=project.messages.filter(m=>!ids.has(m.id)).map((m,i)=>{if(project.chapters[m.id])chapters[i]=project.chapters[m.id];return {...m,id:i};});
    project.chapters=chapters;clearInspector();renderChannels();renderBook();renderHidden();markChanged();toast(ids.size+'개 삭제했습니다.');
  }
  async function exportDocsHtml(){
    const rows=includedMessageList();
    if(!rows.length)return toast('내보낼 공개 대사가 없습니다.');
    const btn=byId('docsExportBtn');if(btn.disabled)return;btn.disabled=true;
    const label=btn.textContent;btn.textContent='HTML 생성 중…';
    const p={...project,coverObjects:project.coverObjects.map(o=>({...o})),chapters:{...project.chapters}};
    const frozen=rows.map(m=>({...m})),sources=new Map(),styles=new Map(),thumbs=new Map();
    try{
      for(const m of frozen){if(!sources.has(m.icon))sources.set(m.icon,thumbnailFor(m.icon));if(!styles.has(m.channel))styles.set(m.channel,channelStyle(m.channel));}
      toast('문서용 이미지를 최적화하고 있습니다.');
      let failed=0;
      for(const [id,src] of sources){
        if(!validImage(src))continue;
        try{
          const im=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=src;});
          const canvas=document.createElement('canvas'),side=Math.min(im.naturalWidth,im.naturalHeight);
          canvas.width=canvas.height=96;
          const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,96,96);
          ctx.drawImage(im,(im.naturalWidth-side)/2,(im.naturalHeight-side)/2,side,side,0,0,96,96);
          thumbs.set(id,canvas.toDataURL('image/jpeg',.72));
        }catch(e){failed++;}
      }
      const html=logDocsHtml(p,frozen,{esc,channelStyle:c=>styles.get(c),thumbnailFor:id=>thumbs.get(id)||'',safeColor,validImage});
      downloadText(html,(p.title||'LOGWEAVER')+'_docs.html','text/html;charset=utf-8');
      toast(failed?'HTML 다운로드 요청 · 이미지 '+failed+'개 변환 실패':'HTML 다운로드를 요청했습니다.');
    }catch(e){toast('문서 HTML 내보내기 실패: '+e.message);}
    finally{btn.disabled=false;btn.textContent=label;}
  }
  async function exportDocx(){
    const rows=includedMessageList();if(!rows.length)return toast('내보낼 공개 대사가 없습니다.');
    const btn=byId('docxExportBtn');btn.disabled=true;
    const snapshot=project, title=snapshot.title||'LOGWEAVER';
    // Freeze the public rows, images, and design while preparing the document.
    const p={...snapshot,images:[...snapshot.images],crops:{...snapshot.crops},chapters:{...snapshot.chapters},coverObjects:snapshot.coverObjects.map(o=>({...o}))}, frozenRows=rows.map(m=>({...m}));
    try{
      const {blob,failed}=await logDocsDocx(p,frozenRows,{esc,safeColor,validImage,thumbnailFor:id=>p.crops[id]||p.images[id]},window.JSZip);
      const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=title+'_logbook.docx';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
      toast(failed?'DOCX 저장 · 이미지 '+failed+'개 변환 실패':'DOCX를 저장했습니다.');
    }catch(e){toast('DOCX 내보내기 실패: '+e.message);}finally{btn.disabled=false;}
  }
  function wireEvents() {
    studio=installStudio({project:()=>project,panel:()=>currentPanel,channel:()=>previewChannel,esc,validImage,standingFor,thumbnailFor,emptyMessage,toast,openAvatarViewer,
      deleteEmpty:deleteEmptyMessages,docsExport:exportDocsHtml,docxExport:exportDocx,previewImageUrl,
      changed:()=>{renderBook();renderHidden();markChanged();},
      setChannel:c=>{previewChannel=c;byId('previewChannel').value=c;previewLimit=MAX_PREVIEW;previewPage=0;renderBook();}
    });
    wireAvatarViewer();
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&revision!==persistedRevision&&dbHandle&&!saveBusy){clearTimeout(saveTimer);saveProject();}});
    document.querySelectorAll('[data-panel]').forEach(btn =>
      btn.addEventListener('click', () => switchPanel(btn.dataset.panel))
    );
    ['sourceInput','welcomeInput'].forEach(id => byId(id).addEventListener('change', e => {
      handleSourceFiles([...e.target.files]); e.target.value = '';
    }));
    const dropZone=document.querySelector('.editor-main');
    dropZone.addEventListener('dragover',e=>{if(Array.from(e.dataTransfer?.types||[]).includes('Files'))e.preventDefault();});
    dropZone.addEventListener('drop',e=>{if(e.dataTransfer?.files?.length){e.preventDefault();handleSourceFiles([...e.dataTransfer.files]);}});
    byId('restoreInput').addEventListener('change', e => {
      if (e.target.files[0]) restoreFile(e.target.files[0]);
      e.target.value = '';
    });
    byId('newProjectBtn').addEventListener('click', () => {
      if (!confirm('현재 작업을 새 프로젝트로 바꾸시겠습니까? 먼저 JSON 백업을 권장합니다.')) return;
      closeAvatarViewer();
      project = freshProject(); selectedMessageId = null; selectedCoverId = null;
      previewLimit = MAX_PREVIEW; previewPage=0; previewChannel = '*';
      clearInspector(); syncDesignInputs(); syncProjectInputs(); renderPresets();
      renderChannels(); renderBook(); markChanged();
      toast('새 프로젝트를 시작했습니다.');
    });
    ['backupBtn','backupPanelBtn'].forEach(id => byId(id).addEventListener('click',backupProject));
    ['exportBtn','exportPanelBtn'].forEach(id => byId(id).addEventListener('click',exportHTML));
    byId('resetDesignBtn').addEventListener('click', () => applyPreset(project.preset));
    byId('fontSelect').addEventListener('change', e => {project.font=e.target.value;renderBook();markChanged();});
    byId('layoutSelect').addEventListener('change', e => {project.layout=e.target.value;renderBook();markChanged();});
    byId('accentInput').addEventListener('input', e => {project.accent=e.target.value;byId('accentValue').textContent=e.target.value;scheduleBook();markChanged();});
    byId('paperInput').addEventListener('input', e => {project.paper=e.target.value;byId('paperValue').textContent=e.target.value;scheduleBook();markChanged();});
    byId('avatarInput').addEventListener('input', e => {project.avatar=Number(e.target.value);byId('avatarValue').textContent=e.target.value+'px';scheduleBook();markChanged();});
    byId('spacingInput').addEventListener('input', e => {project.spacing=Number(e.target.value);byId('spacingValue').textContent=e.target.value+'px';scheduleBook();markChanged();});
    byId('timeToggle').addEventListener('change', e => {project.showTime=e.target.checked;renderBook();markChanged();});
    byId('channelToggle').addEventListener('change', e => {project.showChannel=e.target.checked;renderBook();markChanged();});
    const liveFields = {titleInput:'title',subtitleInput:'subtitle',authorInput:'author',prefaceInput:'preface',postfaceInput:'postface'};
    Object.entries(liveFields).forEach(([id,key]) => byId(id).addEventListener('input', e => {
      project[key] = e.target.value; scheduleBook(); markChanged();
    }));
    byId('coverInput').addEventListener('change', e => {
      const file = e.target.files[0];
      if (!file) return;
      if (!/^image\/(?:png|jpeg|webp|gif)$/.test(file.type)) return toast('PNG, JPG, WEBP, GIF 이미지만 지원합니다.');
      if (file.size > 8*1024*1024) return toast('표지 이미지가 너무 큽니다. 8MB 이하를 선택해 주세요.');
      const reader = new FileReader();
      reader.onload = () => {
        if (!validImage(reader.result)) return toast('지원하지 않는 이미지입니다.');
        project.coverImage = reader.result; renderBook(); markChanged(); toast('표지 이미지를 적용했습니다.');
      };
      reader.readAsDataURL(file); e.target.value = '';
    });
    byId('clearCoverBtn').addEventListener('click', () => {
      project.coverImage=''; renderBook(); markChanged();
    });
    byId('addTextBtn').addEventListener('click', () => createCoverObject('여기에 문구를 입력하세요'));
    byId('addDecoBtn').addEventListener('click', () => createCoverObject('✦'));
    byId('objectText').addEventListener('input', e => {
      const o=project.coverObjects.find(x=>x.id===selectedCoverId);
      if(o){o.text=e.target.value;scheduleBook();markChanged();}
    });
    byId('objectSize').addEventListener('input', e => {
      const o=project.coverObjects.find(x=>x.id===selectedCoverId);
      if(o){o.size=Number(e.target.value);scheduleBook();markChanged();}
    });
    byId('removeObjectBtn').addEventListener('click', () => {
      project.coverObjects=project.coverObjects.filter(x=>x.id!==selectedCoverId);
      selectedCoverId=null;renderCoverObjectEditor();renderBook();markChanged();
    });
    byId('publicOnlyBtn').addEventListener('click', () => {
      project.includedChannels=channels().filter(ch=>!isPrivateChannel(ch.name)).map(ch=>ch.name);
      previewChannel='*';renderChannels();renderBook();markChanged();
    });
    byId('allChannelsBtn').addEventListener('click', () => {
      if (!confirm('비밀 HO 및 사담 탭도 포함될 수 있습니다. 모든 채팅을 공개 대상으로 선택하시겠습니까?')) return;
      project.includedChannels=channels().map(ch=>ch.name);
      renderChannels();renderBook();markChanged();
    });
    byId('searchInput').addEventListener('input', () => {clearTimeout(searchTimer);searchTimer=setTimeout(()=>{previewPage=0;renderBook();},160);});
    byId('previewChannel').addEventListener('change', e => {previewChannel=e.target.value;previewLimit=MAX_PREVIEW;previewPage=0;renderBook();});
    const goPage=delta=>{clearTimeout(searchTimer);previewPage+=delta;renderBook();byId('bookViewport').scrollTop=0;};
    byId('loadMoreBtn').addEventListener('click',()=>goPage(1));
    byId('prevPageBtn').addEventListener('click',()=>goPage(-1));
    byId('bookMount').addEventListener('click',e=>{
      const avatar=e.target.closest('button[data-avatar-id]');
      if(avatar){openAvatarViewer(Number(avatar.dataset.avatarId),avatar);return;}
      const row=e.target.closest('[data-msg-id]');if(row)inspectMessage(Number(row.dataset.msgId));
    });
    byId('toggleCoverBtn').addEventListener('click', () => {
      showCover=!showCover;byId('toggleCoverBtn').textContent=showCover?'표지 접기':'표지 펼치기';renderBook();
    });
    byId('saveMessageBtn').addEventListener('click', () => {
      const m=project.messages.find(x=>x.id===selectedMessageId); if(!m)return;
      m.text=byId('editMessageText').value;m.centered=byId('centerMessageToggle').checked;renderBook();renderHidden();markChanged();toast(autoHidden(m)?'빈 대사를 자동으로 숨겼습니다.':'대사를 수정했습니다.');
    });
    byId('hideMessageBtn').addEventListener('click', () => {
      const m=project.messages.find(x=>x.id===selectedMessageId); if(!m)return;
      m.hidden=!m.hidden;const wasHidden=m.hidden;
      clearInspector();renderBook();renderHidden();markChanged();toast(wasHidden?'로그북에서 대사를 숨겼습니다.':'대사를 다시 표시합니다.');
    });
    byId('addChapterBtn').addEventListener('click', () => {
      if(selectedMessageId===null)return;
      const v=prompt('이 대사 앞에 표시할 장면 제목을 입력해 주세요.',project.chapters[selectedMessageId]||'새 장면');
      if(v===null)return;
      if(v.trim()) project.chapters[selectedMessageId]=v.trim();
      else delete project.chapters[selectedMessageId];
      renderBook();markChanged();inspectMessage(selectedMessageId);
    });
    byId('removeChapterBtn').addEventListener('click', () => {
      delete project.chapters[selectedMessageId];renderBook();markChanged();inspectMessage(selectedMessageId);
    });
    byId('closeInspectorBtn').addEventListener('click',clearInspector);
  }

  document.addEventListener('DOMContentLoaded', () => {
    wireEvents();syncDesignInputs();syncProjectInputs();renderPresets();renderChannels();renderBook();
    initStorage();
  });
})();