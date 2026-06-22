(function () {
  'use strict';

  const STORAGE_KEY = 'medical_complaint_data_v1';

  const defaultData = {
    complaints: [],
    followRecords: {},
    compensationPlans: {},
    approvals: {},
    files: {},
    seq: 1
  };

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { console.error(e); }
    return JSON.parse(JSON.stringify(defaultData));
  }

  function saveData(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      console.error(e);
      showToast('保存数据失败', 'error');
    }
  }

  let appData = loadData();

  function generateId() {
    return 'CMP' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function generateCaseNo() {
    const year = new Date().getFullYear();
    const seq = String(appData.seq).padStart(4, '0');
    appData.seq++;
    saveData(appData);
    return `KS${year}${seq}`;
  }

  function showToast(message, type) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = 'toast show ' + (type || '');
    setTimeout(() => { toast.className = 'toast ' + (type || ''); }, 2500);
  }

  function openModal(id) {
    document.getElementById(id).classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closeModal(id) {
    document.getElementById(id).classList.remove('active');
    document.body.style.overflow = '';
  }
  window.closeModal = closeModal;

  function formatDate(date, withTime) {
    if (!date) return '-';
    var d = new Date(date);
    if (isNaN(d.getTime())) return String(date);
    function pad(n) { return String(n).padStart(2, '0'); }
    var base = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    if (withTime === false) return base;
    return base + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function maskPhone(phone) {
    if (!phone || phone.length < 7) return phone || '-';
    return phone.slice(0, 3) + '****' + phone.slice(-4);
  }

  function getStatusBadge(status) {
    var map = {
      '待跟进': 'badge-warning',
      '处理中': 'badge-primary',
      '待审批': 'badge-info',
      '已完成': 'badge-success',
      '已驳回': 'badge-danger'
    };
    var cls = map[status] || 'badge-secondary';
    return '<span class="badge ' + cls + '">' + status + '</span>';
  }

  function getEmotionBadge(level) {
    var map = {
      '1': { cls: 'badge-success', text: '😀 平和' },
      '2': { cls: 'badge-primary', text: '🙂 轻微' },
      '3': { cls: 'badge-warning', text: '😐 不满' },
      '4': { cls: 'badge-danger', text: '😠 愤怒' },
      '5': { cls: 'badge-danger', text: '🤬 激烈' }
    };
    var info = map[level] || { cls: 'badge-secondary', text: '未知' };
    return '<span class="badge ' + info.cls + '">' + info.text + '</span>';
  }

  function getInitial(name) {
    return name ? name.charAt(0) : '?';
  }

  const pageInfo = {
    entry: { title: '客诉录入', desc: '新建客诉单，记录顾客投诉信息' },
    follow: { title: '案例跟进', desc: '按时间轴登记沟通内容，追踪处理进度' },
    compensation: { title: '赔付方案', desc: '制定退款、补做、修复等赔付方案' },
    approval: { title: '审批流转', desc: '院长、财务审批赔付方案' },
    archive: { title: '材料归档', desc: '客诉相关材料归档管理' },
    dashboard: { title: '统计看板', desc: '赔付统计与复盘分析' }
  };

  function switchPage(page) {
    document.querySelectorAll('.nav-item').forEach(function (item) {
      item.classList.toggle('active', item.dataset.page === page);
    });
    document.querySelectorAll('.page').forEach(function (p) {
      p.classList.toggle('active', p.id === 'page-' + page);
    });
    var info = pageInfo[page];
    if (info) {
      document.getElementById('pageTitle').textContent = info.title;
      document.getElementById('pageDesc').textContent = info.desc;
    }
    if (page === 'entry') renderComplaintTable();
    if (page === 'follow') renderCaseFollow();
    if (page === 'compensation') renderCompensationGrid();
    if (page === 'approval') renderApprovalList();
    if (page === 'archive') renderArchiveList();
    if (page === 'dashboard') renderDashboard();
  }

  function initNav() {
    document.querySelectorAll('.nav-item').forEach(function (item) {
      item.addEventListener('click', function (e) {
        e.preventDefault();
        switchPage(item.dataset.page);
      });
    });
  }

  var tempFiles = [];

  function readFileAsDataURL(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function (e) { resolve(e.target.result); };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function getFileTypeName(type) {
    var map = { before: '术前照', after: '术后照', consent: '知情同意书', chat: '聊天截图', other: '其他' };
    return map[type] || type;
  }

  function isImageFile(file) {
    return file.type && file.type.indexOf('image/') === 0;
  }

  function openImagePreview(src, info) {
    document.getElementById('previewImage').src = src;
    document.getElementById('previewInfo').textContent = info || '';
    openModal('imagePreviewModal');
  }
  window.openImagePreview = openImagePreview;

  function downloadFile(fileData) {
    var link = document.createElement('a');
    link.href = fileData.dataUrl || ('data:application/octet-stream;base64,');
    link.download = fileData.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
  window.downloadFile = downloadFile;

  function initEntryForm() {
    var form = document.getElementById('entryForm');
    var fileInput = document.getElementById('fileUpload');
    var fileList = document.getElementById('fileList');
    var resetBtn = document.getElementById('resetEntryBtn');
    var cancelBtn = document.getElementById('cancelEntryBtn');
    var uploadTypeSelect = document.getElementById('uploadTypeSelect');

    var now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    form.visitTime.value = now.toISOString().slice(0, 16);

    fileInput.addEventListener('change', async function (e) {
      var uploadType = uploadTypeSelect.value;
      for (var i = 0; i < e.target.files.length; i++) {
        var file = e.target.files[i];
        try {
          var dataUrl = await readFileAsDataURL(file);
          tempFiles.push({
            name: file.name,
            size: file.size,
            type: file.type,
            fileType: uploadType,
            dataUrl: dataUrl
          });
        } catch (err) {
          console.error('File read error:', err);
          tempFiles.push({
            name: file.name,
            size: file.size,
            type: file.type,
            fileType: uploadType,
            dataUrl: null
          });
        }
      }
      renderTempFiles();
      fileInput.value = '';
    });

    function renderTempFiles() {
      fileList.innerHTML = tempFiles.map(function (f, i) {
        var thumbHtml = isImageFile(f) && f.dataUrl
          ? '<img class="file-thumbnail" src="' + f.dataUrl + '" onclick="openImagePreview(\'' + f.dataUrl + '\', \'' + f.name + '\')" alt="' + f.name + '" />'
          : '<span>' + getFileIcon(f.name) + '</span>';
        return '<div class="file-item">' + thumbHtml +
          '<span class="file-type-label">' + getFileTypeName(f.fileType) + '</span>' +
          '<span>' + f.name + '</span>' +
          '<span style="color:var(--text-muted);font-size:11px;">' + formatSize(f.size) + '</span>' +
          '<div class="file-item-actions">' +
          (isImageFile(f) && f.dataUrl ? '<button type="button" class="file-action-btn" onclick="openImagePreview(\'' + f.dataUrl + '\', \'' + f.name + '\')" title="预览">👁</button>' : '') +
          '<button type="button" class="file-action-btn" onclick="downloadFile({name: \'' + f.name + '\', dataUrl: \'' + (f.dataUrl || '') + '\'})" title="下载">⬇</button>' +
          '</div>' +
          '<span class="remove-file" data-idx="' + i + '">✕</span></div>';
      }).join('');
      fileList.querySelectorAll('.remove-file').forEach(function (el) {
        el.addEventListener('click', function () {
          tempFiles.splice(Number(el.dataset.idx), 1);
          renderTempFiles();
        });
      });
    }

    resetBtn.addEventListener('click', function () {
      form.reset();
      tempFiles = [];
      renderTempFiles();
      var n = new Date();
      n.setMinutes(n.getMinutes() - n.getTimezoneOffset());
      form.visitTime.value = n.toISOString().slice(0, 16);
    });

    cancelBtn.addEventListener('click', function () {
      form.reset();
      tempFiles = [];
      renderTempFiles();
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var reasons = [];
      document.querySelectorAll('#reasonTags input:checked').forEach(function (el) { reasons.push(el.value); });

      var complaint = {
        id: generateId(),
        caseNo: generateCaseNo(),
        customerName: form.customerName.value.trim(),
        phone: form.phone.value.trim(),
        store: form.store.value,
        projectName: form.projectName.value.trim(),
        projectCategory: form.projectCategory.value,
        doctor: form.doctor.value,
        visitTime: form.visitTime.value,
        receptionist: form.receptionist.value.trim(),
        emotionLevel: form.emotionLevel.value,
        customerRequest: form.customerRequest.value.trim(),
        reasons: reasons,
        status: '待跟进',
        createdAt: new Date().toISOString(),
        lastFollowAt: null,
        nextFollowAt: null
      };

      appData.files[complaint.id] = tempFiles.map(function (f) { return Object.assign({}, f); });
      tempFiles = [];

      appData.complaints.unshift(complaint);
      appData.followRecords[complaint.id] = [];
      appData.compensationPlans[complaint.id] = null;
      appData.approvals[complaint.id] = { steps: [] };
      saveData(appData);

      form.reset();
      renderTempFiles();
      var n2 = new Date();
      n2.setMinutes(n2.getMinutes() - n2.getTimezoneOffset());
      form.visitTime.value = n2.toISOString().slice(0, 16);
      document.querySelectorAll('#reasonTags input').forEach(function (el) { el.checked = false; });

      renderComplaintTable();
      updateReminderBadge();
      showToast('客诉单创建成功', 'success');
    });
  }

  function getFileIcon(name) {
    var ext = (name.split('.').pop() || '').toLowerCase();
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].indexOf(ext) >= 0) return '🖼️';
    if (ext === 'pdf') return '📕';
    if (['doc', 'docx'].indexOf(ext) >= 0) return '📘';
    if (['xls', 'xlsx'].indexOf(ext) >= 0) return '📗';
    return '📄';
  }

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1048576).toFixed(1) + ' MB';
  }

  function renderComplaintTable() {
    var tbody = document.querySelector('#complaintTable tbody');
    var filterStatus = document.getElementById('filterStatus').value;
    var search = document.getElementById('globalSearch').value.trim().toLowerCase();

    var list = appData.complaints.slice();
    if (filterStatus) list = list.filter(function (c) { return c.status === filterStatus; });
    if (search) {
      list = list.filter(function (c) {
        return c.customerName.toLowerCase().indexOf(search) >= 0 ||
          c.phone.indexOf(search) >= 0 ||
          c.caseNo.toLowerCase().indexOf(search) >= 0;
      });
    }

    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;padding:40px;color:var(--text-muted);">暂无数据</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(function (c) {
      return '<tr>' +
        '<td style="font-family:monospace;font-size:12px;color:var(--text-secondary);">' + c.caseNo + '</td>' +
        '<td style="font-weight:500;color:var(--text-primary);">' + c.customerName + '</td>' +
        '<td>' + maskPhone(c.phone) + '</td>' +
        '<td>' + c.projectName + '</td>' +
        '<td>' + c.projectCategory + '</td>' +
        '<td>' + c.store + '</td>' +
        '<td>' + getEmotionBadge(c.emotionLevel) + '</td>' +
        '<td>' + getStatusBadge(c.status) + '</td>' +
        '<td style="font-size:12px;color:var(--text-muted);">' + formatDate(c.createdAt) + '</td>' +
        '<td>' +
        '<a class="action-link" data-action="follow" data-id="' + c.id + '">跟进</a>' +
        '<a class="action-link" data-action="comp" data-id="' + c.id + '">赔付</a>' +
        '<a class="action-link danger" data-action="delete" data-id="' + c.id + '">删除</a>' +
        '</td></tr>';
    }).join('');

    tbody.querySelectorAll('[data-action]').forEach(function (el) {
      el.addEventListener('click', function (e) {
        e.preventDefault();
        var id = el.dataset.id;
        var action = el.dataset.action;
        if (action === 'follow') {
          switchPage('follow');
          setTimeout(function () { openFollowDetail(id); }, 100);
        } else if (action === 'comp') {
          switchPage('compensation');
          setTimeout(function () { openCompensationModal(id); }, 100);
        } else if (action === 'delete') {
          if (confirm('确定要删除该客诉单吗？')) {
            appData.complaints = appData.complaints.filter(function (c) { return c.id !== id; });
            delete appData.followRecords[id];
            delete appData.compensationPlans[id];
            delete appData.approvals[id];
            delete appData.files[id];
            saveData(appData);
            renderComplaintTable();
            updateReminderBadge();
            showToast('已删除', 'success');
          }
        }
      });
    });
  }

  function initTableFilter() {
    document.getElementById('filterStatus').addEventListener('change', renderComplaintTable);
    document.getElementById('globalSearch').addEventListener('input', function () {
      var active = document.querySelector('.page.active');
      if (active && active.id === 'page-entry') renderComplaintTable();
      if (active && active.id === 'page-archive') renderArchiveList();
    });
  }

  function isOverdue(complaint) {
    if (complaint.status === '已完成') return false;
    var now = Date.now();
    if (complaint.nextFollowAt) {
      var nextTime = new Date(complaint.nextFollowAt).getTime();
      if (now > nextTime) return true;
    }
    if (!complaint.lastFollowAt && !complaint.createdAt) return false;
    var refTime = complaint.lastFollowAt || complaint.createdAt;
    var diff = now - new Date(refTime).getTime();
    return diff > 259200000;
  }

  function getNextFollowBadge(complaint) {
    if (!complaint.nextFollowAt || complaint.status === '已完成') return '';
    var nextTime = new Date(complaint.nextFollowAt);
    var now = new Date();
    var today = now.toDateString();
    var nextDay = nextTime.toDateString();
    var nowTs = now.getTime();
    var nextTs = nextTime.getTime();

    if (nowTs > nextTs) {
      return '<span class="next-follow-badge overdue">⏰ 已超时 · ' + formatDate(complaint.nextFollowAt, false) + '</span>';
    } else if (today === nextDay) {
      return '<span class="next-follow-badge today">📅 今日跟进 · ' + formatDate(complaint.nextFollowAt, false) + '</span>';
    } else {
      return '<span class="next-follow-badge">📅 下次跟进 · ' + formatDate(complaint.nextFollowAt, false) + '</span>';
    }
  }

  function isTodayFollow(complaint) {
    if (!complaint.nextFollowAt || complaint.status === '已完成') return false;
    var nextTime = new Date(complaint.nextFollowAt);
    var now = new Date();
    return nextTime.toDateString() === now.toDateString();
  }

  function getOverdueCount() {
    return appData.complaints.filter(isOverdue).length;
  }

  function updateReminderBadge() {
    var cnt = getOverdueCount();
    var badge = document.getElementById('reminderBadge');
    if (cnt > 0) {
      badge.style.display = 'flex';
      badge.textContent = String(cnt);
    } else {
      badge.style.display = 'none';
    }
  }

  function initReminder() {
    document.getElementById('reminderBtn').addEventListener('click', function () {
      var cnt = getOverdueCount();
      if (cnt === 0) {
        showToast('暂无超时未跟进的案例', '');
        return;
      }
      showToast('有 ' + cnt + ' 个案例超时未跟进，请及时处理', 'warning');
      switchPage('follow');
      document.getElementById('followFilter').value = 'overdue';
      renderCaseFollow();
    });
  }

  function renderCaseFollow() {
    var grid = document.getElementById('caseGrid');
    var filter = document.getElementById('followFilter').value;

    var list = appData.complaints.slice();
    if (filter === 'overdue') list = list.filter(isOverdue);
    if (filter === 'today') {
      list = list.filter(isTodayFollow);
    }

    if (list.length === 0) {
      grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:60px;color:var(--text-muted);">暂无跟进案例</div>';
      return;
    }

    grid.innerHTML = list.map(function (c) {
      var overdue = isOverdue(c);
      var records = appData.followRecords[c.id] || [];
      var nextBadge = getNextFollowBadge(c);
      return '<div class="case-card ' + (overdue ? 'overdue' : '') + '" data-id="' + c.id + '">' +
        '<div class="case-header"><div class="case-customer">' +
        '<div class="case-avatar">' + getInitial(c.customerName) + '</div>' +
        '<div><div class="case-name">' + c.customerName +
        (overdue ? ' <span class="badge badge-danger" style="margin-left:6px;">超时</span>' : '') +
        '</div><div class="case-phone">' + maskPhone(c.phone) + ' · ' + c.caseNo + '</div></div></div>' +
        getStatusBadge(c.status) + '</div>' +
        '<div class="case-info">' +
        '<div class="case-info-item"><span class="case-info-label">项目:</span><span class="case-info-value">' + c.projectName + '</span></div>' +
        '<div class="case-info-item"><span class="case-info-label">分类:</span><span class="case-info-value">' + c.projectCategory + '</span></div>' +
        '<div class="case-info-item"><span class="case-info-label">门店:</span><span class="case-info-value">' + c.store + '</span></div>' +
        '<div class="case-info-item"><span class="case-info-label">医生:</span><span class="case-info-value">' + c.doctor + '</span></div>' +
        '</div>' +
        '<div class="case-request">' + c.customerRequest + '</div>' +
        (nextBadge ? '<div style="margin-top:12px;">' + nextBadge + '</div>' : '') +
        '<div class="case-footer"><span class="case-time">沟通 ' + records.length + ' 次 · 登记 ' + formatDate(c.createdAt, false) + '</span>' +
        '<div class="case-actions"><button class="btn btn-sm btn-outline" data-action="detail" data-id="' + c.id + '">查看详情</button></div>' +
        '</div></div>';
    }).join('');

    grid.querySelectorAll('.case-card').forEach(function (card) {
      card.addEventListener('click', function (e) {
        if (e.target.closest('[data-action]')) return;
        openFollowDetail(card.dataset.id);
      });
    });
    grid.querySelectorAll('[data-action="detail"]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        openFollowDetail(btn.dataset.id);
      });
    });
  }

  function initFollowFilter() {
    document.getElementById('followFilter').addEventListener('change', renderCaseFollow);
  }

  function openFollowDetail(id) {
    var complaint = appData.complaints.find(function (c) { return c.id === id; });
    if (!complaint) return;
    var records = appData.followRecords[id] || [];
    var files = appData.files[id] || [];

    var html = '<div class="detail-section"><div class="detail-section-title">基本信息</div><div class="detail-grid">' +
      '<div class="detail-item"><span class="detail-label">案例编号</span><span class="detail-value">' + complaint.caseNo + '</span></div>' +
      '<div class="detail-item"><span class="detail-label">顾客姓名</span><span class="detail-value">' + complaint.customerName + '</span></div>' +
      '<div class="detail-item"><span class="detail-label">联系电话</span><span class="detail-value">' + complaint.phone + '</span></div>' +
      '<div class="detail-item"><span class="detail-label">所属门店</span><span class="detail-value">' + complaint.store + '</span></div>' +
      '<div class="detail-item"><span class="detail-label">项目名称</span><span class="detail-value">' + complaint.projectName + '</span></div>' +
      '<div class="detail-item"><span class="detail-label">项目分类</span><span class="detail-value">' + complaint.projectCategory + '</span></div>' +
      '<div class="detail-item"><span class="detail-label">主治医生</span><span class="detail-value">' + complaint.doctor + '</span></div>' +
      '<div class="detail-item"><span class="detail-label">到店时间</span><span class="detail-value">' + formatDate(complaint.visitTime) + '</span></div>' +
      '<div class="detail-item"><span class="detail-label">接待人</span><span class="detail-value">' + complaint.receptionist + '</span></div>' +
      '<div class="detail-item"><span class="detail-label">情绪等级</span><span class="detail-value">' + getEmotionBadge(complaint.emotionLevel) + '</span></div>' +
      '<div class="detail-item"><span class="detail-label">当前状态</span><span class="detail-value">' + getStatusBadge(complaint.status) + '</span></div>' +
      '<div class="detail-item"><span class="detail-label">登记时间</span><span class="detail-value">' + formatDate(complaint.createdAt) + '</span></div>' +
      '</div></div>';

    html += '<div class="detail-section"><div class="detail-section-title">顾客诉求</div><div class="detail-text">' + complaint.customerRequest + '</div></div>';

    if (complaint.reasons && complaint.reasons.length > 0) {
      html += '<div class="detail-section"><div class="detail-section-title">投诉原因</div><div class="tags-display">' +
        complaint.reasons.map(function (r) { return '<span class="tag">' + r + '</span>'; }).join('') +
        '</div></div>';
    }

    if (files.length > 0) {
      html += '<div class="detail-section"><div class="detail-section-title">相关材料 (' + files.length + ')</div><div class="file-list">' +
        files.map(function (f) {
          return '<div class="file-item"><span>' + getFileIcon(f.name) + '</span><span>' + f.name +
            '</span><span style="color:var(--text-muted);font-size:11px;">' + formatSize(f.size) + '</span></div>';
        }).join('') + '</div></div>';
    }

    var timelineHtml = '';
    if (records.length === 0) {
      timelineHtml = '<div style="text-align:center;padding:30px;color:var(--text-muted);">暂无沟通记录</div>';
    } else {
      timelineHtml = '<div class="timeline">' + records.slice().reverse().map(function (r) {
        return '<div class="timeline-item"><div class="timeline-dot ' + r.type + '"></div>' +
          '<div class="timeline-time">' + formatDate(r.time) + ' · ' + (r.person || '未填写') + '</div>' +
          '<div class="timeline-content"><div class="timeline-type">' + getFollowTypeName(r.type) + '</div>' +
          '<div class="timeline-text">' + String(r.content).replace(/\n/g, '<br>') + '</div></div></div>';
      }).join('') + '</div>';
    }

    html += '<div class="detail-section"><div class="detail-section-title"><span>沟通记录（时间轴）</span>' +
      '<button class="btn btn-sm btn-primary" id="addFollowBtn">+ 新增沟通</button></div>' + timelineHtml + '</div>';

    html += '<div id="addFollowForm" style="display:none;padding:16px;background:var(--bg);border-radius:var(--radius-md);margin-top:12px;">' +
      '<div class="form-row" style="margin-bottom:12px;">' +
      '<div class="form-group"><label class="form-label required">沟通方式</label>' +
      '<select class="form-input" id="fType"><option value="phone">电话</option><option value="wechat">微信</option><option value="meeting">面谈</option></select></div>' +
      '<div class="form-group"><label class="form-label required">沟通时间</label><input type="datetime-local" class="form-input" id="fTime" /></div>' +
      '<div class="form-group"><label class="form-label required">沟通人</label><input type="text" class="form-input" id="fPerson" placeholder="沟通人" /></div></div>' +
      '<div class="form-group" style="margin-bottom:12px;"><label class="form-label required">沟通内容</label>' +
      '<textarea class="form-textarea" id="fContent" rows="3" placeholder="请详细记录沟通内容..."></textarea></div>' +
      '<div class="form-group" style="margin-bottom:12px;"><label class="form-label">下次跟进时间</label>' +
      '<input type="datetime-local" class="form-input" id="fNextFollow" value="' + (complaint.nextFollowAt ? complaint.nextFollowAt.slice(0, 16) : '') + '" placeholder="可选，约定下次回访时间" /></div>' +
      '<div style="display:flex;justify-content:flex-end;gap:10px;">' +
      '<button class="btn btn-outline" id="cancelFollowBtn">取消</button>' +
      '<button class="btn btn-primary" id="saveFollowBtn">保存记录</button></div></div>';

    document.getElementById('followModalBody').innerHTML = html;

    var now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    setTimeout(function () {
      var ft = document.getElementById('fTime');
      if (ft) ft.value = now.toISOString().slice(0, 16);
    }, 10);

    var addBtn = document.getElementById('addFollowBtn');
    if (addBtn) addBtn.addEventListener('click', function () {
      var f = document.getElementById('addFollowForm');
      f.style.display = f.style.display === 'none' ? 'block' : 'none';
    });
    var cBtn = document.getElementById('cancelFollowBtn');
    if (cBtn) cBtn.addEventListener('click', function () {
      document.getElementById('addFollowForm').style.display = 'none';
    });
    var sBtn = document.getElementById('saveFollowBtn');
    if (sBtn) sBtn.addEventListener('click', function () {
      var type = document.getElementById('fType').value;
      var time = document.getElementById('fTime').value;
      var person = document.getElementById('fPerson').value.trim();
      var content = document.getElementById('fContent').value.trim();
      var nextFollow = document.getElementById('fNextFollow').value;
      if (!time || !person || !content) {
        showToast('请填写完整信息', 'warning');
        return;
      }
      if (!appData.followRecords[id]) appData.followRecords[id] = [];
      appData.followRecords[id].push({ type: type, time: time, person: person, content: content });
      complaint.lastFollowAt = new Date().toISOString();
      if (nextFollow) {
        complaint.nextFollowAt = nextFollow;
      }
      if (complaint.status === '待跟进') complaint.status = '处理中';
      saveData(appData);
      showToast('沟通记录已保存' + (nextFollow ? '，下次回访已预约' : ''), 'success');
      openFollowDetail(id);
      renderCaseFollow();
      updateReminderBadge();
    });

    openModal('followModal');
  }

  function getFollowTypeName(type) {
    var map = { phone: '📞 电话沟通', wechat: '💬 微信沟通', meeting: '👥 面谈沟通' };
    return map[type] || '沟通';
  }

  function initFollowModalMask() {
    document.querySelectorAll('.modal-mask').forEach(function (mask) {
      mask.addEventListener('click', function (e) {
        var modal = e.target.closest('.modal');
        if (modal) closeModal(modal.id);
      });
    });
  }

  function renderCompensationGrid() {
    var grid = document.getElementById('compensationGrid');
    var list = appData.complaints.slice();
    if (list.length === 0) {
      grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:60px;color:var(--text-muted);">暂无客诉案例</div>';
      return;
    }
    grid.innerHTML = list.map(function (c) {
      var plan = appData.compensationPlans[c.id];
      var planDesc = plan ? (getCompTypeName(plan.type) + (plan.amount ? ' · ¥' + plan.amount : '')) : '未制定';
      var planStatus = plan ? (plan.acceptance === 'accepted' ? '已接受' : plan.acceptance === 'rejected' ? '已拒绝' : '洽谈中') : '-';
      return '<div class="case-card" data-id="' + c.id + '">' +
        '<div class="case-header"><div class="case-customer">' +
        '<div class="case-avatar">' + getInitial(c.customerName) + '</div>' +
        '<div><div class="case-name">' + c.customerName + '</div>' +
        '<div class="case-phone">' + c.projectName + ' · ' + c.caseNo + '</div></div></div>' +
        getStatusBadge(c.status) + '</div>' +
        '<div class="case-info">' +
        '<div class="case-info-item"><span class="case-info-label">方案:</span><span class="case-info-value">' + planDesc + '</span></div>' +
        '<div class="case-info-item"><span class="case-info-label">状态:</span><span class="case-info-value">' + planStatus + '</span></div>' +
        '<div class="case-info-item"><span class="case-info-label">门店:</span><span class="case-info-value">' + c.store + '</span></div>' +
        '<div class="case-info-item"><span class="case-info-label">医生:</span><span class="case-info-value">' + c.doctor + '</span></div>' +
        '</div>' +
        '<div class="case-request">' + c.customerRequest + '</div>' +
        '<div class="case-footer"><span class="case-time">' +
        (plan ? '上次更新: ' + formatDate(plan.updatedAt, false) : '登记时间: ' + formatDate(c.createdAt, false)) +
        '</span><div class="case-actions">' +
        '<button class="btn btn-sm btn-primary" data-action="edit" data-id="' + c.id + '">' + (plan ? '编辑方案' : '制定方案') +
        '</button></div></div></div>';
    }).join('');
    grid.querySelectorAll('[data-action="edit"]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        openCompensationModal(btn.dataset.id);
      });
    });
  }

  function getCompTypeName(type) {
    var map = { refund: '退款', redo: '补做', repair: '修复', gift: '赠送项目' };
    return map[type] || type || '未设置';
  }

  function generateSummary(id) {
    var complaint = appData.complaints.find(function (c) { return c.id === id; });
    if (!complaint) return;

    var amount = document.getElementById('cpAmount').value;
    var acceptance = document.getElementById('cpAcceptance').value;
    var detail = document.getElementById('cpDetail').value.trim();
    var responsibility = document.getElementById('cpResponsibility').value.trim();
    var doctorAdvice = document.getElementById('cpDoctorAdvice').value.trim();
    var typeEl = document.querySelector('.comp-type-item.active');
    var type = typeEl ? typeEl.dataset.type : 'refund';

    var acceptanceMap = { negotiating: '洽谈中', accepted: '已接受', rejected: '已拒绝' };

    var summary = '================ 协商纪要 ================\n' +
      '生成时间：' + formatDate(new Date().toISOString()) + '\n\n' +
      '一、基本信息\n' +
      '  顾客姓名：' + complaint.customerName + '\n' +
      '  联系电话：' + maskPhone(complaint.phone) + '\n' +
      '  所属门店：' + complaint.store + '\n\n' +
      '二、项目信息\n' +
      '  项目名称：' + complaint.projectName + '\n' +
      '  项目分类：' + complaint.projectCategory + '\n' +
      '  主治医生：' + complaint.doctor + '\n\n' +
      '三、顾客诉求\n' +
      '  ' + complaint.customerRequest + '\n\n' +
      '四、赔付方案\n' +
      '  赔付方式：' + getCompTypeName(type) + '\n' +
      '  赔付金额：¥' + (amount ? Number(amount).toLocaleString() : '0') + ' 元\n' +
      '  顾客接受度：' + (acceptanceMap[acceptance] || acceptance) + '\n' +
      (detail ? '  方案详情：' + detail + '\n' : '') + '\n' +
      '五、责任认定\n' +
      '  ' + (responsibility || '待认定') + '\n\n' +
      '六、医生专业建议\n' +
      '  ' + (doctorAdvice || '暂无') + '\n\n' +
      '========================================';

    var summaryEl = document.getElementById('cpSummary');
    if (summaryEl) summaryEl.value = summary;
    showToast('协商纪要已生成', 'success');
  }
  window.generateSummary = generateSummary;

  function confirmSummary(id, party) {
    var plan = appData.compensationPlans[id];
    if (!plan || !plan.summary) {
      showToast('请先生成协商纪要', 'warning');
      return;
    }

    var now = new Date().toISOString();
    if (party === 'customer') {
      plan.customerConfirmed = true;
      plan.customerConfirmedAt = now;
      showToast('顾客确认已记录', 'success');
    } else if (party === 'org') {
      plan.orgConfirmed = true;
      plan.orgConfirmedAt = now;
      showToast('机构确认已记录', 'success');
    }

    if (plan.customerConfirmed && plan.orgConfirmed) {
      plan.summaryLocked = true;
      showToast('双方已确认，纪要已锁定不可修改', 'success');
    }

    saveData(appData);
    openCompensationModal(id);
  }
  window.confirmSummary = confirmSummary;

  function openCompensationModal(id) {
    var complaint = appData.complaints.find(function (c) { return c.id === id; });
    if (!complaint) return;
    var plan = appData.compensationPlans[id] || {
      type: 'refund', amount: '', detail: '', responsibility: '', doctorAdvice: '', acceptance: 'negotiating',
      summary: '', summaryLocked: false, customerConfirmed: false, orgConfirmed: false,
      customerConfirmedAt: null, orgConfirmedAt: null
    };

    var html = '<div class="detail-section"><div class="detail-section-title">案例信息</div><div class="detail-grid">' +
      '<div class="detail-item"><span class="detail-label">顾客</span><span class="detail-value">' + complaint.customerName + '</span></div>' +
      '<div class="detail-item"><span class="detail-label">项目</span><span class="detail-value">' + complaint.projectName + '</span></div>' +
      '<div class="detail-item"><span class="detail-label">门店</span><span class="detail-value">' + complaint.store + '</span></div>' +
      '<div class="detail-item"><span class="detail-label">医生</span><span class="detail-value">' + complaint.doctor + '</span></div>' +
      '<div class="detail-item"><span class="detail-label">情绪</span><span class="detail-value">' + getEmotionBadge(complaint.emotionLevel) + '</span></div>' +
      '<div class="detail-item"><span class="detail-label">状态</span><span class="detail-value">' + getStatusBadge(complaint.status) + '</span></div>' +
      '</div></div>';

    html += '<div class="detail-section"><div class="detail-section-title">赔付类型</div><div class="compensation-type">' +
      '<div class="comp-type-item ' + (plan.type === 'refund' ? 'active' : '') + '" data-type="refund"><div class="comp-type-icon">💸</div><div class="comp-type-name">退款</div></div>' +
      '<div class="comp-type-item ' + (plan.type === 'redo' ? 'active' : '') + '" data-type="redo"><div class="comp-type-icon">🔄</div><div class="comp-type-name">补做</div></div>' +
      '<div class="comp-type-item ' + (plan.type === 'repair' ? 'active' : '') + '" data-type="repair"><div class="comp-type-icon">🏥</div><div class="comp-type-name">修复</div></div>' +
      '<div class="comp-type-item ' + (plan.type === 'gift' ? 'active' : '') + '" data-type="gift"><div class="comp-type-icon">🎁</div><div class="comp-type-name">赠送项目</div></div>' +
      '</div></div>';

    html += '<div class="form" id="compForm">' +
      '<div class="form-row">' +
      '<div class="form-group"><label class="form-label">赔付金额（元）</label><input type="number" class="form-input" id="cpAmount" value="' + (plan.amount || '') + '" placeholder="金额" /></div>' +
      '<div class="form-group"><label class="form-label">顾客接受度</label>' +
      '<select class="form-input" id="cpAcceptance">' +
      '<option value="negotiating"' + (plan.acceptance === 'negotiating' ? ' selected' : '') + '>洽谈中</option>' +
      '<option value="accepted"' + (plan.acceptance === 'accepted' ? ' selected' : '') + '>已接受</option>' +
      '<option value="rejected"' + (plan.acceptance === 'rejected' ? ' selected' : '') + '>已拒绝</option>' +
      '</select></div><div class="form-group"></div></div>' +
      '<div class="form-group"><label class="form-label">赔付方案详情</label>' +
      '<textarea class="form-textarea" id="cpDetail" rows="2" placeholder="详细描述赔付方案...">' + (plan.detail || '') + '</textarea></div>' +
      '<div class="form-group"><label class="form-label">机构责任认定</label>' +
      '<textarea class="form-textarea" id="cpResponsibility" rows="2" placeholder="责任认定...">' + (plan.responsibility || '') + '</textarea></div>' +
      '<div class="form-group"><label class="form-label">医生专业建议</label>' +
      '<textarea class="form-textarea" id="cpDoctorAdvice" rows="2" placeholder="医生建议...">' + (plan.doctorAdvice || '') + '</textarea></div>' +
      '</div>';

    var lockedIndicator = plan.summaryLocked ? '<span class="locked-indicator">🔒 已锁定，不可修改</span>' : '';
    var confirmSection = '';
    if (plan.summary) {
      confirmSection = '<div class="confirmation-status">' +
        '<div class="confirm-item ' + (plan.customerConfirmed ? 'confirmed' : '') + '">' +
        '<span class="confirm-label">顾客确认：</span>' +
        '<span class="confirm-state">' + (plan.customerConfirmed ? '✓ 已确认 ' + formatDate(plan.customerConfirmedAt, false) : '未确认') + '</span>' +
        (plan.summaryLocked || plan.customerConfirmed ? '' : '<button class="btn btn-sm btn-success confirm-btn" onclick="confirmSummary(\'' + id + '\', \'customer\')">确认</button>') +
        '</div>' +
        '<div class="confirm-item ' + (plan.orgConfirmed ? 'confirmed' : '') + '">' +
        '<span class="confirm-label">机构确认：</span>' +
        '<span class="confirm-state">' + (plan.orgConfirmed ? '✓ 已确认 ' + formatDate(plan.orgConfirmedAt, false) : '未确认') + '</span>' +
        (plan.summaryLocked || plan.orgConfirmed ? '' : '<button class="btn btn-sm btn-success confirm-btn" onclick="confirmSummary(\'' + id + '\', \'org\')">确认</button>') +
        '</div>' +
        '</div>';
    }

    html += '<div class="summary-section">' +
      '<div class="summary-header">' +
      '<div><span class="summary-title">协商纪要</span> ' + lockedIndicator + '</div>' +
      '<div class="summary-actions">' +
      (plan.summaryLocked ? '' : '<button type="button" class="btn btn-sm btn-outline" onclick="generateSummary(\'' + id + '\')">📝 一键生成</button>') +
      '</div>' +
      '</div>' +
      '<textarea class="form-textarea ' + (plan.summaryLocked ? 'summary-content locked' : '') + '" id="cpSummary" rows="6" placeholder="点击上方「一键生成」按钮自动生成协商纪要..." ' + (plan.summaryLocked ? 'readonly' : '') + '>' + (plan.summary || '') + '</textarea>' +
      confirmSection +
      '</div>';

    html += '<div style="display:flex;justify-content:flex-end;gap:10px;margin-top:20px;padding-top:16px;border-top:1px solid var(--border-light);">' +
      '<button class="btn btn-outline" onclick="closeModal(\'compensationModal\')">取消</button>' +
      '<button class="btn btn-outline" id="saveCompBtn">保存方案</button>' +
      '<button class="btn btn-primary" id="submitApprovalBtn">提交审批</button></div>';

    document.getElementById('compensationModalBody').innerHTML = html;

    var selectedType = plan.type;
    document.querySelectorAll('.comp-type-item').forEach(function (item) {
      item.addEventListener('click', function () {
        document.querySelectorAll('.comp-type-item').forEach(function (i) { i.classList.remove('active'); });
        item.classList.add('active');
        selectedType = item.dataset.type;
      });
    });

    document.getElementById('saveCompBtn').addEventListener('click', function () {
      saveCompensation(id, selectedType, complaint, false);
    });
    document.getElementById('submitApprovalBtn').addEventListener('click', function () {
      saveCompensation(id, selectedType, complaint, true);
    });

    openModal('compensationModal');
  }

  function saveCompensation(id, type, complaint, submitApproval) {
    var amount = document.getElementById('cpAmount').value;
    var acceptance = document.getElementById('cpAcceptance').value;
    var detail = document.getElementById('cpDetail').value.trim();
    var responsibility = document.getElementById('cpResponsibility').value.trim();
    var doctorAdvice = document.getElementById('cpDoctorAdvice').value.trim();
    var summaryEl = document.getElementById('cpSummary');
    var summary = summaryEl ? summaryEl.value.trim() : '';

    var existingPlan = appData.compensationPlans[id] || {};

    var plan = {
      type: type, amount: amount ? Number(amount) : 0, acceptance: acceptance,
      detail: detail, responsibility: responsibility, doctorAdvice: doctorAdvice,
      summary: existingPlan.summaryLocked ? existingPlan.summary : summary,
      summaryLocked: existingPlan.summaryLocked || false,
      customerConfirmed: existingPlan.customerConfirmed || false,
      orgConfirmed: existingPlan.orgConfirmed || false,
      customerConfirmedAt: existingPlan.customerConfirmedAt || null,
      orgConfirmedAt: existingPlan.orgConfirmedAt || null,
      updatedAt: new Date().toISOString()
    };
    appData.compensationPlans[id] = plan;

    if (submitApproval) {
      complaint.status = '待审批';
      if (!appData.approvals[id]) appData.approvals[id] = { steps: [] };
      appData.approvals[id].steps = [
        { role: '院长', status: 'pending', time: null, opinion: '' },
        { role: '财务', status: 'pending', time: null, opinion: '' }
      ];
      showToast('已提交审批', 'success');
    } else {
      if (complaint.status === '待跟进') complaint.status = '处理中';
      showToast('方案已保存', 'success');
    }

    saveData(appData);
    closeModal('compensationModal');
    renderCompensationGrid();
    renderComplaintTable();
  }

  function renderApprovalList() {
    var list = document.getElementById('approvalList');
    var filter = document.getElementById('approvalFilter').value;

    var items = appData.complaints.filter(function (c) {
      return appData.approvals[c.id] && appData.approvals[c.id].steps && appData.approvals[c.id].steps.length > 0;
    }).map(function (c) {
      return { complaint: c, approval: appData.approvals[c.id] };
    });

    if (filter) {
      items = items.filter(function (o) {
        var s = getApprovalStatus(o.approval);
        if (filter === 'pending') return s === 'pending';
        if (filter === 'approved') return s === 'approved';
        if (filter === 'rejected') return s === 'rejected';
        return true;
      });
    }

    if (items.length === 0) {
      list.innerHTML = '<div style="text-align:center;padding:60px;color:var(--text-muted);">暂无审批中的案例</div>';
      return;
    }

    list.innerHTML = items.map(function (o) {
      var complaint = o.complaint;
      var approval = o.approval;
      var plan = appData.compensationPlans[complaint.id] || {};
      var status = getApprovalStatus(approval);
      var statusBadge = status === 'pending' ? '<span class="badge badge-warning">审批中</span>'
        : status === 'approved' ? '<span class="badge badge-success">已通过</span>'
        : '<span class="badge badge-danger">已驳回</span>';

      var stepsHtml = approval.steps.map(function (step, idx) {
        var cls = '';
        if (step.status === 'approved') cls = 'done';
        else if (step.status === 'rejected') cls = 'rejected';
        else if (step.status === 'pending' && !approval.steps.slice(0, idx).every(function (s) { return s.status === 'approved'; })) cls = 'current';
        var icon = step.status === 'approved' ? '✓' : step.status === 'rejected' ? '✕' : idx === 0 ? '👨‍⚕️' : '💰';
        var actionHtml = '';
        if (step.status === 'pending' && approval.steps.slice(0, idx).every(function (s) { return s.status === 'approved'; })) {
          actionHtml = '<button class="btn btn-sm btn-success" style="margin-top:6px;" data-approve="' + complaint.id + '" data-step="' + idx + '">通过</button>' +
            '<button class="btn btn-sm btn-danger" style="margin-top:4px;" data-reject="' + complaint.id + '" data-step="' + idx + '">驳回</button>';
        }
        return '<div class="flow-step ' + cls + '"><div class="flow-icon">' + icon + '</div>' +
          '<div class="flow-title">' + step.role + '</div>' +
          '<div class="flow-time">' + (step.time ? formatDate(step.time, false) : '待处理') + '</div>' +
          (step.opinion ? '<div class="flow-opinion">' + step.opinion + '</div>' : '') +
          actionHtml + '</div>';
      }).join('');

      return '<div class="approval-card"><div class="approval-header">' +
        '<div class="approval-customer"><div class="case-avatar">' + getInitial(complaint.customerName) + '</div>' +
        '<div><div style="font-weight:600;color:var(--text-primary);">' + complaint.customerName + ' · ' + complaint.projectName + '</div>' +
        '<div style="font-size:12px;color:var(--text-muted);">' + complaint.caseNo + ' · ' + complaint.store + '</div></div></div>' +
        '<div style="display:flex;align-items:center;gap:16px;">' +
        '<div style="text-align:right;"><div style="font-size:11px;color:var(--text-muted);">赔付方案</div>' +
        '<div style="font-weight:600;color:var(--primary-dark);">' + getCompTypeName(plan.type) + (plan.amount ? ' · ¥' + plan.amount : '') + '</div></div>' +
        statusBadge + '</div></div>' +
        (plan.detail ? '<div style="padding:12px 16px;background:var(--bg);border-radius:var(--radius-md);font-size:13px;color:var(--text-secondary);margin-bottom:12px;">' + plan.detail + '</div>' : '') +
        '<div class="approval-flow">' + stepsHtml + '</div></div>';
    }).join('');

    list.querySelectorAll('[data-approve]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        handleApproval(btn.dataset.approve, Number(btn.dataset.step), 'approved');
      });
    });
    list.querySelectorAll('[data-reject]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var opinion = prompt('请输入驳回意见：');
        if (opinion === null) return;
        handleApproval(btn.dataset.reject, Number(btn.dataset.step), 'rejected', opinion || '不同意');
      });
    });
  }

  function getApprovalStatus(approval) {
    if (!approval || !approval.steps || approval.steps.length === 0) return 'none';
    if (approval.steps.some(function (s) { return s.status === 'rejected'; })) return 'rejected';
    if (approval.steps.every(function (s) { return s.status === 'approved'; })) return 'approved';
    return 'pending';
  }

  function handleApproval(complaintId, stepIdx, status, opinion) {
    var complaint = appData.complaints.find(function (c) { return c.id === complaintId; });
    if (!complaint) return;
    var approval = appData.approvals[complaintId];
    if (!approval) return;
    approval.steps[stepIdx].status = status;
    approval.steps[stepIdx].time = new Date().toISOString();
    approval.steps[stepIdx].opinion = opinion || '';

    var overall = getApprovalStatus(approval);
    if (overall === 'approved') {
      complaint.status = '已完成';
      showToast('审批已全部通过，案例已完成', 'success');
    } else if (overall === 'rejected') {
      complaint.status = '处理中';
      showToast('审批已驳回', 'warning');
    } else {
      showToast('审批操作成功', 'success');
    }
    saveData(appData);
    renderApprovalList();
    renderComplaintTable();
  }

  function initApprovalFilter() {
    document.getElementById('approvalFilter').addEventListener('change', renderApprovalList);
  }

  var currentArchiveType = 'all';

  function renderArchiveList() {
    var list = document.getElementById('archiveList');
    var search = document.getElementById('archiveSearch').value.trim().toLowerCase();

    var items = appData.complaints.slice();
    if (search) {
      items = items.filter(function (c) {
        return c.customerName.toLowerCase().indexOf(search) >= 0 ||
          c.caseNo.toLowerCase().indexOf(search) >= 0 ||
          c.phone.indexOf(search) >= 0;
      });
    }
    items = items.filter(function (c) {
      return (appData.files[c.id] && appData.files[c.id].length > 0) || c.status === '已完成';
    });

    if (items.length === 0) {
      list.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:60px;color:var(--text-muted);">暂无归档材料</div>';
      return;
    }

    list.innerHTML = items.map(function (c) {
      var files = appData.files[c.id] || [];
      if (currentArchiveType !== 'all') {
        files = files.filter(function (f) { return f.fileType === currentArchiveType; });
      }

      if (files.length === 0) return '';

      var filesHtml = '<div class="archive-file-grid">' + files.map(function (f) {
        var isImg = isImageFile(f) && f.dataUrl;
        var thumbHtml = isImg
          ? '<img src="' + f.dataUrl + '" alt="' + f.name + '" />'
          : getFileIcon(f.name);
        var clickAction = isImg
          ? 'onclick="openImagePreview(\'' + f.dataUrl + '\', \'' + c.customerName + ' - ' + f.name + '\')"'
          : 'onclick="downloadFile({name: \'' + f.name + '\', dataUrl: \'' + (f.dataUrl || '') + '\'})"';
        return '<div class="archive-file-item" ' + clickAction + ' title="' + (isImg ? '点击预览' : '点击下载') + '">' +
          '<div class="archive-file-thumb">' + thumbHtml + '</div>' +
          '<div class="archive-file-name">' + f.name + '</div>' +
          '<div class="archive-file-type">' + getFileTypeName(f.fileType) + ' · ' + formatSize(f.size) + '</div>' +
          '</div>';
      }).join('') + '</div>';

      return '<div class="archive-card"><div class="archive-header">' +
        '<div><div class="archive-name">' + c.customerName + '</div>' +
        '<div style="font-size:12px;color:var(--text-muted);">' + c.caseNo + ' · ' + c.projectName + '</div></div>' +
        getStatusBadge(c.status) + '</div>' +
        '<div class="archive-files">' + filesHtml + '</div>' +
        '<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border-light);display:flex;justify-content:space-between;align-items:center;">' +
        '<span style="font-size:11px;color:var(--text-muted);">归档时间: ' + formatDate(c.createdAt, false) + '</span>' +
        '<span style="font-size:11px;color:var(--text-muted);">' + files.length + ' 个文件</span></div></div>';
    }).filter(Boolean).join('');
  }

  function initArchiveSearch() {
    document.getElementById('archiveSearch').addEventListener('input', renderArchiveList);
  }

  function initArchiveTabs() {
    document.querySelectorAll('#archiveTabs .archive-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        document.querySelectorAll('#archiveTabs .archive-tab').forEach(function (t) { t.classList.remove('active'); });
        tab.classList.add('active');
        currentArchiveType = tab.dataset.type;
        renderArchiveList();
      });
    });
  }

  var projectDimension = 'category';
  var projectMetric = 'both';

  function isPlanApproved(complaintId) {
    var approval = appData.approvals[complaintId];
    if (!approval || !approval.steps || approval.steps.length === 0) return false;
    return approval.steps.every(function (s) { return s.status === 'approved'; });
  }

  function getPlanAmount(complaintId) {
    var plan = appData.compensationPlans[complaintId];
    if (!plan || !plan.amount || typeof plan.amount !== 'number') return 0;
    return plan.amount;
  }

  function renderDashboard() {
    var total = appData.complaints.length;
    var pending = appData.complaints.filter(function (c) { return c.status !== '已完成'; }).length;
    var done = appData.complaints.filter(function (c) { return c.status === '已完成'; }).length;
    var overdue = getOverdueCount();
    var totalAmount = 0;
    appData.complaints.forEach(function (c) {
      totalAmount += getPlanAmount(c.id);
    });

    document.getElementById('statTotal').textContent = String(total);
    document.getElementById('statPending').textContent = String(pending);
    document.getElementById('statDone').textContent = String(done);
    document.getElementById('statOverdue').textContent = String(overdue);
    document.getElementById('statAmount').textContent = '¥' + totalAmount.toLocaleString();

    renderStoreChart();
    renderCategoryChart();
    renderReasonChart();
    renderDoctorChart();
    renderTrendChart();
  }

  function initDimensionTabs() {
    document.querySelectorAll('#projectDimensionTabs .dimension-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        document.querySelectorAll('#projectDimensionTabs .dimension-tab').forEach(function (t) { t.classList.remove('active'); });
        tab.classList.add('active');
        projectDimension = tab.dataset.dim;
        renderCategoryChart();
      });
    });
    document.querySelectorAll('#projectMetricTabs .dimension-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        document.querySelectorAll('#projectMetricTabs .dimension-tab').forEach(function (t) { t.classList.remove('active'); });
        tab.classList.add('active');
        projectMetric = tab.dataset.metric;
        renderCategoryChart();
      });
    });
  }

  function renderStoreChart() {
    var container = document.getElementById('storeChart');
    var stats = {};
    appData.complaints.forEach(function (c) {
      if (!stats[c.store]) stats[c.store] = { count: 0, amount: 0 };
      stats[c.store].count++;
      stats[c.store].amount += getPlanAmount(c.id);
    });
    var arr = Object.keys(stats).map(function (name) { return { name: name, count: stats[name].count, amount: stats[name].amount }; }).sort(function (a, b) { return b.amount - a.amount; });
    var max = arr.length ? Math.max.apply(null, arr.map(function (x) { return x.amount; }).concat([1])) : 1;

    if (arr.length === 0) {
      container.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-muted);">暂无数据</div>';
      return;
    }

    container.innerHTML = arr.map(function (x) {
      return '<div class="chart-bar-row"><div class="chart-bar-label">' + x.name + '</div>' +
        '<div class="chart-bar-track"><div class="chart-bar-fill" style="width:' + (x.amount / max * 100) + '%;">' + (x.amount > 0 ? '¥' + x.amount.toLocaleString() : '') + '</div></div>' +
        '<div class="chart-bar-value">' + x.count + ' 件</div></div>';
    }).join('');
  }

  function renderCategoryChart() {
    var container = document.getElementById('categoryChart');
    var stats = {};

    appData.complaints.forEach(function (c) {
      var key = projectDimension === 'category' ? c.projectCategory : c.projectName;
      if (!key) return;
      if (!stats[key]) stats[key] = { count: 0, amount: 0 };
      stats[key].count++;
      stats[key].amount += getPlanAmount(c.id);
    });

    var arr = Object.keys(stats).map(function (name) {
      return { name: name, count: stats[name].count, amount: stats[name].amount };
    }).sort(function (a, b) { return b.count - a.count; });

    if (arr.length === 0) {
      container.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-muted);">暂无数据</div>';
      return;
    }

    if (projectMetric === 'count') {
      var total = arr.reduce(function (s, x) { return s + x.count; }, 0) || 1;
      var colors = ['#d4897a', '#9c7b6a', '#e8b86d', '#6aaa8a', '#7ba7c9'];
      var cumulative = 0;
      var gradient = arr.map(function (x, i) {
        var start = cumulative / total * 360;
        cumulative += x.count;
        var end = cumulative / total * 360;
        return colors[i % colors.length] + ' ' + start + 'deg ' + end + 'deg';
      }).join(', ');

      container.innerHTML = '<div class="pie-chart"><div class="pie-visual" style="background: conic-gradient(' + gradient + ');"></div><div class="pie-legend">' +
        arr.map(function (x, i) {
          return '<div class="pie-legend-item"><div class="pie-legend-color" style="background:' + colors[i % colors.length] + ';"></div>' +
            '<div class="pie-legend-text">' + x.name + '</div>' +
            '<div class="pie-legend-value">' + x.count + ' 件 (' + (x.count / total * 100).toFixed(1) + '%)</div></div>';
        }).join('') + '</div></div>';
    } else if (projectMetric === 'amount') {
      var maxAmount = arr.length ? Math.max.apply(null, arr.map(function (x) { return x.amount; }).concat([1])) : 1;
      container.innerHTML = arr.map(function (x) {
        return '<div class="chart-bar-row"><div class="chart-bar-label" style="width:120px;">' + x.name + '</div>' +
          '<div class="chart-bar-track"><div class="chart-bar-fill" style="width:' + (x.amount / maxAmount * 100) + '%;background:linear-gradient(90deg,#7ba7c9 0%,#5a8aad 100%);">' + (x.amount > 0 ? '¥' + x.amount.toLocaleString() : '') + '</div></div>' +
          '<div class="chart-bar-value">' + x.count + ' 件</div></div>';
      }).join('');
    } else {
      var maxCount = arr.length ? Math.max.apply(null, arr.map(function (x) { return x.count; }).concat([1])) : 1;
      var maxAmt = arr.length ? Math.max.apply(null, arr.map(function (x) { return x.amount; }).concat([1])) : 1;

      container.innerHTML = '<div class="dual-bar-legend">' +
        '<div class="dual-bar-legend-item"><div class="dual-bar-legend-color count"></div><span>件数</span></div>' +
        '<div class="dual-bar-legend-item"><div class="dual-bar-legend-color amount"></div><span>赔付金额</span></div>' +
        '</div>' +
        arr.map(function (x) {
          var countPct = maxCount > 0 ? (x.count / maxCount * 100) : 0;
          var amountPct = maxAmt > 0 ? (x.amount / maxAmt * 100) : 0;
          return '<div class="dual-bar-group">' +
            '<div class="dual-bar-label">' + x.name + '</div>' +
            '<div class="dual-bar-track">' +
            '<div class="dual-bar-count" style="width:' + countPct + '%;">' + x.count + ' 件</div>' +
            '<div class="dual-bar-amount" style="width:' + amountPct + '%;">' + (x.amount > 0 ? '¥' + x.amount.toLocaleString() : '') + '</div>' +
            '</div>' +
            '<div class="dual-bar-values">' +
            '<span class="count-value">' + x.count + ' 件</span>' +
            '<span class="amount-value">¥' + x.amount.toLocaleString() + '</span>' +
            '</div>' +
            '</div>';
        }).join('');
    }
  }

  function renderReasonChart() {
    var container = document.getElementById('reasonChart');
    var stats = {};
    appData.complaints.forEach(function (c) {
      (c.reasons || []).forEach(function (r) { stats[r] = (stats[r] || 0) + 1; });
    });
    var arr = Object.keys(stats).map(function (name) { return { name: name, value: stats[name] }; }).sort(function (a, b) { return b.value - a.value; }).slice(0, 6);
    var max = arr.length ? Math.max.apply(null, arr.map(function (x) { return x.value; }).concat([1])) : 1;

    if (arr.length === 0) {
      container.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-muted);">暂无数据</div>';
      return;
    }

    container.innerHTML = arr.map(function (x) {
      return '<div class="chart-bar-row"><div class="chart-bar-label">' + x.name + '</div>' +
        '<div class="chart-bar-track"><div class="chart-bar-fill" style="width:' + (x.value / max * 100) + '%;background:linear-gradient(90deg,#e8b86d 0%,#c4903e 100%);">' + x.value + '</div></div>' +
        '<div class="chart-bar-value">' + x.value + ' 次</div></div>';
    }).join('');
  }

  function renderDoctorChart() {
    var container = document.getElementById('doctorChart');
    var stats = {};
    appData.complaints.forEach(function (c) {
      if (!stats[c.doctor]) stats[c.doctor] = { count: 0, amount: 0 };
      stats[c.doctor].count++;
      stats[c.doctor].amount += getPlanAmount(c.id);
    });
    var arr = Object.keys(stats).map(function (name) { return { name: name, count: stats[name].count, amount: stats[name].amount }; }).sort(function (a, b) { return b.count - a.count; });
    var max = arr.length ? Math.max.apply(null, arr.map(function (x) { return x.count; }).concat([1])) : 1;

    if (arr.length === 0) {
      container.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-muted);">暂无数据</div>';
      return;
    }

    container.innerHTML = arr.map(function (x) {
      return '<div class="chart-bar-row"><div class="chart-bar-label">' + x.name + '</div>' +
        '<div class="chart-bar-track"><div class="chart-bar-fill" style="width:' + (x.count / max * 100) + '%;background:linear-gradient(90deg,#7ba7c9 0%,#5a8aad 100%);">' + x.count + '</div></div>' +
        '<div class="chart-bar-value">¥' + x.amount.toLocaleString() + '</div></div>';
    }).join('');
  }

  function renderTrendChart() {
    var container = document.getElementById('trendChart');
    var months = [];
    var now = new Date();
    for (var i = 5; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        key: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'),
        label: (d.getMonth() + 1) + '月'
      });
    }

    var stats = months.map(function (m) {
      var monthComplaints = appData.complaints.filter(function (c) { return c.createdAt && c.createdAt.indexOf(m.key) === 0; });
      var count = monthComplaints.length;
      var amount = monthComplaints.reduce(function (s, c) {
        return s + getPlanAmount(c.id);
      }, 0);
      return { key: m.key, label: m.label, count: count, amount: amount };
    });
    var maxCount = Math.max.apply(null, stats.map(function (s) { return s.count; }).concat([1]));

    var countHtml = '<div style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">客诉数量（近6个月）</div><div class="trend-chart">' +
      stats.map(function (s) {
        return '<div class="trend-col"><div class="trend-bar" style="height:' + ((s.count / maxCount * 85) + 15) + '%;"><span class="trend-bar-value">' + s.count + '</span></div><div class="trend-label">' + s.label + '</div></div>';
      }).join('') + '</div>';

    var maxAmount = Math.max.apply(null, stats.map(function (x) { return x.amount; }).concat([1]));
    var amountHtml = '<div style="margin-top:24px;font-size:12px;color:var(--text-muted);margin-bottom:8px;">赔付金额（近6个月）</div><div class="trend-chart" style="height:120px;">' +
      stats.map(function (s) {
        return '<div class="trend-col"><div class="trend-bar" style="height:' + ((s.amount / maxAmount * 85) + 15) + '%;background:linear-gradient(180deg,#6aaa8a 0%,#4a8a6a 100%);"><span class="trend-bar-value">' + (s.amount > 0 ? '¥' + s.amount : '') + '</span></div><div class="trend-label">' + s.label + '</div></div>';
      }).join('') + '</div>';

    container.innerHTML = countHtml + amountHtml;
  }

  function seedDemoData() {
    if (appData.complaints.length > 0) return;
    var demoCases = [
      { name: '张女士', phone: '13800138001', store: '北京朝阳店', project: '玻尿酸丰唇', category: '注射类', doctor: '王医生', emotion: '3', request: '注射后唇部不对称，左侧明显高于右侧，影响美观，要求退款并修复。', reasons: ['效果不佳'], type: 'refund', amount: 6800, status: '处理中' },
      { name: '李小姐', phone: '13900139002', store: '上海浦东店', project: '热玛吉面部提升', category: '光电类', doctor: '李医生', emotion: '4', request: '术后出现面部红肿、水泡，已持续一周未消退，怀疑操作不当。', reasons: ['过敏/红肿', '疼痛'], type: 'repair', amount: 3000, status: '待审批' },
      { name: '王女士', phone: '13700137003', store: '北京海淀店', project: '双眼皮修复术', category: '手术类', doctor: '张医生', emotion: '5', request: '术后双眼不对称，疤痕明显，与术前预期严重不符，要求全额退款并赔偿。', reasons: ['效果不佳', '术后感染', '过度承诺'], type: 'refund', amount: 28000, status: '已完成' },
      { name: '陈小姐', phone: '13600136004', store: '深圳南山店', project: '水光针疗程', category: '皮肤管理', doctor: '刘医生', emotion: '2', request: '做了两次后皮肤反而变差，毛孔变粗，要求退未做部分款项。', reasons: ['效果不佳', '价格争议'], type: 'refund', amount: 2400, status: '处理中' },
      { name: '赵女士', phone: '13500135005', store: '广州天河店', project: '肉毒素除皱', category: '注射类', doctor: '王医生', emotion: '1', request: '效果不明显，希望能免费补打一次。', reasons: ['效果不佳'], type: 'redo', amount: 0, status: '待跟进' }
    ];

    demoCases.forEach(function (demo, idx) {
      var id = generateId();
      var createdAt = new Date(Date.now() - (idx + 1) * 86400000).toISOString();
      var complaint = {
        id: id, caseNo: generateCaseNo(),
        customerName: demo.name, phone: demo.phone, store: demo.store,
        projectName: demo.project, projectCategory: demo.category, doctor: demo.doctor,
        visitTime: createdAt, receptionist: ['小周', '小林', '小吴', '小郑', '小冯'][idx],
        emotionLevel: demo.emotion, customerRequest: demo.request, reasons: demo.reasons,
        status: demo.status, createdAt: createdAt,
        lastFollowAt: demo.status !== '待跟进' ? new Date(Date.now() - idx * 43200000).toISOString() : null,
        nextFollowAt: null
      };
      appData.complaints.push(complaint);
      appData.files[id] = [
        { name: '术前照片.jpg', size: 245000, type: 'image/jpeg' },
        { name: '知情同意书.pdf', size: 156000, type: 'application/pdf' }
      ];
      appData.followRecords[id] = [];
      if (demo.status !== '待跟进') {
        appData.followRecords[id].push({
          type: ['phone', 'wechat', 'meeting'][idx % 3],
          time: new Date(Date.now() - idx * 43200000).toISOString().slice(0, 16),
          person: ['客服主管', '王主管', '李助理'][idx % 3],
          content: idx % 3 === 0 ? '已电话联系顾客，安抚情绪，约定下周来店面谈解决方案。顾客表示接受。'
            : idx % 3 === 1 ? '微信沟通中，已发送修复方案说明，顾客正在考虑中。'
            : '与顾客面谈2小时，详细解释术后恢复过程，顾客情绪有所缓和。'
        });
      }
      if (demo.type) {
        var detailText = demo.type === 'refund' ? '同意退还部分款项 ¥' + demo.amount + '，分两次支付，首次70%在签署协议后3个工作日内支付。'
          : demo.type === 'repair' ? '免费提供一次修复治疗，包含术后修复护理产品一套。'
          : '同意免费补打一次同等剂量产品，三个月后进行评估。';
        appData.compensationPlans[id] = {
          type: demo.type, amount: demo.amount,
          acceptance: demo.status === '已完成' ? 'accepted' : 'negotiating',
          detail: detailText,
          responsibility: idx % 2 === 0 ? '机构在操作精细度上存在一定不足，需承担主要责任。' : '顾客个体差异导致恢复时间较长，机构承担部分责任。',
          doctorAdvice: '建议继续观察恢复情况，配合使用修复类产品，必要时进行二次修复治疗。',
          summary: '双方就' + demo.project + '纠纷达成一致，机构按上述方案进行赔付处理。',
          updatedAt: new Date(Date.now() - idx * 86400000).toISOString()
        };
      } else {
        appData.compensationPlans[id] = null;
      }

      appData.approvals[id] = { steps: [] };
      if (demo.status === '待审批') {
        appData.approvals[id].steps = [
          { role: '院长', status: 'approved', time: new Date(Date.now() - idx * 86400000).toISOString(), opinion: '同意赔付方案' },
          { role: '财务', status: 'pending', time: null, opinion: '' }
        ];
      } else if (demo.status === '已完成') {
        appData.approvals[id].steps = [
          { role: '院长', status: 'approved', time: new Date(Date.now() - (idx + 2) * 86400000).toISOString(), opinion: '同意处理方案' },
          { role: '财务', status: 'approved', time: new Date(Date.now() - (idx + 1) * 86400000).toISOString(), opinion: '已安排打款' }
        ];
      }
    });
    saveData(appData);
  }

  function init() {
    seedDemoData();
    initNav();
    initEntryForm();
    initTableFilter();
    initFollowFilter();
    initApprovalFilter();
    initArchiveSearch();
    initArchiveTabs();
    initDimensionTabs();
    initFollowModalMask();
    initReminder();
    renderComplaintTable();
    renderCaseFollow();
    renderCompensationGrid();
    renderApprovalList();
    renderArchiveList();
    renderDashboard();
    updateReminderBadge();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();