window.__ModuleLoader__.load({
  id: 'dsh-long-message-to-txt',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useRef, useState } = React;

    const THRESHOLD = 3500;
    const DEBOUNCE_MS = 650;
    const UPLOAD_TIMEOUT_MS = 10000;
    const ZH = typeof navigator !== 'undefined' && /^zh/i.test(navigator.language || '');
    const T = ZH
      ? {
          converting: (name) => `正在将长文转为 ${name} …`,
          working: (name) => `正在生成 TXT 附件：${name}`,
          done: (name, count) => `长文已自动转为 TXT 附件：${name}（${count} 字），原文已收起为摘要。`,
          attachedOnly: (name) => `TXT 附件已就绪：${name}。您在转换期间改写过输入框，原输入未被覆盖。`,
          uploadFailed: 'TXT 上传失败，原文已保留在输入框；可在附件栏重试或移除失败附件。',
          failed: (msg) => `TXT 上传失败，原文已保留。${msg}`,
          timeout: '没能把长文挂成附件，原文已完整保留；请检查后手动重试。',
          makeError: '无法在浏览器中创建 TXT 文件，原文已完整保留。',
          summary: (name, count) => `【长文已自动转为 TXT 附件：${name}（${count} 字）】可继续在此补充短句，确认后按 Enter 发送。`,
          dropTitle: '松开以添加附件',
          dropSub: '文件会加入当前输入框草稿',
          dropDisabled: '当前输入框暂不接受附件',
          remove: '移除附件',
          openImage: '图片预览',
          closePreview: '关闭预览',
          retry: '上传失败，点击重试',
          uploading: '上传中',
          ready: '已就绪',
          waiting: '等待上传',
          failedShort: '上传失败，点击重试',
          railLabel: '草稿附件',
        }
      : {
          converting: (name) => `Converting long draft to ${name}…`,
          working: (name) => `Creating TXT attachment: ${name}`,
          done: (name, count) => `Long draft converted to TXT attachment: ${name} (${count} characters). The draft is now a short summary.`,
          attachedOnly: (name) => `TXT attachment ready: ${name}. Your input was not overwritten because it changed during conversion.`,
          uploadFailed: 'TXT upload failed. Your original text was kept; retry or remove the failed attachment in the rail.',
          failed: (msg) => `TXT upload failed; original text kept. ${msg}`,
          timeout: 'Could not attach the TXT. Your original text is intact; check and retry.',
          makeError: 'Could not create the TXT file in the browser. Your original text is intact.',
          summary: (name, count) => `[Long message converted to TXT attachment: ${name} (${count} characters)] You can keep adding short notes here, then press Enter to send.`,
          dropTitle: 'Drop to add attachments',
          dropSub: 'Files are added to the current draft',
          dropDisabled: 'This composer does not accept files right now',
          remove: 'Remove attachment',
          openImage: 'Image preview',
          closePreview: 'Close preview',
          retry: 'Upload failed; click to retry',
          uploading: 'Uploading',
          ready: 'Ready',
          waiting: 'Waiting to upload',
          failedShort: 'Upload failed; click to retry',
          railLabel: 'Draft attachments',
        };

    const S = {
      rail: {
        display: 'flex', alignItems: 'center', gap: '8px', overflowX: 'auto',
        padding: '8px 12px 2px', scrollbarWidth: 'thin',
      },
      notice: {
        fontSize: '12px', lineHeight: '18px', padding: '4px 14px 0',
        color: 'var(--dsw-alias-label-secondary, #57606a)',
      },
      noticeError: { color: 'var(--dsw-alias-state-error-primary, #d1242f)' },
      noticeOk: { color: 'var(--dsw-alias-state-success-primary, #1a7f37)' },
      fileCard: {
        position: 'relative', display: 'flex', alignItems: 'center', gap: '8px',
        flex: '0 0 auto', height: '58px', minWidth: '220px', maxWidth: '264px',
        padding: '0 26px 0 10px', boxSizing: 'border-box',
        border: '1px solid var(--dsw-alias-border-l1, #d0d7de)', borderRadius: '12px',
        background: 'var(--dsw-alias-bg-layer-2, #f6f8fa)',
        color: 'var(--dsw-alias-label-primary, #1f2328)', overflow: 'hidden',
      },
      fileCardError: { borderColor: 'var(--dsw-alias-state-error-primary, #d1242f)' },
      docIcon: { width: '30px', height: '38px', flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center' },
      meta: { minWidth: 0, flex: '1 1 auto', display: 'flex', flexDirection: 'column', gap: '2px', paddingBottom: '4px' },
      fileName: {
        fontSize: '13px', fontWeight: 600, lineHeight: '17px', whiteSpace: 'nowrap',
        overflow: 'hidden', textOverflow: 'ellipsis',
      },
      fileSub: {
        fontSize: '11px', lineHeight: '14px', whiteSpace: 'nowrap',
        color: 'var(--dsw-alias-label-secondary, #57606a)', overflow: 'hidden', textOverflow: 'ellipsis',
      },
      fileSubError: { color: 'var(--dsw-alias-state-error-primary, #d1242f)' },
      remove: {
        position: 'absolute', top: '4px', right: '4px', width: '20px', height: '20px',
        padding: '0', border: 'none', borderRadius: '50%', cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: '18px',
        fontSize: '15px', background: 'transparent',
        color: 'var(--dsw-alias-label-tertiary, #8c959f)',
      },
      imageItem: {
        position: 'relative', flex: '0 0 auto', width: '64px', height: '64px',
        borderRadius: '10px', overflow: 'hidden', boxSizing: 'border-box',
        border: '1px solid var(--dsw-alias-border-l1, #d0d7de)',
        background: 'var(--dsw-alias-bg-layer-2, #f6f8fa)',
      },
      imageItemError: { borderColor: 'var(--dsw-alias-state-error-primary, #d1242f)' },
      thumb: { width: '100%', height: '100%', objectFit: 'cover', display: 'block', cursor: 'zoom-in' },
      imageRemove: {
        position: 'absolute', top: '2px', right: '2px', width: '20px', height: '20px',
        padding: '0', border: 'none', borderRadius: '50%', cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: '18px',
        fontSize: '15px', background: 'var(--dsw-alias-bg-overlay, rgba(255,255,255,.86))',
        color: 'var(--dsw-alias-label-primary, #1f2328)',
      },
      progressTrack: {
        position: 'absolute', left: 0, right: 0, bottom: 0, height: '3px',
        background: 'var(--dsw-alias-border-l1, #d0d7de)',
      },
      progressBar: {
        display: 'block', height: '100%', background: 'var(--dsw-alias-brand-primary, #3b7be8)',
        transition: 'width 120ms linear',
      },
      overlay: {
        position: 'fixed', inset: 0, zIndex: 10000, pointerEvents: 'none',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(10, 24, 48, 0.45)',
      },
      overlayBox: {
        padding: '18px 26px', borderRadius: '16px', textAlign: 'center',
        border: '2px dashed var(--dsw-alias-brand-primary, #3b7be8)',
        background: 'var(--dsw-alias-bg-overlay, #ffffff)',
        color: 'var(--dsw-alias-label-primary, #1f2328)', fontSize: '15px', fontWeight: 600,
      },
      overlaySub: {
        marginTop: '4px', fontSize: '12px', fontWeight: 400,
        color: 'var(--dsw-alias-label-secondary, #57606a)',
      },
      lightbox: {
        position: 'fixed', inset: 0, zIndex: 10001, padding: '28px',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(8, 16, 32, 0.82)',
      },
      lightboxImage: {
        maxWidth: '92vw', maxHeight: '88vh', objectFit: 'contain',
        borderRadius: '10px', boxShadow: '0 12px 48px rgba(0,0,0,.45)',
        background: 'var(--dsw-alias-bg-layer-2, #f6f8fa)',
      },
      lightboxClose: {
        position: 'absolute', top: '18px', right: '22px', width: '36px', height: '36px',
        borderRadius: '50%', border: '1px solid var(--dsw-alias-border-l2, #d0d7de)',
        background: 'var(--dsw-alias-bg-overlay, #ffffff)',
        color: 'var(--dsw-alias-label-primary, #1f2328)',
        fontSize: '22px', lineHeight: '30px', cursor: 'pointer',
      },
    };

    function countChars(text) {
      try { return Array.from(String(text)).length } catch (_) { return String(text).length }
    }

    function twoDigits(value) { return String(value).padStart(2, '0') }

    function makeTxtName(count) {
      const d = new Date();
      const stamp = `${d.getFullYear()}${twoDigits(d.getMonth() + 1)}${twoDigits(d.getDate())}-${twoDigits(d.getHours())}${twoDigits(d.getMinutes())}${twoDigits(d.getSeconds())}`;
      return `长消息_${stamp}_${count}.txt`;
    }

    function formatBytes(bytes) {
      const n = Number(bytes) || 0;
      if (n < 1024) return `${n} B`;
      if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
      return `${(n / 1024 / 1024).toFixed(2)} MB`;
    }

    function DocGlyph() {
      return h('svg', { viewBox: '0 0 30 38', width: 28, height: 36, 'aria-hidden': true, focusable: 'false' },
        h('path', {
          d: 'M4 2.5h14l7 7V34a1.8 1.8 0 0 1-1.8 1.8H4A1.8 1.8 0 0 1 2.2 34V4.3A1.8 1.8 0 0 1 4 2.5Z',
          fill: 'var(--dsw-alias-bg-base, #ffffff)',
          stroke: 'var(--dsw-alias-brand-primary, #3b7be8)',
          strokeWidth: '2',
          strokeLinejoin: 'round',
        }),
        h('path', { d: 'M18 3v7h7', fill: 'none', stroke: 'var(--dsw-alias-brand-primary, #3b7be8)', strokeWidth: '2', strokeLinejoin: 'round' }),
        h('path', { d: 'M7.5 16h14M7.5 20.5h11.5M7.5 25h8', fill: 'none', stroke: 'var(--dsw-alias-brand-primary, #3b7be8)', strokeWidth: '2', strokeLinecap: 'round' })
      );
    }

    function AttachmentCard({ attachment, upload, uploadFailureText, onRemoveAttachment, onRetryFile, onOpenImage }) {
      const name = (attachment.file && attachment.file.name) || (attachment.kind === 'image' ? 'image' : 'file');
      const remove = (event) => { if (event) event.stopPropagation(); if (typeof onRemoveAttachment === 'function') onRemoveAttachment(attachment.id); };
      if (attachment.kind === 'image') {
        const failed = upload && upload.status === 'error';
        const uploading = upload && upload.status === 'uploading';
        const progress = uploading && upload.total > 0 ? Math.max(0, Math.min(1, upload.loaded / upload.total)) : undefined;
        const reason = failed && upload.reason !== undefined && typeof uploadFailureText === 'function' ? uploadFailureText(upload.reason) : failed ? T.retry : '';
        const open = () => {
          if (failed) { if (typeof onRetryFile === 'function') onRetryFile(attachment.id); return; }
          if (typeof onOpenImage === 'function') onOpenImage(attachment);
        };
        return h('div', { style: failed ? { ...S.imageItem, ...S.imageItemError } : S.imageItem, title: reason || name },
          h('img', { src: attachment.previewUrl, alt: name, style: S.thumb, onClick: open }),
          uploading && h('span', { style: S.progressTrack, 'aria-hidden': true },
            h('span', { style: progress === undefined ? S.progressBar : { ...S.progressBar, width: `${Math.round(progress * 100)}%` } })
          ),
          failed && h('button', {
            type: 'button', style: {
              ...S.imageRemove, top: '50%', right: '50%', transform: 'translate(50%,-50%)',
              width: '24px', height: '24px', fontSize: '16px',
              color: 'var(--dsw-alias-state-error-primary, #d1242f)',
            }, title: reason || T.retry,
            onClick: open, 'aria-label': reason || T.retry,
          }, '↻'),
          h('button', { type: 'button', style: S.imageRemove, title: T.remove, 'aria-label': `${T.remove} ${name}`, onClick: remove }, '×')
        );
      }
      const failed = upload && upload.status === 'error';
      const uploading = upload && upload.status === 'uploading';
      const ready = upload && upload.status === 'ready';
      const progress = uploading && upload.total > 0 ? Math.max(0, Math.min(1, upload.loaded / upload.total)) : undefined;
      const reason = failed && upload.reason !== undefined && typeof uploadFailureText === 'function' ? uploadFailureText(upload.reason) : '';
      let status = T.waiting;
      if (uploading) status = `${T.uploading}${progress === undefined ? '…' : ` ${Math.round(progress * 100)}%`}`;
      else if (ready) status = T.ready;
      else if (failed) status = reason || T.failedShort;
      const isTxt = /\.txt$/i.test(name);
      const kindLabel = isTxt ? 'TXT' : 'FILE';
      const sub = `${kindLabel} · ${formatBytes(attachment.file && attachment.file.size)} · ${status}`;
      const retry = () => { if (failed && typeof onRetryFile === 'function') onRetryFile(attachment.id); };
      return h('div', {
        style: failed ? { ...S.fileCard, ...S.fileCardError } : S.fileCard,
        title: reason || name,
        'data-longmsg-file': isTxt ? 'txt' : 'file',
        onClick: retry,
      },
        h('span', { style: S.docIcon }, h(DocGlyph)),
        h('span', { style: S.meta },
          h('span', { style: S.fileName }, name),
          h('span', { style: failed ? { ...S.fileSub, ...S.fileSubError } : S.fileSub }, sub)
        ),
        uploading && h('span', { style: S.progressTrack, 'aria-hidden': true },
          h('span', { style: progress === undefined ? S.progressBar : { ...S.progressBar, width: `${Math.round(progress * 100)}%` } })
        ),
        h('button', {
          type: 'button', style: S.remove, title: T.remove, 'aria-label': `${T.remove} ${name}`,
          onClick: (event) => { event.stopPropagation(); remove(event); },
        }, '×')
      );
    }

    function LongMessageToTxtAttachments(props) {
      const {
        attachments = [], canAcceptDrop = false, onAddFiles, onRemoveAttachment, uploads = {},
        onRetryFile, uploadFailureText, dropLimits, useInput, inputActions, readFileDrag, useDocumentPortal,
      } = props;
      const input = useInput(s => s);
      const [dragActive, setDragActive] = useState(false);
      const [notice, setNotice] = useState(null);
      const [preview, setPreview] = useState(null);
      const pendingRef = useRef(null);
      const inputRef = useRef(input);
      const dragDepth = useRef(0);
      const failTimer = useRef(null);
      const noticeTimer = useRef(null);
      inputRef.current = input;
      const Portal = typeof useDocumentPortal === 'function' ? useDocumentPortal() : null;

      const showNotice = useCallback((kind, text, autoClear) => {
        setNotice({ kind, text });
        if (noticeTimer.current) clearTimeout(noticeTimer.current);
        noticeTimer.current = null;
        if (autoClear) {
          noticeTimer.current = setTimeout(() => setNotice(null), kind === 'success' ? 6000 : 3000);
        }
      }, []);

      const clearFailureTimer = useCallback(() => {
        if (failTimer.current) { clearTimeout(failTimer.current); failTimer.current = null; }
      }, []);

      useEffect(() => () => {
        if (noticeTimer.current) clearTimeout(noticeTimer.current);
        if (failTimer.current) clearTimeout(failTimer.current);
        pendingRef.current = null;
      }, []);

      useEffect(() => {
        if (!notice || notice.kind === 'error') return undefined;
        const timer = setTimeout(() => setNotice(null), notice.kind === 'success' ? 6000 : 3000);
        return () => clearTimeout(timer);
      }, [notice]);

      useEffect(() => {
        if (!preview) return undefined;
        const onKey = (event) => { if (event.key === 'Escape') setPreview(null); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
      }, [preview]);

      const beginConvert = useCallback((text) => {
        if (!onAddFiles || pendingRef.current) return;
        const count = countChars(text);
        const name = makeTxtName(count);
        let file;
        try {
          file = new File(['\uFEFF' + text], name, { type: 'text/plain;charset=utf-8' });
        } catch (_) {
          showNotice('error', T.makeError, false);
          return;
        }
        const current = inputRef.current;
        const pending = {
          fileName: name,
          count,
          originalText: text,
          summary: T.summary(name, count),
          baseline: new Set((current && current.attachmentIds) || []),
          startedAt: Date.now(),
        };
        pendingRef.current = pending;
        showNotice('info', T.working(name), false);
        try {
          onAddFiles([file]);
        } catch (_) {
          pendingRef.current = null;
          showNotice('error', T.makeError, false);
          return;
        }
        clearFailureTimer();
        failTimer.current = setTimeout(() => {
          if (pendingRef.current !== pending) return;
          pendingRef.current = null;
          showNotice('error', T.timeout, false);
        }, UPLOAD_TIMEOUT_MS);
      }, [onAddFiles, showNotice, clearFailureTimer]);

      useEffect(() => {
        if (!input || !inputActions || !onAddFiles) return undefined;
        const draft = typeof input.draft === 'string' ? input.draft : '';
        const phase = input.phase || 'plain';
        if (pendingRef.current || phase !== 'plain') return undefined;
        if (countChars(draft) < THRESHOLD) return undefined;
        const timer = setTimeout(() => {
          const cur = inputRef.current;
          if (!cur || (cur.phase || 'plain') !== 'plain' || pendingRef.current) return;
          if (countChars(cur.draft || '') < THRESHOLD) return;
          beginConvert(cur.draft);
        }, DEBOUNCE_MS);
        return () => clearTimeout(timer);
      }, [input && input.draft, input && input.phase, inputActions, onAddFiles, beginConvert]);

      useEffect(() => {
        const pending = pendingRef.current;
        if (!pending) return;
        const list = Array.isArray(attachments) ? attachments : [];
        const match = list.find(a => a && a.kind === 'file' && a.file && a.file.name === pending.fileName && !pending.baseline.has(a.id));
        if (!match) return;
        const state = uploads ? uploads[match.id] : undefined;
        if (!state || state.status === 'uploading') return;
        clearFailureTimer();
        pendingRef.current = null;
        if (state.status === 'error') {
          const reason = state.reason !== undefined && typeof uploadFailureText === 'function' ? uploadFailureText(state.reason) : '';
          showNotice('error', reason ? T.failed(reason) : T.uploadFailed, false);
          return;
        }
        if (state.status === 'ready') {
          const cur = inputRef.current;
          let next = null;
          if (cur && typeof cur.draft === 'string' && inputActions && (cur.phase || 'plain') === 'plain') {
            if (cur.draft === pending.originalText) next = pending.summary;
            else if (cur.draft.startsWith(pending.originalText)) next = pending.summary + cur.draft.slice(pending.originalText.length);
          }
          if (next !== null) {
            inputActions.setDraft(next);
            showNotice('success', T.done(pending.fileName, pending.count), true);
          } else {
            showNotice('info', T.attachedOnly(pending.fileName), true);
          }
        }
      }, [attachments, uploads, inputActions, uploadFailureText, showNotice, clearFailureTimer]);

      useEffect(() => {
        if (!canAcceptDrop || !onAddFiles) return undefined;
        const hasFiles = (dt) => {
          if (!dt) return false;
          try { return Array.from(dt.types || []).includes('Files') } catch (_) { return false; }
        };
        const guardModal = (event, dt) => {
          if (document.querySelector('[role="dialog"][aria-modal="true"]') === null) return false;
          dragDepth.current = 0;
          setDragActive(false);
          if (event.type === 'dragover' && !event.defaultPrevented) dt.dropEffect = 'none';
          event.preventDefault();
          return true;
        };
        const onDragEnter = (event) => {
          const dt = event.dataTransfer;
          if (!hasFiles(dt) || guardModal(event, dt)) return;
          event.preventDefault();
          dragDepth.current += 1;
          setDragActive(true);
        };
        const onDragOver = (event) => {
          const dt = event.dataTransfer;
          if (!hasFiles(dt) || guardModal(event, dt)) return;
          event.preventDefault();
          dt.dropEffect = 'copy';
        };
        const onDragLeave = (event) => {
          const dt = event.dataTransfer;
          if (!hasFiles(dt) || guardModal(event, dt)) return;
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (dragDepth.current === 0) setDragActive(false);
        };
        const onDrop = (event) => {
          const dt = event.dataTransfer;
          if (!dt) return;
          let files = hasFiles(dt) ? Array.from(dt.files || []) : [];
          if (files.length === 0 && typeof readFileDrag === 'function') {
            try { const internal = readFileDrag(dt); if (internal) files = [internal] } catch (_) {}
          }
          if (files.length === 0 || guardModal(event, dt)) return;
          event.preventDefault();
          dragDepth.current = 0;
          setDragActive(false);
          const directories = new Set();
          try {
            let fileIndex = 0;
            for (const item of dt.items || []) {
              if (item.kind !== 'file') continue;
              const file = files[fileIndex++];
              if (file && typeof item.webkitGetAsEntry === 'function' && item.webkitGetAsEntry() && item.webkitGetAsEntry().isDirectory === true) {
                directories.add(file);
              }
            }
          } catch (_) {}
          onAddFiles(files, directories.size > 0 ? directories : undefined);
        };
        const onDragEnd = () => { dragDepth.current = 0; setDragActive(false); };
        document.addEventListener('dragenter', onDragEnter);
        document.addEventListener('dragover', onDragOver);
        document.addEventListener('dragleave', onDragLeave);
        document.addEventListener('drop', onDrop);
        window.addEventListener('dragend', onDragEnd);
        return () => {
          document.removeEventListener('dragenter', onDragEnter);
          document.removeEventListener('dragover', onDragOver);
          document.removeEventListener('dragleave', onDragLeave);
          document.removeEventListener('drop', onDrop);
          window.removeEventListener('dragend', onDragEnd);
        };
      }, [canAcceptDrop, onAddFiles, readFileDrag]);

      const items = Array.isArray(attachments) ? attachments : [];
      const overlay = dragActive
        ? h('div', { style: S.overlay, role: 'status', 'aria-live': 'polite' },
            h('div', { style: S.overlayBox },
              h('div', null, canAcceptDrop ? T.dropTitle : T.dropDisabled),
              canAcceptDrop && h('div', { style: S.overlaySub }, dropLimits ? `${T.dropSub} · ${dropLimits.count} files / ${dropLimits.size}` : T.dropSub)
            )
          )
        : null;
      const portalOverlay = overlay ? (Portal ? h(Portal, null, overlay) : overlay) : null;
      const openImage = (attachment) => {
        if (!attachment || !attachment.previewUrl) return;
        setPreview(attachment);
      };
      const closePreview = () => setPreview(null);
      const previewOverlay = preview
        ? h('div', {
            style: S.lightbox, role: 'dialog', 'aria-modal': 'true', 'aria-label': T.openImage,
            onClick: (event) => { if (event.target === event.currentTarget) closePreview(); },
          },
            h('button', { type: 'button', style: S.lightboxClose, title: T.closePreview, 'aria-label': T.closePreview, onClick: closePreview }, '×'),
            h('img', {
              src: preview.previewUrl, alt: (preview.file && preview.file.name) || T.openImage,
              style: S.lightboxImage, onClick: (event) => event.stopPropagation(),
            })
          )
        : null;
      const portalPreview = previewOverlay ? (Portal ? h(Portal, null, previewOverlay) : previewOverlay) : null;
      return h(React.Fragment, null,
        portalOverlay,
        portalPreview,
        notice && h('div', {
          role: notice.kind === 'error' ? 'alert' : 'status',
          'aria-live': notice.kind === 'error' ? 'assertive' : 'polite',
          'data-longmsg-notice': notice.kind,
          style: notice.kind === 'error' ? { ...S.notice, ...S.noticeError } : notice.kind === 'success' ? { ...S.notice, ...S.noticeOk } : S.notice,
        }, notice.text),
        items.length > 0 && h('div', { style: S.rail, role: 'list', 'aria-label': T.railLabel, 'data-longmsg-rail': 'true' },
          items.map(attachment => h(AttachmentCard, {
            key: attachment.id,
            attachment,
            upload: uploads ? uploads[attachment.id] : undefined,
            uploadFailureText,
            onRemoveAttachment,
            onRetryFile,
            onOpenImage: openImage,
          }))
        )
      );
    }

    return {
      inject: ['slots', 'fileDrag'],
      apply(ctx) {
        ctx.slots.inject('conversation.input.attachments', () => ctx.slots.register({
          name: 'conversation.input.attachments',
          priority: -10,
          inject: () => ({ readFileDrag: ctx.fileDrag.read }),
        }, LongMessageToTxtAttachments));
      },
    };
  },
});
