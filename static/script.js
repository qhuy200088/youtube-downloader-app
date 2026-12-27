document.addEventListener('DOMContentLoaded', async () => {
  // Elements
  const urlInput = document.getElementById('urlInput');
  const btnPaste = document.getElementById('btnPaste');
  const btnConvert = document.getElementById('btnConvert');
  const urlError = document.getElementById('urlError');
  const resultSection = document.getElementById('resultSection');

  // Video / Playlist Info Elements
  const videoThumb = document.getElementById('videoThumb');
  const videoDuration = document.getElementById('videoDuration');
  const videoTitle = document.getElementById('videoTitle');
  const playlistBadge = document.getElementById('playlistBadge');
  const videoUploaderText = document.getElementById('videoUploaderText');
  const videoViewsText = document.getElementById('videoViewsText');

  // Playlist Panel Elements
  const playlistPanel = document.getElementById('playlistPanel');
  const playlistItemsContainer = document.getElementById('playlistItems');
  const playlistSelectedCount = document.getElementById('playlistSelectedCount');
  const playlistLimitHint = document.getElementById('playlistLimitHint');
  const btnSelectAll = document.getElementById('btnSelectAll');
  const btnSelectTop10 = document.getElementById('btnSelectTop10');
  const btnDeselectAll = document.getElementById('btnDeselectAll');

  // Tables
  const audioTableBody = document.getElementById('audioTableBody');
  const videoTableBody = document.getElementById('videoTableBody');
  const otherTableBody = document.getElementById('otherTableBody');
  const converterBox = document.querySelector('.converter-box');

  // Tabs
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanes = document.querySelectorAll('.tab-pane');

  // Modal elements
  const progressModal = document.getElementById('progressModal');
  const btnCloseModal = document.getElementById('btnCloseModal');
  const modalTitle = document.getElementById('modalTitle');
  const modalFormatBadge = document.getElementById('modalFormatBadge');
  const modalVideoTitle = document.getElementById('modalVideoTitle');
  const progressBar = document.getElementById('progressBar');
  const progressPercent = document.getElementById('progressPercent');
  const progressSpeed = document.getElementById('progressSpeed');
  const progressEta = document.getElementById('progressEta');
  const modalStatusText = document.getElementById('modalStatusText');
  const modalRunningActions = document.getElementById('modalRunningActions');
  const btnCancelDownload = document.getElementById('btnCancelDownload');
  const modalCompletedActions = document.getElementById('modalCompletedActions');
  const btnDirectDownload = document.getElementById('btnDirectDownload');
  const modalFileSize = document.getElementById('modalFileSize');
  const btnOpenLocalFolder = document.getElementById('btnOpenLocalFolder');

  // History & Header
  const historyList = document.getElementById('historyList');
  const btnRefreshHistory = document.getElementById('btnRefreshHistory');
  const btnOpenDownloadsFolder = document.getElementById('btnOpenDownloadsFolder');

  let currentVideoData = null;
  let selectedPlaylistUrls = new Set();
  let activeTaskId = null;
  let pollInterval = null;
  let API_BASE = '';

  const isLocalhost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  if (!isLocalhost) {
    if (btnOpenDownloadsFolder) btnOpenDownloadsFolder.style.display = 'none';
    if (btnOpenLocalFolder) btnOpenLocalFolder.style.display = 'none';
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function resolveApiBase() {
    if (!window.location.hostname.includes('github.io')) {
      API_BASE = '';
      return;
    }
    try {
      const ghRes = await fetch('https://api.github.com/repos/qhuy200088/youtube-downloader-app/contents/config.json', {
        headers: { 'Accept': 'application/vnd.github.v3.raw' },
        cache: 'no-store'
      });
      if (ghRes.ok) {
        const cfg = await ghRes.json();
        if (cfg && cfg.api_base) {
          API_BASE = cfg.api_base.replace(/\/$/, '');
          return;
        }
      }
    } catch (e) {
      // Fallback to relative config.json
    }
    try {
      const localRes = await fetch(`config.json?t=${Date.now()}`, { cache: 'no-store' });
      if (localRes.ok) {
        const cfg = await localRes.json();
        if (cfg && cfg.api_base) {
          API_BASE = cfg.api_base.replace(/\/$/, '');
        }
      }
    } catch (e) {
      console.warn('Could not load config.json:', e);
    }
  }

  await resolveApiBase();

  // Tab switching
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      tabBtns.forEach(b => b.classList.remove('active'));
      tabPanes.forEach(p => p.classList.remove('active'));

      btn.classList.add('active');
      const tabName = btn.getAttribute('data-tab');
      const targetPane = document.getElementById(`tab-${tabName}`);
      if (targetPane) {
        targetPane.classList.add('active');
      }
    });
  });

  // Paste from clipboard
  btnPaste.addEventListener('click', async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        urlInput.value = text.trim();
        fetchVideoInfo();
      }
    } catch (err) {
      urlInput.focus();
    }
  });

  // Enter key trigger
  urlInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      fetchVideoInfo();
    }
  });

  btnConvert.addEventListener('click', fetchVideoInfo);

  function showError(msg) {
    urlError.textContent = msg;
    urlError.style.display = 'block';
  }

  function hideError() {
    urlError.textContent = '';
    urlError.style.display = 'none';
  }

  // Playlist selection helpers
  function updatePlaylistSelectionUI() {
    if (!currentVideoData || !currentVideoData.is_playlist) return;

    const total = currentVideoData.items.length;
    const selected = selectedPlaylistUrls.size;
    playlistSelectedCount.textContent = `Đã chọn ${selected} / ${total} bài`;

    playlistItemsContainer.querySelectorAll('.playlist-row').forEach(row => {
      const url = row.getAttribute('data-url');
      const isChecked = selectedPlaylistUrls.has(url);
      row.classList.toggle('selected', isChecked);
      const cb = row.querySelector('.playlist-checkbox');
      if (cb) cb.checked = isChecked;
    });

    updateDownloadButtonsForPlaylist();
  }

  function updateDownloadButtonsForPlaylist() {
    const isPlaylist = Boolean(currentVideoData && currentVideoData.is_playlist);
    const count = selectedPlaylistUrls.size;

    document.querySelectorAll('.btn-download-action').forEach(btn => {
      if (!isPlaylist) {
        btn.disabled = false;
        btn.querySelector('.dl-label').textContent = 'Download';
        return;
      }
      if (count === 0) {
        btn.disabled = true;
        btn.querySelector('.dl-label').textContent = 'Chọn bài';
      } else if (count === 1) {
        btn.disabled = false;
        btn.querySelector('.dl-label').textContent = 'Tải 1 bài';
      } else {
        btn.disabled = false;
        btn.querySelector('.dl-label').textContent = `Tải ZIP (${count})`;
      }
    });
  }

  btnSelectAll.addEventListener('click', () => {
    if (!currentVideoData || !currentVideoData.is_playlist) return;
    selectedPlaylistUrls = new Set(currentVideoData.items.map(i => i.url));
    updatePlaylistSelectionUI();
  });

  btnSelectTop10.addEventListener('click', () => {
    if (!currentVideoData || !currentVideoData.is_playlist) return;
    selectedPlaylistUrls = new Set(currentVideoData.items.slice(0, 10).map(i => i.url));
    updatePlaylistSelectionUI();
  });

  btnDeselectAll.addEventListener('click', () => {
    selectedPlaylistUrls.clear();
    updatePlaylistSelectionUI();
  });

  // Fetch Video or Playlist Information
  async function fetchVideoInfo() {
    const url = urlInput.value.trim();
    hideError();

    if (!url) {
      showError('Vui lòng dán đường dẫn video hoặc playlist YouTube hợp lệ.');
      return;
    }

    if (!url.includes('youtube.com/') && !url.includes('youtu.be/')) {
      showError('Đường dẫn không phải từ YouTube. Vui lòng kiểm tra lại.');
      return;
    }

    btnConvert.classList.add('loading');
    btnConvert.disabled = true;

    try {
      await resolveApiBase();
      const res = await fetch(`${API_BASE}/api/info`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Không thể lấy thông tin video');
      }

      currentVideoData = data;
      renderVideoInfo(data);
      resultSection.classList.remove('hidden');

      resultSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    } catch (err) {
      showError(err.message || 'Không thể kết nối tới máy chủ xử lý. Hãy đảm bảo run.bat đang bật trên PC.');
    } finally {
      btnConvert.classList.remove('loading');
      btnConvert.disabled = false;
    }
  }

  // Render Video or Playlist Preview & Option Tables
  function renderVideoInfo(data) {
    videoThumb.src = data.thumbnail || 'https://via.placeholder.com/320x180?text=No+Thumbnail';
    videoDuration.textContent = data.duration_str || '0:00';
    videoTitle.textContent = data.title;
    videoUploaderText.textContent = data.uploader;

    if (data.is_playlist) {
      playlistBadge.classList.remove('hidden');
      videoViewsText.textContent = `${data.item_count} video trong danh sách`;
      renderPlaylistItems(data.items || [], Boolean(data.truncated));
      playlistPanel.classList.remove('hidden');
    } else {
      playlistBadge.classList.add('hidden');
      videoViewsText.textContent = `${data.view_count} lượt xem`;
      selectedPlaylistUrls.clear();
      playlistPanel.classList.add('hidden');
      playlistItemsContainer.innerHTML = '';
    }

    renderTableRows(audioTableBody, data.audio_options, 'audio', data.is_playlist);
    renderTableRows(videoTableBody, data.video_options, 'video', data.is_playlist);
    renderTableRows(otherTableBody, data.other_options, 'other', data.is_playlist);

    if (data.is_playlist) {
      updatePlaylistSelectionUI();
    }
  }

  function renderPlaylistItems(items, truncated) {
    playlistItemsContainer.innerHTML = '';
    selectedPlaylistUrls = new Set(items.map(i => i.url));

    playlistLimitHint.classList.toggle('hidden', !truncated);
    btnSelectTop10.classList.toggle('hidden', items.length <= 10);

    items.forEach(item => {
      const row = document.createElement('div');
      row.className = 'playlist-row selected';
      row.setAttribute('role', 'listitem');
      row.setAttribute('data-url', item.url);

      row.innerHTML = `
        <label class="playlist-check-label">
          <input type="checkbox" class="playlist-checkbox" checked aria-label="Chọn ${escapeHtml(item.title)}">
          <span class="playlist-index">${item.index}</span>
          <img class="playlist-item-thumb" src="${escapeHtml(item.thumbnail)}" alt="" width="64" height="36" loading="lazy">
          <div class="playlist-item-info">
            <div class="playlist-item-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</div>
            <div class="playlist-item-meta">${escapeHtml(item.uploader)} • ${escapeHtml(item.duration_str)}</div>
          </div>
        </label>
        <button type="button" class="btn-only-one" title="Chỉ chọn tải bài này">Chỉ bài này</button>
      `;

      const cb = row.querySelector('.playlist-checkbox');
      cb.addEventListener('change', () => {
        if (cb.checked) {
          selectedPlaylistUrls.add(item.url);
        } else {
          selectedPlaylistUrls.delete(item.url);
        }
        updatePlaylistSelectionUI();
      });

      const btnOnly = row.querySelector('.btn-only-one');
      btnOnly.addEventListener('click', () => {
        selectedPlaylistUrls = new Set([item.url]);
        updatePlaylistSelectionUI();
        if (converterBox) {
          converterBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });

      playlistItemsContainer.appendChild(row);
    });
  }

  function renderTableRows(tbody, options, type, isPlaylist) {
    tbody.innerHTML = '';
    if (!options || options.length === 0) {
      tbody.innerHTML = `<tr><td colspan="3" style="text-align: center; color: #888;">Không có định dạng phù hợp</td></tr>`;
      return;
    }

    options.forEach(opt => {
      const tr = document.createElement('tr');

      const tdType = document.createElement('td');
      tdType.innerHTML = `<strong>${escapeHtml(opt.label)}</strong>`;

      const tdFormat = document.createElement('td');
      const sizeSuffix = isPlaylist ? `/bài` : '';
      tdFormat.innerHTML = `${escapeHtml(opt.format_display || 'Auto')} <span class="size-hint">(~${escapeHtml(opt.size_approx)}${sizeSuffix})</span>`;

      const tdAction = document.createElement('td');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-download-action';
      btn.innerHTML = `
        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
          <path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/>
        </svg>
        <span class="dl-label">Download</span>
      `;

      btn.addEventListener('click', () => {
        startDownload(type, opt);
      });

      tdAction.appendChild(btn);

      tr.appendChild(tdType);
      tr.appendChild(tdFormat);
      tr.appendChild(tdAction);
      tbody.appendChild(tr);
    });
  }

  // Start Download & Open Progress Modal
  async function startDownload(type, opt) {
    if (!currentVideoData) return;

    const isPlaylist = Boolean(currentVideoData.is_playlist);
    let orderedItems = null;
    let displayTitle = currentVideoData.title;

    if (isPlaylist) {
      orderedItems = currentVideoData.items
        .filter(item => selectedPlaylistUrls.has(item.url))
        .map(item => item.url);

      if (orderedItems.length === 0) {
        showError('Vui lòng chọn ít nhất 1 video trong playlist để tải.');
        return;
      }
      if (orderedItems.length === 1) {
        const single = currentVideoData.items.find(i => i.url === orderedItems[0]);
        if (single) displayTitle = single.title;
      } else {
        displayTitle = `${currentVideoData.title} (${orderedItems.length} bài)`;
      }
    }

    hideError();

    // Reset and open modal
    activeTaskId = null;
    if (pollInterval) clearInterval(pollInterval);

    modalTitle.textContent = isPlaylist && orderedItems.length > 1
      ? `Đang tải Playlist (${orderedItems.length} bài)...`
      : 'Đang chuyển đổi tệp tin...';
    modalFormatBadge.textContent = opt.label;
    modalVideoTitle.textContent = displayTitle;
    progressBar.style.width = '0%';
    progressPercent.textContent = '0%';
    progressSpeed.textContent = '0 KB/s';
    progressEta.textContent = 'ETA: --:--';
    modalStatusText.textContent = 'Đang gửi yêu cầu tới máy chủ...';
    modalStatusText.style.color = '#475569';
    modalCompletedActions.classList.add('hidden');
    modalRunningActions.classList.toggle('hidden', !(isPlaylist && orderedItems.length > 1));
    btnCancelDownload.disabled = false;
    btnCancelDownload.textContent = 'Hủy tải';
    progressModal.classList.remove('hidden');

    const payload = {
      url: currentVideoData.original_url,
      type: type,
      quality: opt.quality,
      format: opt.format,
      save_to_downloads: true
    };
    if (orderedItems) {
      payload.items = orderedItems;
      payload.playlist_title = currentVideoData.title;
    }

    try {
      const res = await fetch(`${API_BASE}/api/download`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Không thể bắt đầu tải xuống');
      }

      activeTaskId = data.task_id;
      pollInterval = setInterval(checkProgress, 700);

    } catch (err) {
      modalRunningActions.classList.add('hidden');
      modalStatusText.textContent = `Lỗi: ${err.message}`;
      modalStatusText.style.color = '#dc2626';
    }
  }

  btnCancelDownload.addEventListener('click', async () => {
    if (!activeTaskId) return;
    btnCancelDownload.disabled = true;
    btnCancelDownload.textContent = 'Đang hủy...';
    try {
      await fetch(`${API_BASE}/api/cancel/${activeTaskId}`, { method: 'POST' });
    } catch (e) {
      console.error('Cancel failed:', e);
    }
  });

  async function checkProgress() {
    if (!activeTaskId) return;

    try {
      const res = await fetch(`${API_BASE}/api/progress/${activeTaskId}`);
      if (!res.ok) return;

      const task = await res.json();

      progressBar.style.width = `${task.progress}%`;
      progressPercent.textContent = task.percent_str || `${task.progress}%`;
      progressSpeed.textContent = task.speed_str || '0 KB/s';
      progressEta.textContent = task.eta_str ? `ETA: ${task.eta_str}` : 'ETA: --:--';
      modalStatusText.textContent = task.status_text || 'Đang xử lý...';

      if (task.status === 'completed') {
        clearInterval(pollInterval);
        modalRunningActions.classList.add('hidden');
        modalTitle.textContent = 'Chuyển đổi hoàn tất!';
        progressBar.style.width = '100%';
        progressPercent.textContent = '100%';
        modalStatusText.textContent = task.status_text || 'Tệp đã sẵn sàng! Đang tự động lưu về máy...';
        modalFileSize.textContent = task.filesize_str || 'File';
        const fileUrl = `${API_BASE}/api/file/${activeTaskId}`;
        btnDirectDownload.href = fileUrl;
        modalCompletedActions.classList.remove('hidden');

        // Automatically trigger browser download
        const hiddenLink = document.createElement('a');
        hiddenLink.href = fileUrl;
        hiddenLink.download = task.filename || 'download';
        document.body.appendChild(hiddenLink);
        hiddenLink.click();
        document.body.removeChild(hiddenLink);

        loadHistory();

      } else if (task.status === 'cancelled') {
        clearInterval(pollInterval);
        modalRunningActions.classList.add('hidden');
        modalTitle.textContent = 'Đã hủy tải xuống';
        modalStatusText.textContent = task.status_text || 'Quá trình tải đã bị hủy.';
        modalStatusText.style.color = '#64748b';

      } else if (task.status === 'error') {
        clearInterval(pollInterval);
        modalRunningActions.classList.add('hidden');
        modalTitle.textContent = 'Đã xảy ra lỗi!';
        modalStatusText.textContent = task.error_message || 'Không thể hoàn thành quá trình tải.';
        modalStatusText.style.color = '#dc2626';
      }

    } catch (err) {
      console.error('Error polling progress:', err);
    }
  }

  // Open folder action
  btnOpenLocalFolder.addEventListener('click', async () => {
    if (!activeTaskId) return;
    try {
      await fetch(`${API_BASE}/api/open-folder/${activeTaskId}`, { method: 'POST' });
    } catch (err) {
      alert('Không thể mở thư mục: ' + err.message);
    }
  });

  btnOpenDownloadsFolder.addEventListener('click', async () => {
    if (activeTaskId) {
      fetch(`${API_BASE}/api/open-folder/${activeTaskId}`, { method: 'POST' });
    } else {
      window.open(`${API_BASE}/api/history`, '_blank');
    }
  });

  btnCloseModal.addEventListener('click', () => {
    progressModal.classList.add('hidden');
    if (pollInterval) clearInterval(pollInterval);
  });

  progressModal.addEventListener('click', (e) => {
    if (e.target === progressModal) {
      progressModal.classList.add('hidden');
      if (pollInterval) clearInterval(pollInterval);
    }
  });

  // History loader
  async function loadHistory() {
    try {
      const res = await fetch(`${API_BASE}/api/history`);
      if (!res.ok) return;

      const items = await res.json();
      if (!items || items.length === 0) {
        historyList.innerHTML = `<div class="empty-history">Chưa có tệp nào được tải xuống. Hãy dán một link YouTube để bắt đầu!</div>`;
        return;
      }

      historyList.innerHTML = '';
      items.forEach(item => {
        const div = document.createElement('div');
        div.className = 'history-item';
        const openFolderBtnHtml = isLocalhost ? `
            <button class="btn-icon btn-open-hist" data-task="${escapeHtml(item.task_id)}" title="Mở trên máy">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
              </svg>
              Mở file
            </button>
        ` : '';
        div.innerHTML = `
          <div class="history-left">
            <span class="history-badge ${item.type === 'audio' ? 'audio' : 'video'}">${escapeHtml(item.format)}</span>
            <div>
              <div class="history-title" title="${escapeHtml(item.title)}">${escapeHtml(item.filename)}</div>
              <div class="history-meta">${escapeHtml(item.quality)} • ${escapeHtml(item.filesize_str)} • ${escapeHtml(item.time)}</div>
            </div>
          </div>
          <div class="history-actions">
            <a href="${API_BASE}/api/file/${escapeHtml(item.task_id)}" class="btn-icon" title="Tải lại">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
                <path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/>
              </svg>
              Tải lại
            </a>
            ${openFolderBtnHtml}
          </div>
        `;

        const openBtn = div.querySelector('.btn-open-hist');
        if (openBtn) {
          openBtn.addEventListener('click', () => {
            fetch(`${API_BASE}/api/open-folder/${item.task_id}`, { method: 'POST' });
          });
        }

        historyList.appendChild(div);
      });
    } catch (err) {
      console.error('Error loading history:', err);
    }
  }

  btnRefreshHistory.addEventListener('click', loadHistory);
  loadHistory();
});
